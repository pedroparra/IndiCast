import type { Track } from '@indicast/shell-api';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type * as BarModule from './bar';
import { createShellPlayer } from './index';

const track: Track = {
  src: 'https://audio.example/1.mp3',
  title: 'Episodio 1',
  podcast: 'Podcast',
  cover: 'https://img.example/80.jpg',
  artwork: 'https://img.example/512.jpg',
  path: '/podcast/1/episode/1',
};

let pause: MockInstance<HTMLMediaElement['pause']>;
beforeEach(() => {
  // jsdom no reproduce audio: basta con saber qué se le pide.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('reproductor del shell con su barra diferida', () => {
  it('su audio está en el documento, sin controles, y no descarga nada hasta reproducir', () => {
    createShellPlayer({ load: vi.fn(), onError: vi.fn() });
    const audio = document.querySelector('audio');
    expect(audio?.controls).toBe(false);
    expect(audio?.hasAttribute('src')).toBe(false);
  });

  it('al sonar descarga la barra una vez y conecta los controles del sistema', async () => {
    const connect = vi.fn();
    const load = vi.fn(() => Promise.resolve({ connect } as unknown as typeof BarModule));
    const { player, loadBar } = createShellPlayer({ load, onError: vi.fn() });
    expect(load).not.toHaveBeenCalled();

    player.play(track);
    player.play(track);
    await loadBar();
    expect(load).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledWith(player);

    player.visit(track.src)();
    expect(pause).not.toHaveBeenCalled();
  });

  it('si la barra no se descarga, se avisa y el audio se para al salir de su página', async () => {
    const error = new Error('Sin red');
    const onError = vi.fn();
    const { player, loadBar } = createShellPlayer({ load: () => Promise.reject(error), onError });

    const leave = player.visit(track.src);
    player.play(track);
    await expect(loadBar()).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledWith(error);

    leave();
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
