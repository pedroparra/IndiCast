import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusViewTitle, Link, navigate, RouteContext, useRoute, ViewTitle } from './index';

function Where() {
  const { path, query } = useRoute();
  return (
    <p data-testid="where">
      {path}
      {query.get('q') ? ` q=${query.get('q') ?? ''}` : ''}
    </p>
  );
}

const scrollTo = vi.fn();

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  document.title = 'IndiCast';
  // jsdom no hace scroll: se registra a dónde se pide ir.
  scrollTo.mockReset();
  vi.stubGlobal('scrollTo', scrollTo);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'scrollY');
});

const scrolledTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
};

/** Atrás del navegador: jsdom recorre el historial en una tarea aparte. */
async function goBack() {
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

describe('navegación', () => {
  it('Un enlace interno cambia de vista sin recargar la página', () => {
    render(
      <>
        <Link to="/podcast/42">Song Exploder</Link>
        <Where />
      </>,
    );
    const before = window.history.length;

    // fireEvent devuelve false si el navegador no va a seguir el enlace por su cuenta.
    const followedByBrowser = fireEvent.click(screen.getByRole('link', { name: 'Song Exploder' }));

    expect(followedByBrowser).toBe(false);
    expect(screen.getByTestId('where').textContent).toBe('/podcast/42');
    expect(window.location.pathname).toBe('/podcast/42');
    expect(window.history.length).toBe(before + 1);
  });

  it('Un enlace pulsado con una tecla modificadora no se intercepta', () => {
    render(
      <>
        <Link to="/podcast/42">Song Exploder</Link>
        <Link to="/podcast/43" target="_blank">
          En otra pestaña
        </Link>
        <Where />
      </>,
    );
    const link = screen.getByRole('link', { name: 'Song Exploder' });

    for (const init of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      expect(fireEvent.click(link, init), JSON.stringify(init)).toBe(true);
    }
    expect(fireEvent.click(screen.getByRole('link', { name: 'En otra pestaña' }))).toBe(true);
    expect(screen.getByTestId('where').textContent).toBe('/');
  });

  it('un enlace a otro origen lo sigue el navegador', () => {
    render(<Link to="https://podcasts.apple.com/">Apple</Link>);
    expect(fireEvent.click(screen.getByRole('link', { name: 'Apple' }))).toBe(true);
  });

  it('navigate con replace cambia la URL sin añadir una entrada al historial', () => {
    render(<Where />);
    const before = window.history.length;

    act(() => {
      navigate('/?q=musica', { replace: true });
    });

    expect(screen.getByTestId('where').textContent).toBe('/ q=musica');
    expect(window.history.length).toBe(before);
  });

  it('atrás y adelante del navegador actualizan la ruta', () => {
    render(<Where />);
    act(() => {
      navigate('/podcast/42');
    });
    act(() => {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('where').textContent).toBe('/');
  });

  it('los parámetros de la ruta los pone el shell', () => {
    function Params() {
      const { params } = useRoute();
      return <p>{params.podcastId}</p>;
    }
    render(
      <RouteContext value={{ podcastId: '42' }}>
        <Params />
      </RouteContext>,
    );
    expect(screen.getByText('42')).toBeDefined();
  });
});

describe('foco y título', () => {
  function Views() {
    const { path } = useRoute();
    return (
      <>
        <Link to="/podcast/42">Abrir</Link>
        {path === '/' ? <ViewTitle>Podcasts</ViewTitle> : <ViewTitle>Song Exploder</ViewTitle>}
      </>
    );
  }

  it('Al navegar, el foco pasa al título de la nueva vista', () => {
    render(<Views />);
    const link = screen.getByRole('link', { name: 'Abrir' });
    link.focus();

    // Enter sobre un enlace dispara un clic.
    fireEvent.click(link);

    const title = screen.getByRole('heading', { level: 1 });
    expect(title.textContent).toBe('Song Exploder');
    expect(document.activeElement).toBe(title);
  });

  it('El título del documento nombra la vista', () => {
    render(<ViewTitle>Song Exploder</ViewTitle>);
    expect(document.title).toBe('Song Exploder · IndiCast');
  });

  it('la carga inicial no mueve el foco', () => {
    render(<ViewTitle>Podcasts</ViewTitle>);
    expect(document.activeElement).toBe(document.body);
  });

  it('el foco se mueve una sola vez por navegación', () => {
    const { rerender } = render(<ViewTitle>Cargando…</ViewTitle>);
    act(() => {
      navigate('/podcast/42');
    });
    rerender(<ViewTitle key="b">Song Exploder</ViewTitle>);
    const title = screen.getByRole('heading', { level: 1 });
    expect(document.activeElement).toBe(title);

    title.blur();
    rerender(<ViewTitle key="b">Song Exploder (actualizado)</ViewTitle>);
    expect(document.activeElement).toBe(document.body);
  });

  function List({ hide = false }: { hide?: boolean }) {
    const { path } = useRoute();
    if (path !== '/') return <ViewTitle>Detalle</ViewTitle>;
    return (
      <main>
        <ViewTitle>Podcasts</ViewTitle>
        <Link to="/podcast/1">Uno</Link>
        {!hide && <Link to="/podcast/2">Dos</Link>}
      </main>
    );
  }

  it('Volver atrás devuelve el foco al enlace que se abrió', async () => {
    const { rerender } = render(<List />);
    scrolledTo(1234);
    const link = screen.getByRole('link', { name: 'Dos' });
    link.focus();
    fireEvent.click(link);

    // Al abrir, la vista nueva empieza arriba con el foco en su título.
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Detalle' }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    await goBack();
    rerender(<List />);

    expect(window.location.pathname).toBe('/');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Dos' }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1234);
  });

  it('al volver, si el enlace sale dos veces, el foco va a la copia por la que se salió y en la misma posición', async () => {
    // Posición en pantalla de cada enlace, como la daría el navegador.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: Number(this.dataset.top ?? 0) } as DOMRect;
    });
    function Catalog({ suggested }: { suggested: boolean }) {
      const { path } = useRoute();
      if (path !== '/') return <ViewTitle>Detalle</ViewTitle>;
      return (
        <main>
          <ViewTitle>Podcasts</ViewTitle>
          {/* Al volver aparece arriba una copia del mismo enlace y la lista baja 108 px. */}
          {suggested && (
            <Link to="/podcast/2" data-top="-2137">
              Dos (sugerido)
            </Link>
          )}
          <Link to="/podcast/2" data-top={suggested ? '528' : '420'}>
            Dos
          </Link>
        </main>
      );
    }
    const { rerender } = render(<Catalog suggested={false} />);
    scrolledTo(1234);
    fireEvent.click(screen.getByRole('link', { name: 'Dos' }));
    rerender(<Catalog suggested />);

    await goBack();

    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Dos' }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1234 + 108);
  });

  it('al volver, si el enlace ya no está, el foco va al título', async () => {
    const { rerender } = render(<List />);
    fireEvent.click(screen.getByRole('link', { name: 'Dos' }));
    rerender(<List hide />);

    await goBack();

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Podcasts' }));
  });

  it('el foco pasa del título de carga al de la vista cuando llegan los datos', () => {
    function Podcast({ loaded }: { loaded: boolean }) {
      return loaded ? (
        <section>
          <ViewTitle>Song Exploder</ViewTitle>
        </section>
      ) : (
        <ViewTitle>Cargando el podcast</ViewTitle>
      );
    }
    act(() => {
      navigate('/podcast/42');
    });
    const { rerender } = render(<Podcast loaded={false} />);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Cargando el podcast' }));

    rerender(<Podcast loaded />);

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Song Exploder' }));
  });

  it('focusViewTitle lleva el foco al título de la vista', () => {
    render(
      <>
        <ViewTitle>Podcasts</ViewTitle>
        <button type="button">Reintentar</button>
      </>,
    );
    screen.getByRole('button').focus();

    focusViewTitle();

    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });
});

