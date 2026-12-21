import { createContext, use } from 'react';

/**
 * Contrato entre el shell y los microfrontends.
 *
 * Se comparte como singleton de Module Federation: shell y remotes ven la misma
 * instancia de este módulo y, por tanto, el mismo contexto.
 */
export interface ShellInfo {
  readonly appName: string;
  /**
   * Descarga la red simulada de esta pestaña, si el shell la ofrece (add-network-simulation, D4).
   * Devuelve siempre la misma promesa: se puede pasar a `use()`. Sin red simulada, `undefined`.
   */
  readonly network?: () => Promise<NetworkSimulation | undefined>;
}

/** «Normal», «Lenta» (3 segundos más por petición) o «Sin conexión». */
export type NetworkMode = 'normal' | 'slow' | 'offline';

/** Funciones sueltas, sin `this`: se pueden pasar tal cual a `useSyncExternalStore`. */
export interface NetworkSimulation {
  readonly mode: () => NetworkMode;
  readonly set: (mode: NetworkMode) => void;
  /** Avisa de cada cambio de modo; devuelve cómo darse de baja. */
  readonly subscribe: (listener: () => void) => () => void;
}

export const ShellContext = createContext<ShellInfo | null>(null);
ShellContext.displayName = 'IndiCastShellContext';

export function useShell(): ShellInfo {
  const shell = use(ShellContext);
  if (!shell) throw new Error('useShell() solo funciona dentro del shell de IndiCast.');
  return shell;
}
