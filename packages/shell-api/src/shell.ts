import { createContext, use } from 'react';

/**
 * Contrato entre el shell y los microfrontends.
 *
 * Se comparte como singleton de Module Federation: shell y remotes ven la misma
 * instancia de este módulo y, por tanto, el mismo contexto.
 */
export interface ShellInfo {
  readonly appName: string;
}

export const ShellContext = createContext<ShellInfo | null>(null);
ShellContext.displayName = 'IndiCastShellContext';

export function useShell(): ShellInfo {
  const shell = use(ShellContext);
  if (!shell) throw new Error('useShell() solo funciona dentro del shell de IndiCast.');
  return shell;
}
