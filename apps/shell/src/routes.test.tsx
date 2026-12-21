import { createDataClient } from '@indicast/data';
import { DataContext, useQuery, useRoute } from '@indicast/shell-api';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matchRoute, preparedRoute, RoutedArea } from './routes';

afterEach(cleanup);
beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('tabla de rutas', () => {
  it('casa cada ruta con su remote y sus parámetros', () => {
    expect(matchRoute('/')).toMatchObject({ route: { remote: 'mf_catalog' }, params: {} });
    expect(matchRoute('/podcast/42')).toMatchObject({
      route: { remote: 'mf_podcast', label: 'Detalle del podcast' },
      params: { podcastId: '42' },
    });
    // El área se llama por lo que muestra: el lector la anuncia al entrar.
    expect(matchRoute('/podcast/42/episode/7/')).toMatchObject({
      route: { remote: 'mf_podcast', label: 'Detalle del episodio' },
      params: { podcastId: '42', episodeId: '7' },
    });
    expect(matchRoute('/podcast/a%20b')?.params).toEqual({ podcastId: 'a b' });
  });

  it('solo se prepara el detalle del podcast: es el destino de la búsqueda', () => {
    expect(preparedRoute('/podcast/42')).toEqual({
      remote: 'mf_podcast',
      name: 'mf-podcast',
      params: { podcastId: '42' },
    });
    for (const path of ['/', '/podcast/42/episode/7', '/no-existe'])
      expect(preparedRoute(path), path).toBeUndefined();
  });

  it('el nombre de cada MFE es el de su contenedor con guiones: la monitorización lo deduce así', () => {
    // add-error-monitoring, D4: de la URL de un archivo a su remote, y del remote a su MFE.
    for (const path of ['/', '/podcast/1', '/podcast/1/episode/2', '/rendimiento']) {
      const route = matchRoute(path)?.route;
      expect(route?.name).toBe(route?.remote.replaceAll('_', '-'));
    }
  });

  it('no casa lo que no es una ruta de la app', () => {
    for (const path of ['/podcasts', '/podcast', '/podcast/42/episode', '/podcast/42/otra/7', '/x/y']) {
      expect(matchRoute(path), path).toBeUndefined();
    }
  });

  it('una ruta desconocida enlaza al inicio y no carga ningún remote', () => {
    window.history.replaceState(null, '', '/no-existe');
    const load = vi.fn();

    render(<RoutedArea load={load} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ir al inicio' }).getAttribute('href')).toBe('/');
    expect(load).not.toHaveBeenCalled();
  });

  it('el remote recibe los parámetros de la ruta y sus peticiones llevan su nombre', async () => {
    window.history.replaceState(null, '', '/podcast/42/episode/7');
    function Remote() {
      const { params } = useRoute();
      return (
        <p>
          {params.podcastId}/{params.episodeId}
        </p>
      );
    }
    const load = vi.fn(() => Promise.resolve({ default: Remote }));

    render(<RoutedArea load={load} />);

    expect(await screen.findByText('42/7')).toBeDefined();
    expect(load).toHaveBeenCalledWith('mf_podcast');
  });

  it('La ruta de rendimiento la sirve el remote mf-insights', async () => {
    expect(matchRoute('/rendimiento')?.route).toMatchObject({ remote: 'mf_insights', name: 'mf-insights' });
    expect(preparedRoute('/rendimiento')).toBeUndefined();
    expect(matchRoute('/decisiones')).toBeUndefined();

    // Lo que pida el remote queda atribuido a mf-insights en el registro de peticiones.
    window.history.replaceState(null, '', '/rendimiento');
    const data = createDataClient({
      fetch: () => Promise.resolve(new Response('{}')),
      storage: null,
      events: new EventTarget(),
      isOnline: () => true,
      isVisible: () => true,
      expose: false,
      observeResources: () => () => undefined,
    });
    function Remote() {
      useQuery({ key: 'prueba', url: 'https://example.test/x.json', maxAge: 1000, select: (raw) => raw });
      return <p>Rendimiento</p>;
    }
    const load = vi.fn(() => Promise.resolve({ default: Remote }));

    render(
      <DataContext value={data}>
        <RoutedArea load={load} />
      </DataContext>,
    );

    expect(await screen.findByText('Rendimiento')).toBeDefined();
    expect(load).toHaveBeenCalledWith('mf_insights');
    await vi.waitFor(() => {
      expect(data.records().map((record) => record.mfe)).toEqual(['mf-insights']);
    });
    data.dispose();
  });
});
