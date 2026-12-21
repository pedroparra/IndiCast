import type { DataClient, Query, QueryState } from '@indicast/data';
import {
  createContext,
  createElement,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

// Datos (add-data-layer, D8 y D10) ---------------------------------------------------------

/** Cliente de datos que crea el shell, una sola vez para todos los MFEs. */
export const DataContext = createContext<DataClient | null>(null);
DataContext.displayName = 'IndiCastDataContext';

const MfeContext = createContext('shell');
MfeContext.displayName = 'IndiCastMfe';

/** El shell envuelve cada remote con su nombre: así sus peticiones quedan atribuidas a él. */
export function MfeScope({ name, children }: { name: string; children?: ReactNode }) {
  return createElement(MfeContext, { value: name }, children);
}

export type QueryResult<T> = QueryState<T> & {
  /** Fuerza una petición de red (un botón «Actualizar»), sin duplicar la que esté en curso. */
  refresh: () => void;
};

/**
 * Datos de una consulta: los guardados al instante y los de la red cuando hagan falta.
 * La clave identifica el recurso; la petición se repite solo si cambia la clave.
 */
export function useQuery<T>(query: Query<T>): QueryResult<T> {
  const client = use(DataContext);
  if (!client) throw new Error('useQuery() solo funciona dentro del shell de IndiCast.');
  const mfe = use(MfeContext);
  const { key } = query;

  const subscribe = useCallback((listener: () => void) => client.subscribe(key, listener), [client, key]);
  const state = useSyncExternalStore(subscribe, () => client.getState<T>(key));

  const ensure = useEffectEvent(() => {
    void client.ensure(query, mfe);
  });
  useEffect(() => {
    ensure();
  }, [client, key, mfe]);

  const refresh = useCallback(() => {
    void client.refresh(query, mfe);
  }, [client, query, mfe]);

  return { ...state, refresh };
}
