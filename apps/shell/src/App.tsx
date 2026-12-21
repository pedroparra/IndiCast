import type { DataClient } from '@indicast/data';
import {
  DataContext,
  PredictionContext,
  ShellContext,
  type Prediction,
  type ShellInfo,
} from '@indicast/shell-api';
import { Header } from './Header';
import { loadNetwork, through } from './network';
import { loadRemote } from './remotes/loader';
import { RoutedArea } from './routes';

const shell: ShellInfo = { appName: 'IndiCast', network: loadNetwork };
/** El remote de `/rendimiento`: tiene el control de la red simulada. */
const CONTROL = 'mf_insights';

/**
 * Un remote que aún no se había cargado también pasa por la red simulada (add-network-simulation,
 * D1). El del control no: es donde se vuelve a «Normal», y sin él la pestaña se quedaría sin red
 * hasta cerrarla. Al pedirlo se descarga también la simulación, a la vez.
 */
export const loadApp = (remote: string) =>
  remote === CONTROL
    ? (void loadNetwork(), loadRemote(remote, './App'))
    : through(() => loadRemote(remote, './App'));

export function App({ data, prediction }: { data: DataClient; prediction: Prediction }) {
  return (
    <ShellContext value={shell}>
      <DataContext value={data}>
        <PredictionContext value={prediction}>
          <Header />
          <main>
            <RoutedArea load={loadApp} />
          </main>
        </PredictionContext>
      </DataContext>
    </ShellContext>
  );
}
