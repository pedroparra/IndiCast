import type { DataClient } from '@indicast/data';
import {
  DataContext,
  PlayerContext,
  PredictionContext,
  ShellContext,
  type Prediction,
  type ShellInfo,
} from '@indicast/shell-api';
import { Suspense, use, useSyncExternalStore } from 'react';
import { Header } from './Header';
import { loadNetwork, through } from './network';
import type { LoadBar, ShellPlayer } from './player';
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

/** El reproductor del shell y lo que descarga su barra (add-persistent-player). */
export interface Audio {
  readonly player: ShellPlayer;
  readonly loadBar: LoadBar;
}

export function App({
  data,
  prediction,
  audio,
}: {
  data: DataClient;
  prediction: Prediction;
  audio?: Audio;
}) {
  return (
    <ShellContext value={shell}>
      <DataContext value={data}>
        <PredictionContext value={prediction}>
          <PlayerContext value={audio?.player ?? null}>
            <Header />
            <main>
              <RoutedArea load={loadApp} />
            </main>
            {/* Después de <main>: sus estilos le reservan abajo el alto de la barra. */}
            {audio && <PlayerBar audio={audio} />}
          </PlayerContext>
        </PredictionContext>
      </DataContext>
    </ShellContext>
  );
}

/** La barra, en todas las vistas, desde que suena un episodio; su código llega con `lazy-player`. */
function PlayerBar({ audio }: { audio: Audio }) {
  const now = useSyncExternalStore(audio.player.subscribe, audio.player.snapshot);
  if (!now) return null;
  return (
    <Suspense fallback={null}>
      <LoadedBar audio={audio} />
    </Suspense>
  );
}

function LoadedBar({ audio }: { audio: Audio }) {
  const module = use(audio.loadBar());
  return module ? <module.Bar player={audio.player} /> : null;
}
