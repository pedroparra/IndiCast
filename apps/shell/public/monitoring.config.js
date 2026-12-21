// Monitorización de errores (add-error-monitoring, D7). En despliegue este archivo se genera por
// entorno, como remotes.config.js; cambiarlo no requiere recompilar el shell.
// Sin DSN no se descarga el SDK ni se envía nada: es lo que pasa en local.
window.__INDICAST_MONITORING__ = {
  dsn: '',
  environment: 'local',
  // release: versión desplegada del shell, para agrupar los errores por versión en Sentry.
  sampleRate: 1,
};
