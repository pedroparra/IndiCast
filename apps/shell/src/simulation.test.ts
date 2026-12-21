import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNetwork, SLOW_DELAY } from './simulation';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    clear: () => {
      values.clear();
    },
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

/** Lo que el cliente de datos le pasa a `gate`: cómo hacer la petición. */
const send = (request: () => Promise<Response>) => () => request();

describe('red simulada', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('en «Normal» la petición sale al momento y sigue el estado real de la red', async () => {
    const request = vi.fn(() => Promise.resolve(new Response('ok')));
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true });
    expect(network.mode()).toBe('normal');

    const response = network.gate(send(request));
    expect(request).toHaveBeenCalledTimes(1);
    expect(await (await response).text()).toBe('ok');
    expect(network.isOnline()).toBe(true);
    expect(createNetwork({ storage: memoryStorage(), isOnline: () => false }).isOnline()).toBe(false);
  });

  it('en «Lenta» cada petición espera 3 s antes de salir', async () => {
    const request = vi.fn(() => Promise.resolve(new Response('ok')));
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true });
    network.set('slow');

    const response = network.gate(send(request));
    await vi.advanceTimersByTimeAsync(SLOW_DELAY - 1);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect((await response).ok).toBe(true);
    expect(network.isOnline()).toBe(true);
  });

  it('en «Lenta» la espera respeta la cancelación de la petición', async () => {
    const request = vi.fn(() => Promise.resolve(new Response('ok')));
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true });
    network.set('slow');
    const controller = new AbortController();

    const response = network.gate(send(request), controller.signal);
    const failed = expect(response).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await failed;
    await vi.advanceTimersByTimeAsync(SLOW_DELAY);
    expect(request).not.toHaveBeenCalled();
  });

  it('en «Sin conexión» las peticiones fallan como sin red y la capa de datos lo sabe', async () => {
    const request = vi.fn(() => Promise.resolve(new Response('ok')));
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true });
    network.set('offline');

    await expect(network.gate(send(request))).rejects.toBeInstanceOf(TypeError);
    expect(request).not.toHaveBeenCalled();
    expect(network.isOnline()).toBe(false);
  });

  it('la carga de un remote espera en «Lenta» y falla en «Sin conexión»', async () => {
    const load = vi.fn(() => Promise.resolve('remote'));
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true });

    await expect(network.gate(load)).resolves.toBe('remote');
    expect(load).toHaveBeenCalledTimes(1);

    network.set('slow');
    const slow = network.gate(load);
    await vi.advanceTimersByTimeAsync(SLOW_DELAY - 1);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(slow).resolves.toBe('remote');
    expect(load).toHaveBeenCalledTimes(2);

    network.set('offline');
    await expect(network.gate(load)).rejects.toBeInstanceOf(Error);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('el modo dura lo que la pestaña: se guarda en sessionStorage y se lee al arrancar', () => {
    const storage = memoryStorage();
    const network = createNetwork({ storage, isOnline: () => true });
    network.set('offline');
    expect(storage.getItem('indicast:red')).toBe('offline');
    expect(createNetwork({ storage, isOnline: () => true }).mode()).toBe('offline');

    network.set('normal');
    expect(storage.getItem('indicast:red')).toBeNull();
    // Un valor que no es un modo se ignora.
    expect(createNetwork({ storage: memoryStorage({ 'indicast:red': 'rápida' }) }).mode()).toBe('normal');
    // Sin sessionStorage, el modo vive en memoria.
    const memory = createNetwork({ storage: null, isOnline: () => true });
    memory.set('slow');
    expect(memory.mode()).toBe('slow');
  });

  it('avisa a quien se suscribe y, al salir de «Sin conexión», emite online', () => {
    const events = new EventTarget();
    const online = vi.fn();
    events.addEventListener('online', online);
    const network = createNetwork({ storage: memoryStorage(), isOnline: () => true, events });
    const listener = vi.fn();
    const unsubscribe = network.subscribe(listener);

    network.set('slow');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(online).not.toHaveBeenCalled();

    network.set('offline');
    network.set('normal');
    expect(listener).toHaveBeenCalledTimes(3);
    expect(online).toHaveBeenCalledTimes(1);

    // El mismo modo no avisa; tras darse de baja, tampoco.
    network.set('normal');
    unsubscribe();
    network.set('slow');
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
