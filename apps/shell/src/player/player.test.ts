import type { Track } from '@indicast/shell-api';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlayer } from './player';

const track = (n: number): Track => ({
  src: `https://audio.example/${String(n)}.mp3`,
  title: `Episodio ${String(n)}`,
  podcast: 'Podcast',
  cover: 'https://img.example/80.jpg',
  artwork: 'https://img.example/512.jpg',
  path: `/podcast/1/episode/${String(n)}`,
});

/** Un `<audio>` de jsdom que reproduce y pausa: jsdom no lo hace. */
function fakeAudio() {
  const element = document.createElement('audio');
  let paused = true;
  Object.defineProperty(element, 'paused', { get: () => paused });
  const play = vi.fn(() => {
    paused = false;
    element.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  const pause = vi.fn(() => {
    paused = true;
    element.dispatchEvent(new Event('pause'));
  });
  const load = vi.fn();
  Object.assign(element, { play, pause, load });
  return { element, play, pause, load };
}

afterEach(() => {
  vi.restoreAllMocks();
});

function setup({ ready = true } = {}) {
  const audio = fakeAudio();
  const onPlay = vi.fn();
  const player = createPlayer({ element: audio.element, onPlay, ready: () => ready });
  const listener = vi.fn();
  player.subscribe(listener);
  return { ...audio, onPlay, player, listener };
}

describe('reproductor del shell', () => {
  it('no descarga audio hasta que se reproduce un episodio', () => {
    const { element, player } = setup();
    expect(element.hasAttribute('src')).toBe(false);
    expect(element.controls).toBe(false);
    expect(player.state(track(1).src)).toBe('idle');
    expect(player.snapshot()).toBeNull();
  });

  it('reproducir un episodio carga su audio; el mismo otra vez lo reanuda sin cargarlo de nuevo', () => {
    const { element, play, player, onPlay, listener } = setup();
    player.play(track(1));
    expect(element.getAttribute('src')).toBe(track(1).src);
    expect(play).toHaveBeenCalledTimes(1);
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalled();
    // Hasta que empieza a sonar, carga.
    expect(player.state(track(1).src)).toBe('loading');
    element.dispatchEvent(new Event('playing'));
    expect(player.state(track(1).src)).toBe('playing');
    expect(player.snapshot()).toEqual({ track: track(1), element });

    player.pause();
    expect(player.state(track(1).src)).toBe('paused');
    element.src = track(1).src;
    const setSrc = vi.spyOn(element, 'src', 'set');
    player.play({ ...track(1) });
    expect(setSrc).not.toHaveBeenCalled();
    // Ya había empezado: reanudar no vuelve a «cargando».
    expect(player.state(track(1).src)).toBe('playing');
  });

  it('reproducir otro episodio cambia el audio: suena uno cada vez', () => {
    const { element, player } = setup();
    player.play(track(1));
    element.dispatchEvent(new Event('playing'));
    player.play(track(2));
    expect(element.getAttribute('src')).toBe(track(2).src);
    expect(player.state(track(1).src)).toBe('idle');
    expect(player.state(track(2).src)).toBe('loading');
    expect(player.snapshot()?.track).toEqual(track(2));
  });

  it('un audio que no carga se marca como fallido hasta que se vuelve a intentar', () => {
    const { element, player, listener } = setup();
    player.play(track(1));
    listener.mockClear();
    element.dispatchEvent(new Event('error'));
    expect(player.failed(track(1).src)).toBe(true);
    expect(player.failed(track(2).src)).toBe(false);
    expect(listener).toHaveBeenCalled();
    // El botón vuelve a «Reproducir», para intentarlo otra vez.
    expect(player.state(track(1).src)).toBe('paused');

    // Volver a pulsar reproducir lo intenta de nuevo, aunque sea el mismo episodio.
    const load = vi.spyOn(element, 'src', 'set');
    player.play(track(1));
    expect(load).toHaveBeenCalledWith(track(1).src);
    expect(player.failed(track(1).src)).toBe(false);
  });

  it('con la barra, salir de la página del episodio no para el audio', () => {
    const { pause, player } = setup();
    const leave = player.visit(track(1).src);
    player.play(track(1));
    leave();
    expect(pause).not.toHaveBeenCalled();
  });

  it('sin la barra, salir de la página del episodio que suena lo para', () => {
    const { pause, player } = setup({ ready: false });
    const other = player.visit(track(2).src);
    other();
    const leave = player.visit(track(1).src);
    player.play(track(1));
    expect(pause).not.toHaveBeenCalled();
    leave();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('cerrar para el audio, deja de descargarlo y quita la barra', () => {
    const { element, pause, load, player, listener } = setup();
    player.play(track(1));
    listener.mockClear();
    player.close();
    expect(pause).toHaveBeenCalled();
    expect(element.hasAttribute('src')).toBe(false);
    expect(load).toHaveBeenCalled();
    expect(player.snapshot()).toBeNull();
    expect(player.state(track(1).src)).toBe('idle');
    expect(listener).toHaveBeenCalled();
  });
});
