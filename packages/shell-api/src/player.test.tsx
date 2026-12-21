import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerContext, useEpisodePlayer, type Playback, type Player, type Track } from './index';

afterEach(cleanup);

const track: Track = {
  src: 'https://audio.example/1.mp3',
  title: 'Episodio 1',
  podcast: 'Podcast',
  cover: 'https://img.example/80.jpg',
  artwork: 'https://img.example/512.jpg',
  path: '/podcast/1/episode/1',
};

/** Reproductor falso: un episodio que suena o no, y lo que se le pide. */
function fakePlayer() {
  const listeners = new Set<() => void>();
  let current: string | null = null;
  let paused = true;
  let broken = false;
  const left = vi.fn();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const player: Player = {
    play: vi.fn((next: Track) => {
      current = next.src;
      paused = false;
      changed();
    }),
    pause: vi.fn(() => {
      paused = true;
      changed();
    }),
    state: (src): Playback => (src !== current ? 'idle' : paused ? 'paused' : 'playing'),
    failed: (src) => broken && src === current,
    visit: vi.fn(() => left),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const fail = () => {
    broken = true;
    changed();
  };
  return { player, left, fail };
}

function Episode({ track: current }: { track: Track }) {
  const episode = useEpisodePlayer(current);
  if (!episode) return <audio data-testid="own" />;
  return (
    <>
      <button type="button" onClick={episode.toggle}>
        {episode.state === 'playing' || episode.state === 'loading' ? 'Pausar' : 'Reproducir'}
      </button>
      {episode.failed && <p>Falló</p>}
    </>
  );
}

describe('useEpisodePlayer', () => {
  it('reproduce y pausa su episodio en el reproductor del shell', () => {
    const { player } = fakePlayer();
    render(
      <PlayerContext value={player}>
        <Episode track={track} />
      </PlayerContext>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    expect(player.play).toHaveBeenCalledWith(track);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(player.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('mientras el audio carga, el botón ya dice «Pausar» y lo pausa', () => {
    const { player } = fakePlayer();
    const loading: Player = { ...player, state: () => 'loading' };
    render(
      <PlayerContext value={loading}>
        <Episode track={track} />
      </PlayerContext>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.play).not.toHaveBeenCalled();
  });

  it('avisa al reproductor mientras la página del episodio está abierta', () => {
    const { player, left } = fakePlayer();
    const { unmount } = render(
      <PlayerContext value={player}>
        <Episode track={track} />
      </PlayerContext>,
    );
    expect(player.visit).toHaveBeenCalledWith(track.src);
    expect(left).not.toHaveBeenCalled();
    unmount();
    expect(left).toHaveBeenCalledTimes(1);
  });

  it('dice si el audio del episodio ha fallado', () => {
    const { player, fail } = fakePlayer();
    render(
      <PlayerContext value={player}>
        <Episode track={track} />
      </PlayerContext>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    expect(screen.queryByText('Falló')).toBeNull();
    act(fail);
    expect(screen.getByText('Falló')).toBeDefined();
  });

  it('sin reproductor del shell, la vista pinta el suyo', () => {
    render(<Episode track={track} />);
    expect(screen.getByTestId('own')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
