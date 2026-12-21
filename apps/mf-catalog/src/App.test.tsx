import { createDataClient } from '@indicast/data';
import { topPodcasts } from '@indicast/podcasts';
import { feedResponse, manyPodcasts } from '@indicast/podcasts/testing';
import { DataContext, MfeScope, PredictionContext, type Prediction } from '@indicast/shell-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Catalog from './App';

const NOW = Date.UTC(2026, 11, 21, 9, 30);

/** Predicción falsa: recuerda lo que se le informa y sugiere `visited` (de más a menos). */
function fakePrediction(visited: string[] = []) {
  let history = [...visited];
  let version = 0;
  const listeners = new Set<() => void>();
  const anticipated: [string, readonly string[]][] = [];
  const prediction: Prediction = {
    frequent: (candidates, limit) => history.filter((path) => candidates.includes(path)).slice(0, limit),
    anticipate: (query, candidates) => {
      anticipated.push([query, candidates]);
    },
    intent: vi.fn(),
    forget: () => {
      history = [];
      version++;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };
  return { prediction, anticipated };
}

function renderCatalog(podcasts = manyPodcasts(5), prediction: Prediction | null = null) {
  const requests: string[] = [];
  const data = createDataClient({
    fetch: (url) => {
      requests.push(url);
      return Promise.resolve(new Response(JSON.stringify(feedResponse(podcasts))));
    },
    storage: null,
    now: () => NOW,
    events: new EventTarget(),
    isOnline: () => true,
    isVisible: () => true,
    expose: false,
    observeResources: () => () => undefined,
  });
  render(
    <main>
      <DataContext value={data}>
        <PredictionContext value={prediction}>
          <MfeScope name="mf-catalog">
            <Catalog />
          </MfeScope>
        </PredictionContext>
      </DataContext>
    </main>,
  );
  return { data, requests };
}

const rows = () => {
  const list = screen.queryByRole('list', { name: 'Podcasts' });
  return list ? within(list).queryAllByRole('link') : [];
};
const results = () => within(screen.getByRole('main')).getByRole('status');

const search = (text: string) => {
  const input = screen.getByRole('searchbox', { name: 'Buscar podcast' });
  input.focus();
  fireEvent.change(input, { target: { value: text } });
  return input;
};

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('catálogo', () => {
  it('La vista principal lista los podcasts con portada, título y autor', async () => {
    renderCatalog(manyPodcasts(100));

    await screen.findByText('Song Exploder');
    expect(rows()).toHaveLength(100);
    const first = rows()[0];
    if (!first) throw new Error('sin filas');
    expect(first.getAttribute('href')).toBe('/podcast/1000000');
    expect(within(first).getByText('Música Moderna')).toBeDefined();
    expect(within(first).getByText('Radio Nacional de España')).toBeDefined();
    const cover = first.querySelector('ic-cover img');
    expect(cover?.getAttribute('src')).toMatch(/\/88x88bb\.webp$/);
    expect(cover?.getAttribute('alt')).toBe('');
  });

  it('La vista principal dice cuándo se actualizaron sus datos', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    expect(document.querySelector('ic-relative-time')?.getAttribute('datetime')).toBe(
      new Date(NOW).toISOString(),
    );
  });

  it('las portadas lejos de la pantalla se cargan de forma diferida', async () => {
    renderCatalog(manyPodcasts(20));
    await screen.findByText('Song Exploder');
    const loading = rows().map((row) => row.querySelector('img')?.getAttribute('loading') ?? 'eager');
    expect(loading.slice(0, 8)).toEqual(Array<string>(8).fill('eager'));
    expect(loading.slice(8)).toEqual(Array<string>(12).fill('lazy'));
  });

  it('Filtrar muestra solo las coincidencias y su número', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');

    search('pop');

    expect(rows().map((row) => row.querySelector('.ic-row__title')?.textContent)).toEqual([
      'Switched on Pop',
    ]);
    expect(results().textContent).toBe('1 resultado');

    search('vulture');
    expect(rows()).toHaveLength(1);
  });

  it('El filtro no distingue mayúsculas ni tildes', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');

    search('MUSICA');

    expect(rows().map((row) => row.querySelector('.ic-row__title')?.textContent)).toEqual(['Música Moderna']);
  });

  it('El número de resultados se anuncia sin mover el foco', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    expect(results().textContent).toBe('5 resultados');

    const input = search('zzz');

    expect(results().textContent).toBe('0 resultados');
    expect(screen.getByText('Sin resultados. Revisa el texto o borra el filtro.')).toBeDefined();
    expect(document.activeElement).toBe(input);
  });

  it('el filtro vive en la URL', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');

    search('song');
    await waitFor(() => {
      expect(window.location.search).toBe('?q=song');
    });

    search('');
    await waitFor(() => {
      expect(window.location.search).toBe('');
    });
  });

  it('escribir no reescribe la URL en cada tecla', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    // Chromium deja de aceptar replaceState tras unas 200 llamadas en 10 s: con ráfagas de
    // teclas eso son 15 códigos (D5).
    const replace = vi.spyOn(window.history, 'replaceState');

    for (const text of ['s', 'so', 'son', 'song']) search(text);

    expect(rows()).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(window.location.search).toBe('?q=song');
    });
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('abrir un podcast con el filtro recién escrito lo guarda antes en la URL', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    const replace = vi.spyOn(window.history, 'replaceState');
    const push = vi.spyOn(window.history, 'pushState');

    search('song');
    const [link] = rows();
    if (!link) throw new Error('sin filas');
    fireEvent.click(link);

    expect(replace.mock.calls[0]?.[2]).toBe('http://localhost:3000/?q=song');
    expect(replace.mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0] ?? 0);
  });

  it('Mientras carga el catálogo se ven filas de esqueleto', async () => {
    renderCatalog();

    const skeleton = document.querySelector('.ic-skeleton');
    if (!(skeleton instanceof HTMLElement)) throw new Error('sin esqueleto');
    // Oculto al lector y sin foco: lo que se oye es el estado.
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(skeleton.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton.hasAttribute('inert')).toBe(true);
    // Filas con la forma de las reales.
    expect(skeleton.querySelectorAll(':scope > li > .ic-row').length).toBeGreaterThanOrEqual(8);
    expect(skeleton.querySelector('a[href], button')).toBeNull();
    expect(results().textContent).toBe('Cargando podcasts…');

    await screen.findByText('Song Exploder');
    expect(document.querySelector('.ic-skeleton')).toBeNull();
    expect(rows()).toHaveLength(5);
  });

  it('el estado de carga y el número de resultados se anuncian en la misma región', async () => {
    renderCatalog();
    const status = results();
    expect(status.textContent).toBe('Cargando podcasts…');

    await screen.findByText('Song Exploder');

    expect(results()).toBe(status);
    expect(status.textContent).toBe('5 resultados');
  });

  it('sin resultados se puede borrar el filtro', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    search('zzz');
    expect(screen.queryByRole('list', { name: 'Podcasts' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar filtro' }));

    expect(rows()).toHaveLength(5);
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Buscar podcast' }));
  });

  it('el aviso de datos guardados se anuncia y permite reintentar', async () => {
    const podcasts = manyPodcasts(5);
    localStorage.setItem(
      'indicast:data:v1:itunes:top:v1',
      JSON.stringify({
        t: NOW - 25 * 3_600_000,
        u: topPodcasts.url,
        d: topPodcasts.select(feedResponse(podcasts)),
      }),
    );
    // Sin conexión la primera vez; después, una petición que no termina.
    let calls = 0;
    const data = createDataClient({
      fetch: () =>
        calls++ > 0
          ? new Promise<Response>(() => undefined)
          : Promise.reject(new TypeError('Failed to fetch')),
      storage: localStorage,
      now: () => NOW,
      events: new EventTarget(),
      isOnline: () => true,
      isVisible: () => true,
      retries: 0,
      expose: false,
      observeResources: () => () => undefined,
    });
    const { container } = render(
      <DataContext value={data}>
        <Catalog />
      </DataContext>,
    );
    // La región existe antes de que llegue el aviso: así el lector de pantalla lo anuncia.
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(screen.getByText('Song Exploder')).toBeDefined();

    const button = await within(live as HTMLElement).findByRole('button', { name: 'Reintentar' });
    expect(live?.textContent).toContain('Se muestran los datos guardados');
    button.focus();
    fireEvent.click(button);

    // El botón sigue ahí: el foco no se mueve, y la región dice qué está pasando.
    await waitFor(() => {
      expect(live?.textContent).toContain('Reintentando…');
    });
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('el título de la vista lo pone el shell', async () => {
    renderCatalog();
    await screen.findByText('Song Exploder');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Top 100 de podcasts de música');
  });

  it('sin datos ni conexión se explica y se puede reintentar', async () => {
    const data = createDataClient({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      storage: null,
      events: new EventTarget(),
      isOnline: () => true,
      retries: 0,
      expose: false,
      observeResources: () => () => undefined,
    });
    render(
      <DataContext value={data}>
        <Catalog />
      </DataContext>,
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No se ha podido conectar');
    const button = within(alert).getByRole('button', { name: 'Reintentar' });
    button.focus();
    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });
    expect(data.records().filter((r) => r.source === 'error')).toHaveLength(2);
    // El aviso deja paso a la carga: el foco va al título, no a <body>.
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    // Y el nuevo fallo es un aviso nuevo, que se anuncia otra vez.
    expect(await screen.findByRole('alert')).not.toBe(alert);
  });
});

describe('predicción en el catálogo', () => {
  const frequentList = () => screen.queryByRole('list', { name: 'Consultados a menudo' });

  it('con el buscador vacío sugiere los consultados a menudo, sin desplazar la lista, y al buscar desaparecen', async () => {
    const { prediction } = fakePrediction(['/podcast/1000003', '/podcast/1000001', '/podcast/9999999']);
    renderCatalog(manyPodcasts(5), prediction);

    // Aparece en el mismo render que la lista: nunca la empuja hacia abajo.
    await screen.findByRole('list', { name: 'Podcasts' });
    const suggested = frequentList();
    if (!suggested) throw new Error('sin sugerencias');
    expect(
      within(suggested)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/podcast/1000003', '/podcast/1000001']);
    // Dos secciones con su encabezado: la navegación por encabezados llega a las dos, y el
    // recuento de resultados queda bajo «Todos los podcasts».
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(['Consultados a menudo', 'Todos los podcasts']);
    expect(headings[1]?.compareDocumentPosition(results()) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // El nombre se oye una vez, en la lista, y no también como región.
    expect(screen.queryByRole('region', { name: 'Consultados a menudo' })).toBeNull();

    search('zzz');
    expect(frequentList()).toBeNull();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('borrar el historial quita las sugerencias y lleva el foco al buscador', async () => {
    const { prediction } = fakePrediction(['/podcast/1000001']);
    renderCatalog(manyPodcasts(5), prediction);

    const clear = await screen.findByRole('button', { name: 'Borrar historial' });
    clear.focus();
    fireEvent.click(clear);

    expect(frequentList()).toBeNull();
    // El foco queda en el buscador: lo siguiente que se teclee entra directamente.
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Buscar podcast' }));
    // Y se anuncia en una región que ya existía antes de borrar.
    expect(screen.getByText('Historial borrado').closest('[aria-live="polite"]')).not.toBeNull();
    search('Song');
    expect(screen.queryByText('Historial borrado')).toBeNull();
  });

  it('abrir una sugerencia justo después de vaciar el buscador guarda el filtro vacío', async () => {
    window.history.replaceState(null, '', '/?q=zzz');
    const { prediction } = fakePrediction(['/podcast/1000001']);
    renderCatalog(manyPodcasts(5), prediction);
    await screen.findByText('Sin resultados. Revisa el texto o borra el filtro.');

    search('');
    const suggested = screen.getByRole('list', { name: 'Consultados a menudo' });
    const link = within(suggested).getByRole('link');
    link.addEventListener('click', (event) => {
      event.preventDefault();
    });
    fireEvent.click(link);

    expect(window.location.search).toBe('');
  });

  it('sin historial no hay sección ni encabezados de más', async () => {
    renderCatalog(manyPodcasts(5), fakePrediction().prediction);
    await screen.findByRole('list', { name: 'Podcasts' });
    expect(frequentList()).toBeNull();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('informa al predictor de la búsqueda y de los destinos que se ven', async () => {
    const { prediction, anticipated } = fakePrediction();
    renderCatalog(manyPodcasts(5), prediction);
    await screen.findByRole('list', { name: 'Podcasts' });

    search('8400000000017');
    search('Song');

    const paths = (n: number) => Array.from({ length: n }, (_, i) => `/podcast/${String(1000000 + i)}`);
    expect(anticipated.at(0)).toEqual(['', []]);
    expect(anticipated).toContainEqual(['', paths(5)]);
    expect(anticipated).toContainEqual(['8400000000017', []]);
    expect(anticipated.at(-1)?.[0]).toBe('Song');
    expect(anticipated.at(-1)?.[1]).toEqual(rows().map((a) => a.getAttribute('href')));
  });
});
