// Remotes que carga el shell: nombre → URL de su remoteEntry.js.
// En despliegue este archivo se genera por entorno; cambiarlo no requiere recompilar el shell.
// En local, los remotes están en el mismo equipo que el shell: así la app también se abre desde otro
// dispositivo de la red (`pnpm preview -- --host`).
window.__INDICAST_REMOTES__ = {
  mf_catalog: `http://${location.hostname}:3001/remoteEntry.js`,
  mf_podcast: `http://${location.hostname}:3002/remoteEntry.js`,
  mf_insights: `http://${location.hostname}:3004/remoteEntry.js`,
};
