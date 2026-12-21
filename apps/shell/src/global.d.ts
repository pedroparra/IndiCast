import type { MonitoringConfig } from './monitoring/monitor';

declare global {
  interface Window {
    /** Nombre del remote → URL de su remoteEntry.js. Lo define /remotes.config.js en despliegue. */
    __INDICAST_REMOTES__?: Record<string, string>;
    /** Destino de los errores. Lo define /monitoring.config.js en despliegue (add-error-monitoring, D7). */
    __INDICAST_MONITORING__?: MonitoringConfig;
  }
}

export {};
