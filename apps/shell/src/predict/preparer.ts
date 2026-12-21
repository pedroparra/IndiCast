/**
 * Preparador (add-search-prediction, D3, D4, D5 y D7): decide qué destino preparar y cuándo, y lo
 * prepara: el código de su remote y los datos que el remote declara. Llega en `lazy-predict`,
 * después del primer render; hasta entonces la app funciona igual, sin preparar nada.
 */
import type { DataClient } from '@indicast/data';
import { onNavigate } from '@indicast/shell-api';
import type { RemoteModule } from '../remotes/loader';
import { learn, normalize, prune, write } from './learn';
import type { Model } from './model';
import type { Preparer } from './prediction';
import { shares } from './rank';
import { background } from './schedule';

/** El foco que solo atraviesa una fila no prepara nada. */
const FOCUS_DWELL = 300;
/** La misma pausa con que el catálogo lleva el filtro a la URL: una ráfaga de teclas ya ha terminado. */
const SEARCH_PAUSE = 400;
const SEARCH_SHARE = 0.6;
const HISTORY_SHARE = 0.3;
const HISTORY_MAX = 2;
/** Si muchos usuarios abren la app a la vez, las preparaciones del historial se reparten en 1–5 s. */
const JITTER_MIN = 1000;
const JITTER_SPAN = 4000;
/**
 * Prefetch especulativos de red: como mucho 8 seguidos, y se recupera uno por minuto. La app puede
 * pasar horas abierta: un máximo por sesión dejaría de preparar a los pocos minutos. Lo que se
 * pulsa con ratón o lápiz no cuenta (la vista lo pediría igual); un toque en pantalla sí, porque
 * también empieza así un scroll por la lista.
 */
const BURST = 8;
const REFILL = 60_000;
const SLOW = new Set(['slow-2g', '2g']);

/** Network Information API: solo Chromium, y por eso no está en `lib.dom`. */
interface Connection {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

export interface PreparerOptions {
  model: Model;
  /** Guarda el historial en el dispositivo. */
  store: (value: string) => void;
  /** Avisa de que el historial ha cambiado: las sugerencias se vuelven a leer. */
  changed: () => void;
  data: Pick<DataClient, 'prefetch' | 'prefetchStats'>;
  /** Remote, nombre y parámetros de una ruta que se prepara (y se aprende); nada si no. */
  route: (
    path: string,
  ) => { remote: string; name: string; params: Readonly<Record<string, string>> } | undefined;
  /** Descarga el remote y lo deja listo para pintarse sin aviso de carga. */
  load: (remote: string, name: string) => Promise<RemoteModule>;
  now?: () => number;
  random?: () => number;
  online?: () => boolean;
  visible?: () => boolean;
  connection?: () => Connection | undefined;
}

export function createPreparer({
  model,
  store,
  changed,
  data,
  route,
  load,
  now = Date.now,
  random = Math.random,
  online = () => navigator.onLine,
  visible = () => document.visibilityState !== 'hidden',
  connection = () => (navigator as Navigator & { connection?: Connection }).connection,
}: PreparerOptions): Preparer & { dispose: () => void } {
  let tokens = BURST;
  let refilled = now();
  /** Lo programado y aún no empezado: la siguiente búsqueda, navegar u ocultar la app lo cancelan. */
  let pending = new AbortController();
  let focus: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  /** Cola de un elemento: una predicción nueva sustituye a la que espera. */
  let queued: (() => Promise<void>) | undefined;

  /** Lo que queda de budget, recuperado según el tiempo pasado. */
  function budget(): number {
    const at = now();
    tokens = Math.min(BURST, tokens + (at - refilled) / REFILL);
    refilled = at;
    return tokens;
  }

  /** Sin conexión, con la app oculta, con ahorro de datos o 2G, o sin budget, solo lo que se pulsa. */
  function speculative(): boolean {
    const network = connection();
    return (
      online() && visible() && !network?.saveData && !SLOW.has(network?.effectiveType ?? '') && budget() >= 1
    );
  }

  /** `counted`: lo que sale a la red gasta budget. */
  async function prepare(path: string, urgent: boolean, counted = !urgent): Promise<void> {
    const target = route(path);
    if (!target || !online()) return;
    try {
      const module = await load(target.remote, target.name);
      const requests = (module.queries?.(target.params) ?? []).map((query) => {
        const before = data.prefetchStats().requests;
        const request = data.prefetch(query, target.name, { urgent });
        // Solo cuenta lo que sale a la red: lo fresco o en curso no gasta budget.
        if (counted) tokens -= data.prefetchStats().requests - before;
        return request;
      });
      // De una en una: la siguiente espera a que esta termine.
      await Promise.all(requests);
    } catch {
      // Un fallo al preparar no afecta a la vista actual; abrirla después la carga como siempre (D7).
    }
  }

  async function drain(): Promise<void> {
    running = true;
    for (let task = queued; task; task = queued) {
      queued = undefined;
      await task();
    }
    running = false;
  }

  function enqueue(paths: readonly string[]): void {
    queued = async () => {
      for (const path of paths) if (speculative()) await prepare(path, false);
    };
    if (!running) void drain();
  }

  function cancel(): void {
    pending.abort();
    pending = new AbortController();
    clearTimeout(focus);
    queued = undefined;
  }

  function later(delay: number, task: () => void): void {
    const { signal } = pending;
    const timer = setTimeout(() => {
      background(task, signal);
    }, delay);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
    });
  }

  // Lo caducado sale del dispositivo aunque no se vuelva a navegar: puede ser compartido (D10).
  if (prune(model, now())) store(write(model));

  // Cada navegación de la persona cancela lo pendiente y, si es a un destino, se aprende con la
  // búsqueda de la que venía. Nunca los prefetch, que no navegan (D8).
  const stopNavigation = onNavigate((to, from) => {
    cancel();
    if (!route(to.path)) return;
    learn(model, to.path, new URLSearchParams(from.search).get('q') ?? '', now());
    store(write(model));
    changed();
  });
  const onVisibility = () => {
    if (!visible()) cancel();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    intent(path, signal) {
      if (signal === 'press') {
        void prepare(path, true);
        return;
      }
      if (signal === 'touch') {
        if (speculative()) void prepare(path, true, true);
        return;
      }
      clearTimeout(focus);
      focus = setTimeout(() => {
        enqueue([path]);
      }, FOCUS_DWELL);
    },
    anticipate(query, candidates) {
      cancel();
      if (candidates.length === 0) return;
      const history = normalize(query) === '';
      later(history ? JITTER_MIN + random() * JITTER_SPAN : SEARCH_PAUSE, () => {
        // Ordenados de más a menos probable: si el primero no llega al umbral, ninguno llega.
        const picks = shares(model, query, candidates, now())
          .filter(([, share], i) =>
            history ? i < HISTORY_MAX && share >= HISTORY_SHARE : i === 0 && share >= SEARCH_SHARE,
          )
          .map(([path]) => path);
        if (picks.length > 0) enqueue(picks);
      });
    },
    dispose() {
      cancel();
      stopNavigation();
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
