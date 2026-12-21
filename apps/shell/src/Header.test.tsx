import type { Query } from '@indicast/data';
import { DataContext, navigate, useQuery } from '@indicast/shell-api';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShellData } from './data';
import { Header } from './Header';

const top: Query<string[]> = {
  key: 'top-podcasts',
  url: 'https://itunes.example/top.json',
  maxAge: 24 * 60 * 60 * 1000,
  select: (raw) => raw as string[],
};

function Top() {
  const { data } = useQuery(top);
  return <p>{data ? data.join(', ') : 'Esperando'}</p>;
}

afterEach(cleanup);

describe('cabecera del shell', () => {
  it('La cabecera indica que hay datos cargando', async () => {
    let respond: (response: Response) => void = () => undefined;
    let requests = 0;
    const data = createShellData({
      fetch: () => {
        requests++;
        return new Promise((resolve) => {
          respond = resolve;
        });
      },
      storage: null,
      events: new EventTarget(),
      isOnline: () => true,
      expose: false,
      observeResources: () => () => undefined,
    });

    render(
      <DataContext value={data}>
        <Header />
        <Top />
      </DataContext>,
    );

    // Petición de red en curso: barra visible.
    expect(screen.getByRole('progressbar', { name: 'Cargando' })).toBeDefined();

    await act(async () => {
      respond(new Response(JSON.stringify(['Song Exploder'])));
      await Promise.resolve();
    });
    await screen.findByText('Song Exploder');
    expect(screen.queryByRole('progressbar')).toBeNull();

    // Desde la caché no hay red ni barra.
    await act(() => data.ensure(top, 'mf-podcast'));
    expect(requests).toBe(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('el indicador de conexión de la cabecera dice el modo de la red simulada', async () => {
    sessionStorage.setItem('indicast:red', 'offline');
    vi.resetModules();
    const fresh = await import('./Header');
    const { loadNetwork } = await import('./network');
    const { container } = render(<fresh.Header />);
    const status = () => container.querySelector('ic-network-status');
    expect(status()?.getAttribute('simulated')).toBe('offline');

    const network = await loadNetwork();

    if (!network) throw new Error('La simulación no se ha descargado');
    act(() => {
      network.set('slow');
    });
    expect(status()?.getAttribute('simulated')).toBe('slow');
    act(() => {
      network.set('normal');
    });
    expect(status()?.hasAttribute('simulated')).toBe(false);
    sessionStorage.clear();
  });

  it('La navegación enlaza Catálogo y Rendimiento y marca la página actual', () => {
    vi.stubGlobal('scrollTo', vi.fn());
    window.history.replaceState(null, '', '/');
    const data = createShellData({
      storage: null,
      events: new EventTarget(),
      expose: false,
      observeResources: () => () => undefined,
    });
    render(
      <DataContext value={data}>
        <Header />
      </DataContext>,
    );
    const nav = screen.getByRole('navigation', { name: 'Secciones' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Catálogo', '/'],
      ['Rendimiento', '/rendimiento'],
    ]);
    const current = () =>
      links.filter((link) => link.getAttribute('aria-current') === 'page').map((l) => l.textContent);

    expect(current()).toEqual(['Catálogo']);
    act(() => {
      navigate('/rendimiento');
    });
    expect(current()).toEqual(['Rendimiento']);
    // En el detalle de un podcast ninguna es la página abierta, pero Catálogo es la sección actual.
    act(() => {
      navigate('/podcast/1');
    });
    expect(current()).toEqual([]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual(['true', null]);

    data.dispose();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });
});
