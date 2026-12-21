import { createDataClient, type DataClient, type DataClientOptions } from '@indicast/data';
import { beginLoading } from './loading';
import { isOnline, through } from './network';

/**
 * El cliente de datos del shell (add-data-layer, D1): uno para todos los MFEs, conectado a
 * la barra de carga de la cabecera y a la red simulada (add-network-simulation, D1). Las
 * opciones solo se cambian en los tests.
 */
export function createShellData(options: DataClientOptions = {}): DataClient {
  return createDataClient({
    onNetworkStart: beginLoading,
    through,
    isOnline,
    ...options,
  });
}
