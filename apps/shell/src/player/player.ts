import type { Player, Track } from '@indicast/shell-api';

/** El episodio cargado en el reproductor y su `<audio>`. */
export interface Playing {
  readonly track: Track;
  readonly element: HTMLAudioElement;
}

export interface ShellPlayer extends Player {
  readonly snapshot: () => Playing | null;
  /** Para el audio, deja de descargarlo y quita la barra. */
  readonly close: () => void;
}

/**
 * El reproductor del shell (add-persistent-player, D1) sobre un único `<audio>` sin controles.
 * `onPlay` avisa cada vez que se pide reproducir; `ready` dice si la barra ya está para controlarlo
 * fuera de la página del episodio (D4).
 */
export function createPlayer({
  element,
  onPlay,
  ready,
}: {
  element: HTMLAudioElement;
  onPlay: () => void;
  ready: () => boolean;
}): ShellPlayer {
  const listeners = new Set<() => void>();
  const failed = new Set<string>();
  let current: Track | null = null;
  let snapshot: Playing | null = null;
  /** Si el episodio actual ya ha empezado a sonar: hasta entonces, «cargando». */
  let started = false;

  const changed = () => {
    snapshot = current && { track: current, element };
    for (const listener of listeners) listener();
  };
  for (const event of ['play', 'pause', 'ended', 'emptied']) element.addEventListener(event, changed);
  element.addEventListener('playing', () => {
    started = true;
    changed();
  });
  element.addEventListener('error', () => {
    if (current) failed.add(current.src);
    changed();
  });

  return {
    play(track) {
      // Otro episodio, o el mismo después de un fallo: se carga (de nuevo).
      if (current?.src !== track.src || failed.has(track.src)) {
        current = track;
        started = false;
        failed.delete(track.src);
        // Solo ahora se descarga audio (add-podcast-views, D8).
        element.src = track.src;
      }
      // Si el navegador lo rechaza, el botón sigue diciendo «Reproducir»; un fallo de carga llega por `error`.
      Promise.resolve(element.play()).catch(() => undefined);
      onPlay();
      changed();
    },
    pause: () => {
      element.pause();
    },
    state: (src) =>
      current?.src !== src
        ? 'idle'
        : element.paused || failed.has(src)
          ? 'paused'
          : started
            ? 'playing'
            : 'loading',
    failed: (src) => failed.has(src),
    visit: (src) => () => {
      // Sin barra con que controlarlo, el audio no sigue sonando fuera de su página.
      if (!ready() && current?.src === src) element.pause();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => snapshot,
    close() {
      element.pause();
      current = null;
      element.removeAttribute('src');
      element.load();
      changed();
    },
  };
}
