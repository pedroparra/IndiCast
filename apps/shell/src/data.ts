import { createDataClient, type DataClient, type DataClientOptions } from '@indicast/data';
import { beginLoading } from './loading';

/**
 * El cliente de datos del shell (add-data-layer, D1): uno para todos los MFEs, conectado a
 * la barra de carga de la cabecera. Las opciones solo se cambian en los tests.
 */
export function createShellData(options: DataClientOptions = {}): DataClient {
  return createDataClient({ onNetworkStart: beginLoading, ...options });
}
