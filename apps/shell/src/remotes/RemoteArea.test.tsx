import { navigate } from '@indicast/shell-api';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareRemote, RemoteArea, reportRemoteErrors } from './RemoteArea';
import { RoutedArea } from '../routes';

function Broken(): never {
  throw new Error('Fallo al renderizar');
}

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      type="button"
      onClick={() => {
        setCount((c) => c + 1);
      }}
    >
      Contador {count}
    </button>
  );
}

describe('área de remote', () => {
  beforeEach(() => {
    // React informa por consola de los errores que captura un error boundary.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('Un error al renderizar un remote no tumba el shell', async () => {
    render(
      <>
        <header>
          <h1>IndiCast</h1>
          <Counter />
        </header>
        <RemoteArea name="mf-roto" label="Hola" load={() => Promise.resolve({ default: Broken })} />
      </>,
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Hola');
    within(alert).getByRole('button', { name: 'Reintentar' });

    screen.getByRole('heading', { name: 'IndiCast' });
    fireEvent.click(screen.getByRole('button', { name: 'Contador 0' }));
    screen.getByRole('button', { name: 'Contador 1' });
  });

  it('el error de un remote se informa con su nombre y el componente que falló', async () => {
    const report = vi.fn();
    reportRemoteErrors(report);
    render(<RemoteArea name="mf-roto" label="Hola" load={() => Promise.resolve({ default: Broken })} />);
    await screen.findByRole('alert');

    expect(report).toHaveBeenCalledOnce();
    const [error, mfe, componentStack] = report.mock.calls[0] as [Error, string, string];
    expect(error.message).toBe('Fallo al renderizar');
    expect(mfe).toBe('mf-roto');
    expect(componentStack).toContain('Broken');
    reportRemoteErrors(undefined);
  });

  it('un remote que no se descarga también se informa con su nombre', async () => {
    const report = vi.fn();
    reportRemoteErrors(report);
    render(<RemoteArea name="mf-caido" label="Hola" load={() => Promise.reject(new Error('500'))} />);
    await screen.findByRole('alert');

    expect(report).toHaveBeenCalledWith(
      expect.objectContaining({ message: '500' }),
      'mf-caido',
      expect.any(String),
    );
    reportRemoteErrors(undefined);
  });

  it('el botón «Reintentar» vuelve a cargar el área', async () => {
    const load = vi
      .fn<() => Promise<{ default: () => React.JSX.Element }>>()
      .mockRejectedValueOnce(new Error('No responde'))
      .mockResolvedValueOnce({ default: () => <p>Remoto cargado</p> });

    render(<RemoteArea name="mf-reintento" label="Hola" load={load} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    // El foco no se pierde en <body>: pasa al área que se está recargando.
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Hola' }));

    await screen.findByText('Remoto cargado');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('anuncia la carga mientras llega el remote', async () => {
    let resolve: (mod: { default: () => React.JSX.Element }) => void = () => undefined;
    const pending = new Promise<{ default: () => React.JSX.Element }>((r) => {
      resolve = r;
    });

    render(<RemoteArea name="mf-lento" label="Hola" load={() => pending} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Cargando');

    resolve({ default: () => <p>Remoto cargado</p> });
    await screen.findByText('Remoto cargado');
  });

  it('Un remote ya preparado se muestra sin aviso de carga', async () => {
    const load = vi.fn(() => Promise.resolve({ default: () => <h2>Detalle preparado</h2> }));
    await prepareRemote('mf-preparado', load);

    render(<RemoteArea name="mf-preparado" label="Detalle" load={load} />);

    // En el mismo render: ni aviso de carga ni espera.
    screen.getByRole('heading', { name: 'Detalle preparado' });
    expect(screen.queryByRole('status')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('una preparación que falla no deja nada preparado y el área carga como siempre', async () => {
    const load = vi
      .fn<() => Promise<{ default: () => React.JSX.Element }>>()
      .mockRejectedValueOnce(new Error('No responde'))
      .mockResolvedValue({ default: () => <h2>Detalle</h2> });
    await expect(prepareRemote('mf-sin-preparar', load)).rejects.toThrow('No responde');

    render(<RemoteArea name="mf-sin-preparar" label="Detalle" load={load} />);

    screen.getByRole('status');
    await screen.findByRole('heading', { name: 'Detalle' });
  });

  it('volver a montar un remote ya cargado no muestra el aviso de carga', async () => {
    const load = vi.fn(() => Promise.resolve({ default: Counter }));
    const first = render(<RemoteArea name="mf-vuelta" label="Vuelta" load={load} />);
    await screen.findByRole('button', { name: 'Contador 0' });
    first.unmount();

    // Al volver atrás, la vista se pinta en el mismo render: sin aviso de carga que mueva
    // la página ni el foco.
    render(<RemoteArea name="mf-vuelta" label="Vuelta" load={load} />);

    expect(screen.getByRole('button', { name: 'Contador 0' })).toBeDefined();
    expect(screen.queryByText('Cargando Vuelta…')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('mientras llega el remote del catálogo, el área pinta su armazón de carga', () => {
    render(<RoutedArea load={() => new Promise(() => undefined)} />);

    // El título y el estado del catálogo, no los del área: así nada salta al llegar el remote.
    expect(screen.getByRole('heading', { level: 1, name: 'Top 100 de podcasts de música' })).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('Cargando podcasts…');
    const skeleton = document.querySelector('.ic-skeleton');
    expect(skeleton?.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton?.hasAttribute('inert')).toBe(true);
    expect(skeleton?.querySelectorAll('.ic-row')).toHaveLength(12);
    // El hueco del buscador tiene su forma, pero no hay nada que enfocar ni que teclear.
    expect(document.querySelector('[inert][aria-hidden="true"] ic-search .ic-field')).not.toBeNull();
    expect(document.querySelectorAll('input, a, button')).toHaveLength(0);

    // Una ruta sin armazón propio, el aviso de siempre.
    cleanup();
    window.history.replaceState(null, '', '/rendimiento');
    render(<RoutedArea load={() => new Promise(() => undefined)} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Rendimiento' })).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('Cargando Rendimiento…');
    expect(document.querySelector('.ic-skeleton')).toBeNull();
  });

  it('mientras llega el remote, el área tiene título y el documento la nombra', () => {
    render(
      <RemoteArea name="mf-titulo" label="Detalle del podcast" load={() => new Promise(() => undefined)} />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Detalle del podcast' })).toBeDefined();
    expect(document.title).toBe('Detalle del podcast · IndiCast');
  });

  it('si el remote no se descarga al navegar, el área tiene título y el foco no cae en <body>', async () => {
    act(() => {
      navigate('/podcast/1');
    });
    render(
      <RemoteArea
        name="mf-caido"
        label="Detalle del podcast"
        load={() => Promise.reject(new Error('No responde'))}
      />,
    );

    await screen.findByRole('alert');
    const title = screen.getByRole('heading', { level: 1, name: 'Detalle del podcast' });
    expect(document.activeElement).toBe(title);
  });
});
