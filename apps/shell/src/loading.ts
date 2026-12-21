import { useEffect, useSyncExternalStore } from 'react';

/**
 * Trabajo en curso que el usuario está esperando (remotes que se descargan y, más
 * adelante, peticiones de datos). La cabecera muestra la barra de carga mientras haya alguno.
 */
let pending = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Marca el inicio de una espera; la función devuelta la termina (solo cuenta una vez). */
export function beginLoading(): () => void {
  pending++;
  emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    pending--;
    emit();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useIsLoading(): boolean {
  return useSyncExternalStore(subscribe, () => pending > 0);
}

/** Mantiene la espera activa mientras el componente que la llama esté montado. */
export function useLoadingWhileMounted(): void {
  useEffect(() => beginLoading(), []);
}
