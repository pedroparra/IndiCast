import type { NetworkMode, NetworkSimulation } from '@indicast/shell-api';

/** La misma clave que lee `network.ts` al arrancar (D3). */
const KEY = 'indicast:red';

/**
 * Red simulada de esta pestaña (add-network-simulation, D1–D3, D5), en el chunk diferido
 * `lazy-network` (D6). En «Lenta», lo que sale a la red (datos y remotes nuevos) espera 3 s; en
 * «Sin conexión», falla como sin red. En «Normal», sale al momento por el camino de siempre. El
 * modo dura lo que la pestaña, también al recargar.
 */
export const SLOW_DELAY = 3000;

export interface Network extends NetworkSimulation {
  /** Para el cliente de datos: falso en «Sin conexión», como sin red de verdad. */
  readonly isOnline: () => boolean;
  /** Hace `load` cuando toca: al momento, tras la espera o nunca. */
  readonly gate: <T>(load: () => Promise<T>, signal?: AbortSignal) => Promise<T>;
}

function tabStorage(): Storage | null {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

export function createNetwork({
  storage = tabStorage(),
  isOnline = () => navigator.onLine,
  events = globalThis,
  onChange = () => undefined,
}: {
  storage?: Storage | null;
  isOnline?: () => boolean;
  events?: EventTarget;
  /** Avisa al shell inicial de cada cambio: la cabecera lo dice (D5). */
  onChange?: () => void;
} = {}): Network {
  const saved = storage?.getItem(KEY);
  let mode: NetworkMode = saved === 'slow' || saved === 'offline' ? saved : 'normal';
  const listeners = new Set<() => void>();

  return {
    mode: () => mode,
    set(next) {
      if (next === mode) return;
      const back = mode === 'offline';
      mode = next;
      try {
        if (next === 'normal') storage?.removeItem(KEY);
        else storage?.setItem(KEY, next);
      } catch {
        // Sin sitio o sin permiso: el modo vive en memoria hasta recargar.
      }
      onChange();
      for (const listener of listeners) listener();
      // Como cuando vuelve la red de verdad: la capa de datos refresca lo caducado en pantalla.
      if (back) events.dispatchEvent(new Event('online'));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isOnline: () => mode !== 'offline' && isOnline(),
    gate(load, signal) {
      if (mode === 'normal') return load();
      if (mode === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
      return new Promise<void>((resolve, reject) => {
        signal?.throwIfAborted();
        const timer = setTimeout(resolve, SLOW_DELAY);
        signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(signal.reason as Error);
        });
      }).then(load);
    },
  };
}
