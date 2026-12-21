import { afterEach, describe, expect, it, vi } from 'vitest';

/** El módulo del shell inicial, recién cargado: lee `sessionStorage` al arrancar. */
async function fresh(saved?: string) {
  vi.resetModules();
  sessionStorage.clear();
  if (saved) sessionStorage.setItem('indicast:red', saved);
  return import('./network');
}

afterEach(() => {
  sessionStorage.clear();
});

describe('red simulada en el shell inicial', () => {
  it('sin un modo guardado, las peticiones salen al momento y la simulación no se descarga', async () => {
    const { through, isOnline } = await fresh();
    const send = vi.fn(() => Promise.resolve('hecho'));
    const sent = through(send);
    // Sin esperar a nada: ni siquiera a una microtarea.
    expect(send).toHaveBeenCalledTimes(1);
    await expect(sent).resolves.toBe('hecho');
    expect(isOnline()).toBe(navigator.onLine);
  });

  it('con «Sin conexión» guardado, la simulación se descarga al arrancar y la cabecera lo dice', async () => {
    const { through, isOnline, loadNetwork, networkMode, subscribeNetwork } = await fresh('offline');
    // Antes de que llegue la simulación, el modo guardado ya cuenta.
    expect(networkMode()).toBe('offline');
    expect(isOnline()).toBe(false);
    const changes = vi.fn();
    subscribeNetwork(changes);
    const network = await loadNetwork();
    if (!network) throw new Error('La simulación no se ha descargado');
    expect(network.mode()).toBe('offline');
    expect(isOnline()).toBe(false);
    const send = vi.fn(() => Promise.resolve('hecho'));
    await expect(through(send)).rejects.toBeInstanceOf(TypeError);
    expect(send).not.toHaveBeenCalled();

    network.set('slow');
    expect(networkMode()).toBe('slow');
    // Lo que guarda la simulación es lo que lee el shell al arrancar: la misma clave.
    expect((await fresh(sessionStorage.getItem('indicast:red') ?? undefined)).networkMode()).toBe('slow');
    network.set('normal');
    expect(networkMode()).toBe('normal');
    expect(changes).toHaveBeenCalledTimes(2);
    await expect(through(send)).resolves.toBe('hecho');
  });

  it('Si la simulación de red no se descarga, la app sigue funcionando sin ella', async () => {
    let attempts = 0;
    vi.doMock('./simulation', async () => {
      attempts++;
      if (attempts === 1) throw new Error('No se ha podido descargar el chunk');
      return vi.importActual('./simulation');
    });
    try {
      const { through, loadNetwork } = await fresh('slow');
      // La descarga del arranque falla: nada queda colgado de ella ni sin atender.
      await expect(loadNetwork()).resolves.toBeUndefined();
      const send = vi.fn(() => Promise.resolve('hecho'));
      await expect(through(send)).resolves.toBe('hecho');
      // Siempre la misma promesa: `use()` no entra en bucle pidiéndola otra vez.
      expect(loadNetwork()).toBe(loadNetwork());
      expect(attempts).toBe(1);
    } finally {
      vi.doUnmock('./simulation');
    }
  });
});
