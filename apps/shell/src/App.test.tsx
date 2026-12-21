import type { Prediction } from '@indicast/shell-api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, loadApp } from './App';
import { createShellData } from './data';
import { loadNetwork } from './network';
import * as loader from './remotes/loader';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('shell', () => {
  it('da la predicción a toda la app: los enlaces del shell también avisan de la intención', () => {
    window.history.replaceState(null, '', '/no-existe');
    const prediction: Prediction = {
      frequent: () => [],
      anticipate: vi.fn(),
      intent: vi.fn(),
      forget: vi.fn(),
      subscribe: () => () => undefined,
      version: () => 0,
    };
    const data = createShellData({
      fetch: () => Promise.reject(new Error('Sin red')),
      storage: null,
      expose: false,
    });

    render(<App data={data} prediction={prediction} />);
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Ir al inicio' }));

    expect(prediction.intent).toHaveBeenCalledExactlyOnceWith('/', 'press');
  });

  it('la red simulada pasa por el cliente de datos, por los remotes nuevos y por lo que se da a los MFEs', async () => {
    const load = vi.spyOn(loader, 'loadRemote').mockResolvedValue({ default: () => null });
    const sent = vi.fn(() => Promise.resolve(Response.json(['a'])));
    const data = createShellData({
      fetch: sent,
      storage: null,
      expose: false,
      observeResources: () => () => undefined,
    });

    // Sin abrir el control ni un modo guardado, la simulación no se descarga y todo sale como siempre.
    await loadApp('mf_catalog');
    expect(load).toHaveBeenCalledTimes(1);

    const network = await loadNetwork();

    if (!network) throw new Error('La simulación no se ha descargado');
    network.set('offline');
    await expect(loadApp('mf_catalog')).rejects.toBeInstanceOf(TypeError);
    expect(load).toHaveBeenCalledTimes(1);
    // El remote del control no pasa por la simulación: desde él se vuelve a «Normal».
    await loadApp('mf_insights');
    expect(load).toHaveBeenLastCalledWith('mf_insights', './App');
    const query = { key: 'k', url: 'https://itunes.example/k', maxAge: 1000, select: (raw: unknown) => raw };
    await data.ensure(query, 'mf-catalog');
    expect(sent).not.toHaveBeenCalled();
    expect(data.getState(query.key).error?.kind).toBe('offline');

    network.set('normal');
    await loadApp('mf_catalog');
    expect(load).toHaveBeenCalledTimes(3);
    expect(load).toHaveBeenLastCalledWith('mf_catalog', './App');
    expect(sessionStorage.getItem('indicast:red')).toBeNull();
  });
});
