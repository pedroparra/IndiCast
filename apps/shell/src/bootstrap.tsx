import '@indicast/ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, loadApp } from './App';
import { createShellData } from './data';
import { createMonitor } from './monitoring/monitor';
import { createShellPlayer } from './player';
import { createPrediction } from './predict/prediction';
import { prepareRemote, reportRemoteErrors } from './remotes/RemoteArea';
import { preparedRoute } from './routes';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root en index.html.');

// Los errores se recogen desde antes del primer render. El código que los envía solo se descarga
// si hay alguno, y solo con DSN (add-error-monitoring, D2).
const monitor = createMonitor({
  config: window.__INDICAST_MONITORING__,
  load: () => import(/* webpackChunkName: "lazy-monitoring" */ './monitoring/sender'),
});
reportRemoteErrors((error, mfe, componentStack) => {
  monitor.report({ error, level: 'error', mfe, context: { componentStack } });
});
/** Una pieza diferida que no llega: la app sigue sin ella, y se avisa (D3). */
const lost = (piece: string) => (error: unknown) => {
  const message = `No se ha podido cargar ${piece}.`;
  console.warn(message, error);
  monitor.report({ error: message, level: 'warning', mfe: 'shell', context: { cause: String(error) } });
};

// Un único cliente de datos para todos los MFEs, creado antes del primer render. Sus avisos
// (duplicados y peticiones fuera de ella) van a la monitorización (D8).
const data = createShellData({ onWarning: monitor.warn });
monitor.watch(data);
// El historial de la predicción se lee al arrancar: las sugerencias salen en el primer render.
const { prediction, model, store, changed, attach } = createPrediction();

// El audio sigue al cambiar de vista: la barra y los controles del sistema llegan la primera vez
// que suena un episodio (add-persistent-player, D2).
const audio = createShellPlayer({
  load: () => import(/* webpackChunkName: "lazy-player" */ './player/bar'),
  onError: lost('lazy-player'),
});

createRoot(root).render(
  <StrictMode>
    <App data={data} prediction={prediction} audio={audio} />
  </StrictMode>,
);

// Lo que decide qué preparar llega después del primer render (add-search-prediction, D1).
import(/* webpackChunkName: "lazy-predict" */ './predict/preparer')
  .then(({ createPreparer }) => {
    attach(
      createPreparer({
        model,
        store,
        changed,
        data,
        route: preparedRoute,
        load: (remote, name) => prepareRemote(name, () => loadApp(remote)),
      }),
    );
  })
  .catch(lost('lazy-predict'));

// Los componentes del design system llegan después del primer render (add-design-system, D4):
// el HTML que mejoran ya funciona sin ellos.
import(/* webpackChunkName: "lazy-ui" */ '@indicast/ui')
  .then(({ defineElements }) => {
    defineElements();
  })
  .catch(lost('lazy-ui'));
