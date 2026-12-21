import type * as BarModule from './bar';
import { createPlayer, type ShellPlayer } from './player';

export type { ShellPlayer } from './player';
export type LoadBar = () => Promise<typeof BarModule | undefined>;

/**
 * El reproductor del shell con su barra diferida (add-persistent-player, D3). El `<audio>` vive en
 * el documento toda la sesión, sin controles y fuera de React. La barra y Media Session se
 * descargan la primera vez que suena un episodio; si no llegan, el audio se para al salir de su
 * página (D4).
 */
export function createShellPlayer({
  load,
  onError,
}: {
  load: () => Promise<typeof BarModule>;
  onError: (error: unknown) => void;
}): { player: ShellPlayer; loadBar: LoadBar } {
  const element = document.createElement('audio');
  document.body.append(element);
  let bar: ReturnType<LoadBar> | undefined;
  let ready = false;
  const player = createPlayer({
    element,
    ready: () => ready,
    onPlay: () => {
      void loadBar();
    },
  });
  const loadBar: LoadBar = () =>
    (bar ??= load().then(
      (module) => {
        module.connect(player);
        ready = true;
        return module;
      },
      (error: unknown) => {
        onError(error);
        return undefined;
      },
    ));
  return { player, loadBar };
}
