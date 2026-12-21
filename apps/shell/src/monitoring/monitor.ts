/**
 * La cola de errores del shell (add-error-monitoring, D2, D3 y D5). Va en el chunk inicial y
 * escucha desde antes del primer render, pero no procesa nada: guarda lo que llega y, con el
 * primer evento, descarga el código que lo envía (`lazy-monitoring`). Una sesión sin errores no
 * descarga nada; sin DSN, ni siquiera escucha.
 */
import type { DataClient, DataWarning } from '@indicast/data';
import { onNavigate } from '@indicast/shell-api';

/** Configuración de despliegue: `/monitoring.config.js` (D7). */
export interface MonitoringConfig {
  readonly dsn?: string;
  readonly environment?: string;
  readonly release?: string;
  readonly sampleRate?: number;
}

/** Lo que guarda la cola, sin procesar: el chunk diferido lo convierte en evento. */
export interface Report {
  /** Un `Error` o, en los avisos, su texto. */
  readonly error: unknown;
  readonly level: 'error' | 'warning';
  /** El MFE, si el origen lo sabe (D4). */
  readonly mfe?: string;
  /** Los MFEs de una petición duplicada. */
  readonly mfes?: readonly string[];
  readonly context?: Readonly<Record<string, unknown>>;
}

export interface Navigation {
  readonly path: string;
  readonly at: number;
}

/** Lo que recibe el chunk diferido: las migas (D6) y la capa de datos, para no vigilar sus envíos (D5). */
export interface SenderDeps {
  readonly navigations: readonly Navigation[];
  readonly data: Pick<DataClient, 'records' | 'ignoreUnattributed'> | undefined;
}

export interface Sender {
  send: (report: Report) => void;
}

interface Options {
  config: MonitoringConfig | undefined;
  load: () => Promise<{ start: (config: MonitoringConfig, deps: SenderDeps) => Sender }>;
  /** Recibe `error`, `unhandledrejection` y `online`. Por defecto, `window`. */
  events?: EventTarget;
  online?: () => boolean;
  now?: () => number;
}

/** Eventos por carga de página: si fallan muchos usuarios a la vez, bastan para ver la causa. */
const MAX_EVENTS = 10;
const MAX_NAVIGATIONS = 10;

export function createMonitor({
  config,
  load,
  events = window,
  online = () => navigator.onLine,
  now = Date.now,
}: Options) {
  const queue: Report[] = [];
  const navigations: Navigation[] = [];
  let data: SenderDeps['data'];
  let accepted = 0;
  let last = '';
  let loading = false;
  let sender: Sender | undefined;

  function report(item: Report): void {
    if (!config?.dsn || accepted >= MAX_EVENTS) return;
    // El mismo error seguido (un bucle de render, un temporizador) cuenta una vez.
    const { error } = item;
    const key = error instanceof Error ? `${error.message}\n${String(error.stack)}` : String(error);
    if (key === last) return;
    last = key;
    accepted++;
    if (sender) sender.send(item);
    else {
      queue.push(item);
      connect();
    }
  }

  function connect(): void {
    if (loading || !config) return;
    // Sin conexión no se pide nada: se espera a que vuelva.
    if (!online()) {
      events.addEventListener('online', connect, { once: true });
      return;
    }
    loading = true;
    load()
      .then(({ start }) => {
        sender = start(config, { navigations, data });
        for (const item of queue.splice(0)) sender.send(item);
      })
      .catch((error: unknown) => {
        // Se vuelve a intentar con el siguiente evento. Nunca un error nuevo: entraría en bucle.
        loading = false;
        console.warn('No se ha podido cargar la monitorización de errores.', error);
      });
  }

  const onError = (event: Event) => {
    const target = event as ErrorEvent;
    report({ error: (target.error as unknown) ?? target.message, level: 'error' });
  };
  const onRejection = (event: Event) => {
    report({ error: (event as PromiseRejectionEvent).reason, level: 'error' });
  };
  // Viven lo que la página: no hay `dispose` que pagar en el arranque (los tests sueltan la
  // suscripción a las navegaciones por su cuenta).
  if (config?.dsn) {
    events.addEventListener('error', onError);
    events.addEventListener('unhandledrejection', onRejection);
    onNavigate((to) => {
      if (navigations.push({ path: to.path, at: now() }) > MAX_NAVIGATIONS) navigations.shift();
    });
  }

  return {
    report,
    /** Para `onWarning` de la capa de datos (D8). */
    warn: ({ message, url, keys, mfes }: DataWarning) => {
      report({ error: message, level: 'warning', mfes, context: { url, keys } });
    },
    /** Conecta la capa de datos: sus registros van en las migas. */
    watch: (client: SenderDeps['data']) => {
      data = client;
    },
  };
}