describe('enlaces para volver', () => {
  /** Una lista en «/» y un detalle con su enlace para volver a la lista. */
  function Views() {
    const { path } = useRoute();
    if (path === '/') {
      return (
        <main>
          <ViewTitle>Podcasts</ViewTitle>
          <Link to="/podcast/1">Uno</Link>
          <Link to="/podcast/2">Dos</Link>
          <Where />
        </main>
      );
    }
    return (
      <main>
        <Link to="/" back>
          Volver
        </Link>
        <ViewTitle>Detalle</ViewTitle>
        <Where />
      </main>
    );
  }

  it('Un enlace para volver regresa por el historial si la vista anterior es su destino', async () => {
    window.history.replaceState(null, '', '/?q=rock');
    const { rerender } = render(<Views />);
    const open = screen.getByRole('link', { name: 'Dos' });
    open.focus();
    fireEvent.click(open);
    const before = window.history.length;

    const followedByBrowser = fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    // history.back() recorre el historial en una tarea aparte, como el Atrás del navegador.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    rerender(<Views />);

    expect(followedByBrowser).toBe(false);
    expect(window.location.pathname + window.location.search).toBe('/?q=rock');
    expect(window.history.length).toBe(before);
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Dos' }));
  });

  it('Un enlace para volver sin historial previo lleva a su destino sin salir de la app', async () => {
    window.history.replaceState(null, '', '/podcast/2');
    const back = vi.spyOn(window.history, 'back');
    // Una entrada nueva: la de entrada queda detrás. (`history.length` no sirve: tras volver,
    // `pushState` descarta las entradas de delante.)
    const push = vi.spyOn(window.history, 'pushState');
    render(<Views />);
    const link = screen.getByRole('link', { name: 'Volver' });

    expect(link.getAttribute('href')).toBe('/');
    const followedByBrowser = fireEvent.click(link);

    expect(followedByBrowser).toBe(false);
    expect(back).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledOnce();
    expect(screen.getByTestId('where').textContent).toBe('/');

    back.mockRestore();
    await goBack();
    expect(window.location.pathname).toBe('/podcast/2');
  });

  it('un enlace para volver navega a su destino si se llegó desde otra vista', () => {
    window.history.replaceState(null, '', '/rendimiento');
    render(
      <>
        <Link to="/podcast/2">Abrir</Link>
        <Views />
      </>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Abrir' }));
    const back = vi.spyOn(window.history, 'back');
    const push = vi.spyOn(window.history, 'pushState');

    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));

    expect(back).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/');
  });

  it('la procedencia sobrevive a los cambios de la URL con replace', async () => {
    window.history.replaceState(null, '', '/?q=rock');
    const { rerender } = render(<Views />);
    fireEvent.click(screen.getByRole('link', { name: 'Dos' }));
    act(() => {
      navigate('/podcast/2?sort=duration', { replace: true });
    });
    const before = window.history.length;

    fireEvent.click(screen.getByRole('link', { name: 'Volver' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    rerender(<Views />);

    expect(window.location.pathname + window.location.search).toBe('/?q=rock');
    expect(window.history.length).toBe(before);
  });
});
