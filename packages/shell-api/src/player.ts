import { createContext, use, useEffect, useSyncExternalStore } from 'react';

/** Un episodio que se puede reproducir (add-persistent-player). */
export interface Track {
  readonly src: string;
  readonly title: string;
  readonly podcast: string;
  /** La portada pequeña, para la barra. */
  readonly cover: string;
  /** La portada grande, para los controles del sistema. */
  readonly artwork: string;
  /** La ruta de su página. */
  readonly path: string;
}

/** Cómo está un episodio en el reproductor: sin cargar, cargando (aún no suena), sonando o en pausa. */
export type Playback = 'idle' | 'loading' | 'playing' | 'paused';

/**
 * El reproductor del shell: un único `<audio>` que no es de React y sigue sonando al cambiar de
 * vista. Lo controla la barra del shell; un remote solo pide reproducir o pausar su episodio.
 */
export interface Player {
  /** Reanuda `track` si es el que suena; si no, lo carga y lo reproduce en lugar del anterior. */
  readonly play: (track: Track) => void;
  readonly pause: () => void;
  readonly state: (src: string) => Playback;
  /** Si el audio de esa URL no ha podido cargar. */
  readonly failed: (src: string) => boolean;
  /** La página del episodio está abierta hasta que se llama a la función que devuelve. */
  readonly visit: (src: string) => () => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export const PlayerContext = createContext<Player | null>(null);

const never = () => () => undefined;

/**
 * El botón de un episodio: cómo está, si ha fallado y `toggle()`. `null` sin reproductor del shell:
 * la vista pinta entonces su propio `<audio>`.
 */
export function useEpisodePlayer(
  track: Track,
): { readonly state: Playback; readonly failed: boolean; readonly toggle: () => void } | null {
  const player = use(PlayerContext);
  const { src } = track;
  const subscribe = player?.subscribe ?? never;
  const state = useSyncExternalStore(subscribe, () => player?.state(src) ?? 'idle');
  const failed = useSyncExternalStore(subscribe, () => player?.failed(src) ?? false);
  useEffect(() => player?.visit(src), [player, src]);
  if (!player) return null;
  return {
    state,
    failed,
    toggle: () => {
      // Mientras carga, el botón ya dice «Pausar»: pulsarlo lo para.
      if (state === 'playing' || state === 'loading') player.pause();
      else player.play(track);
    },
  };
}
