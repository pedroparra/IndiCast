import { ViewTitle, type Playback, type Track } from '@indicast/shell-api';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bar, connect } from './bar';
import type { Playing, ShellPlayer } from './player';

const track: Track = {
  src: 'https://audio.example/1.mp3',
  title: 'Episodio 1',
  podcast: 'Podcast 1',
  cover: 'https://img.example/80.jpg',
  artwork: 'https://img.example/512.jpg',
  path: '/podcast/1/episode/1',
};

/** Un `<audio>` de jsdom con lo que la barra lee y hace: reproducir, pausar, tiempo y duración. */
function fakeAudio({ duration = 600, time = 100 } = {}) {
  const element = document.createElement('audio');
  let paused = true;
  let currentTime = time;
  Object.defineProperties(element, {
    paused: { get: () => paused },
    duration: { get: () => duration },
    currentTime: {
      get: () => currentTime,
      // Como el navegador: el aviso del salto llega después, no al asignarlo.
      set: (value: number) => {
        currentTime = value;
      },
    },
  });
  const play = vi.fn(() => {
    paused = false;
    element.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  const pause = vi.fn(() => {
    paused = true;
    element.dispatchEvent(new Event('pause'));
  });
  Object.assign(element, { play, pause });
  return { element, play, pause };
}

function fakePlayer(
  element: HTMLAudioElement,
  { failed = false, state = 'playing' }: { failed?: boolean; state?: Playback } = {},
) {
  const listeners = new Set<() => void>();
  let now: Playing | null = { track, element };
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const player: ShellPlayer = {
    play: () => undefined,
    pause: () => undefined,
    state: () => state,
    visit: () => () => undefined,
    failed: () => failed,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => now,
    close: () => {
      now = null;
      changed();
    },
  };
  const set = (next: Playing | null) => {
    now = next;
    changed();
  };
  return { player, set };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('barra del reproductor', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('enseña el episodio cargado con su portada, su página, su podcast y sus botones', () => {
    const { player } = fakePlayer(fakeAudio().element);
    render(<Bar player={player} />);
    const bar = screen.getByRole('region', { name: 'Reproductor' });
    expect(screen.getByRole('link', { name: 'Episodio 1' }).getAttribute('href')).toBe(track.path);
    expect(bar.textContent).toContain('Podcast 1');
    expect(bar.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Retroceder 15 segundos',
      'Reproducir',
      'Avanzar 30 segundos',
      'Cerrar el reproductor',
    ]);
  });

  it('el botón de reproducir dice de qué episodio es', () => {
    const { player } = fakePlayer(fakeAudio().element);
    render(<Bar player={player} />);
    const title = screen.getByRole('link', { name: 'Episodio 1' });
    const toggle = screen.getByRole('button', { name: 'Reproducir' });
    expect(title.id).not.toBe('');
    expect(toggle.getAttribute('aria-describedby')).toBe(title.id);
  });

  it('mientras el audio carga, lo dice en lugar del podcast y lo anuncia', () => {
    const { player } = fakePlayer(fakeAudio().element, { state: 'loading' });
    render(<Bar player={player} />);
    const bar = screen.getByRole('region', { name: 'Reproductor' });
    expect(bar.textContent).toContain('Cargando el audio…');
    expect(bar.textContent).not.toContain('Podcast 1');
    expect(screen.getByRole('status').textContent).toBe('Cargando el audio…');
  });

  it('el aviso existe desde el principio, vacío, para que se anuncie lo que llegue', () => {
    const { player } = fakePlayer(fakeAudio().element);
    render(<Bar player={player} />);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('sin nada cargado no hay barra', () => {
    const { player, set } = fakePlayer(fakeAudio().element);
    render(<Bar player={player} />);
    act(() => {
      set(null);
    });
    expect(screen.queryByRole('region', { name: 'Reproductor' })).toBeNull();
  });

  it('reproduce y pausa, y el botón dice lo que hará', () => {
    const { element, play, pause } = fakeAudio();
    const { player } = fakePlayer(element);
    render(<Bar player={player} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeDefined();
  });

  it('retrocede 15 segundos y avanza 30, sin pasar del principio ni del final', () => {
    const { element: audio } = fakeAudio({ duration: 120, time: 10 });
    const { player } = fakePlayer(audio);
    render(<Bar player={player} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retroceder 15 segundos' }));
    expect(audio.currentTime).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Avanzar 30 segundos' }));
    expect(audio.currentTime).toBe(30);
    audio.currentTime = 100;
    fireEvent.click(screen.getByRole('button', { name: 'Avanzar 30 segundos' }));
    expect(audio.currentTime).toBe(120);
  });

  it('el control de posición dice el punto en palabras y salta al moverlo', () => {
    const { element: audio } = fakeAudio({ duration: 3600, time: 723 });
    const { player } = fakePlayer(audio);
    render(<Bar player={player} />);
    const seek = screen.getByRole('slider', { name: 'Punto del episodio' });
    expect(seek.getAttribute('max')).toBe('3600');
    expect(seek.getAttribute('aria-valuetext')).toBe('12 minutos y 3 segundos de 1 hora');
    expect(screen.getByRole('region', { name: 'Reproductor' }).textContent).toContain('12:03');

    // Con el foco, el control no cambia solo mientras suena: un lector de pantalla no hablaría sin parar.
    act(() => {
      seek.focus();
    });
    act(() => {
      audio.currentTime = 725;
      audio.dispatchEvent(new Event('timeupdate'));
    });
    expect(seek.getAttribute('aria-valuetext')).toBe('12 minutos y 3 segundos de 1 hora');
    expect(screen.getByRole('region', { name: 'Reproductor' }).textContent).toContain('12:05');

    // Un valor por encima del máximo lo recorta el propio control: se prueba dentro del rango.
    fireEvent.change(seek, { target: { value: '1861' } });
    expect(audio.currentTime).toBe(1861);
    expect(seek.getAttribute('aria-valuetext')).toBe('31 minutos y 1 segundo de 1 hora');
  });

  it('sin duración conocida, el control de posición no se puede usar', () => {
    const { element: audio } = fakeAudio({ duration: Infinity, time: 5 });
    const { player } = fakePlayer(audio);
    render(<Bar player={player} />);
    const seek = screen.getByRole('slider', { name: 'Punto del episodio' });
    expect((seek as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('region', { name: 'Reproductor' }).textContent).not.toMatch(/Infinity|NaN/);
  });

  it('cerrar devuelve el foco a donde estaba antes de entrar en la barra', () => {
    const { player } = fakePlayer(fakeAudio().element);
    render(
      <>
        <ViewTitle>Top 100</ViewTitle>
        <button type="button">Último podcast</button>
        <Bar player={player} />
      </>,
    );
    const before = screen.getByRole('button', { name: 'Último podcast' });
    const close = screen.getByRole('button', { name: 'Cerrar el reproductor' });
    fireEvent.focusIn(close, { relatedTarget: before });
    fireEvent.click(close);
    expect(document.activeElement).toBe(before);
  });

  it('cerrar para el audio, quita la barra y lleva el foco al título de la vista', () => {
    const { player } = fakePlayer(fakeAudio().element);
    const close = vi.spyOn(player, 'close');
    render(
      <>
        <ViewTitle>Top 100</ViewTitle>
        <Bar player={player} />
      </>,
    );
    const button = screen.getByRole('button', { name: 'Cerrar el reproductor' });
    button.focus();
    fireEvent.click(button);
    expect(close).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('region', { name: 'Reproductor' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Top 100' }));
  });

  it('si el audio no carga, lo dice en lugar del podcast', () => {
    const { player } = fakePlayer(fakeAudio().element, { failed: true });
    render(<Bar player={player} />);
    const bar = screen.getByRole('region', { name: 'Reproductor' });
    expect(bar.textContent).toContain('No se ha podido cargar el audio');
    expect(bar.textContent).not.toContain('Podcast 1');
  });
});

describe('controles del sistema', () => {
  function fakeSession(unsupported?: MediaSessionAction) {
    const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
    const session = {
      metadata: null as MediaMetadata | null,
      setActionHandler: vi.fn((action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
        if (action === unsupported) throw new TypeError('No admitida');
        handlers.set(action, handler);
      }),
    };
    const run = (action: MediaSessionAction) => {
      handlers.get(action)?.({ action });
    };
    return { session: session as unknown as MediaSession, run };
  }

  beforeEach(() => {
    vi.stubGlobal(
      'MediaMetadata',
      class {
        readonly title: string;
        readonly artist: string;
        readonly artwork: readonly MediaImage[];
        constructor({ title = '', artist = '', artwork = [] }: MediaMetadataInit) {
          this.title = title;
          this.artist = artist;
          this.artwork = artwork;
        }
      },
    );
  });

  it('El sistema muestra el episodio que suena y responde a sus controles', () => {
    const { element: audio, play, pause } = fakeAudio({ time: 100 });
    const { player, set } = fakePlayer(audio);
    const { session, run } = fakeSession();
    connect(player, session);
    expect(session.metadata).toMatchObject({
      title: 'Episodio 1',
      artist: 'Podcast 1',
      artwork: [{ src: track.artwork, sizes: '512x512' }],
    });

    run('play');
    expect(play).toHaveBeenCalledTimes(1);
    run('pause');
    expect(pause).toHaveBeenCalledTimes(1);
    run('seekbackward');
    expect(audio.currentTime).toBe(85);
    run('seekforward');
    expect(audio.currentTime).toBe(115);

    act(() => {
      set(null);
    });
    expect(session.metadata).toBeNull();
  });

  it('una acción que el navegador no admite no impide las demás', () => {
    const { element: audio, pause } = fakeAudio();
    const { player } = fakePlayer(audio);
    const { session, run } = fakeSession('seekbackward');
    connect(player, session);
    run('pause');
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('sin Media Session no hace nada', () => {
    const { player } = fakePlayer(fakeAudio().element);
    expect(() => {
      connect(player, undefined);
    }).not.toThrow();
  });
});
