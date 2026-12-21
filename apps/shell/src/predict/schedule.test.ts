import { afterEach, describe, expect, it, vi } from 'vitest';
import { background } from './schedule';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('trabajo de fondo', () => {
  it('usa scheduler.postTask con prioridad background y la señal de cancelación', () => {
    const postTask = vi.fn(() => Promise.resolve());
    vi.stubGlobal('scheduler', { postTask });
    const task = vi.fn();
    const { signal } = new AbortController();

    background(task, signal);

    expect(postTask).toHaveBeenCalledExactlyOnceWith(task, { priority: 'background', signal });
  });

  it('una tarea cancelada no deja un rechazo sin atender', async () => {
    const controller = new AbortController();
    const rejected = Promise.reject(new DOMException('Cancelada', 'AbortError'));
    vi.stubGlobal('scheduler', { postTask: () => rejected });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);

    background(vi.fn(), controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 0));

    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('sin scheduler, sale del turno con setTimeout y respeta la cancelación', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    const cancelled = vi.fn();
    const controller = new AbortController();

    background(task);
    background(cancelled, controller.signal);
    controller.abort();
    expect(task).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);

    expect(task).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
  });
});
