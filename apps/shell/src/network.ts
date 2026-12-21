import type { NetworkMode } from '@indicast/shell-api';
import type { Network } from './simulation';

/*
 * La red simulada de la pestaña (add-network-simulation, D1, D6). Casi nunca se usa, así que el
 * shell inicial solo guarda el modo y sabe cuándo descargar la simulación: si la pestaña guarda un
 * modo o si se abre el control. Hasta entonces, todo sale a la red por el camino de siempre.
 */
let saved: NetworkMode = 'normal';
try {
  // La misma clave que escribe `simulation.ts` (D3); sin importarla, para no unir los dos chunks.
  const value = sessionStorage.getItem('indicast:red');
  if (value === 'slow' || value === 'offline') saved = value;
} catch {
  // Sin `sessionStorage` no hay modo guardado.
}

let network: Network | undefined;
let loading: Promise<Network | undefined> | undefined;
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

/**
 * Siempre la misma promesa, también si la descarga falla: entonces se resuelve sin simulación, todo
 * sigue por el camino de siempre y el control no se pinta. Volver a pedirla en cada render haría que
 * `use()` entrara en bucle.
 */
export const loadNetwork = (): Promise<Network | undefined> =>
  (loading ??= import(/* webpackChunkName: "lazy-network" */ './simulation').then(
    ({ createNetwork }) => (network = createNetwork({ onChange: changed })),
    () => undefined,
  ));

if (saved !== 'normal') void loadNetwork();

/** El modo de ahora, para la cabecera: el guardado hasta que llega la simulación. */
export const networkMode = (): NetworkMode => network?.mode() ?? saved;

/** Avisa de cada cambio de modo, para `useSyncExternalStore`. */
export function subscribeNetwork(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Para el cliente de datos y los remotes: con la simulación descargada, pasa por ella. */
export const through = <T>(send: () => Promise<T>, signal?: AbortSignal): Promise<T> =>
  network
    ? network.gate(send, signal)
    : saved === 'normal'
      ? send()
      : loadNetwork().then((loaded) => (loaded ? loaded.gate(send, signal) : send()));

/** Para el cliente de datos: falso en «Sin conexión», como sin red de verdad, también al arrancar. */
export const isOnline = (): boolean =>
  network ? network.isOnline() : saved !== 'offline' && navigator.onLine;
