import type { DataClient } from '@indicast/data';
import {
  DataContext,
  PredictionContext,
  ShellContext,
  type Prediction,
  type ShellInfo,
} from '@indicast/shell-api';
import { Header } from './Header';
import { loadRemote } from './remotes/loader';
import { RoutedArea } from './routes';

const shell: ShellInfo = { appName: 'IndiCast' };
export const loadApp = (remote: string) => loadRemote(remote, './App');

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
