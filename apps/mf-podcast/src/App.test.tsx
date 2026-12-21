import { createDataClient } from '@indicast/data';
import { podcastDetail, topPodcasts } from '@indicast/podcasts';
import {
  fakeAudio,
  feedResponse,
  lookupResponse,
  manyEpisodes,
  manyPodcasts,
  type FakePodcast,
} from '@indicast/podcasts/testing';
import {
  DataContext,
  MfeScope,
  PlayerContext,
  RouteContext,
  ShellContext,
  type Player,
  type Track,
} from '@indicast/shell-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PodcastApp, { queries } from './App';

const top = manyPodcasts(5);
const songExploder = pick('Song Exploder');

function pick(name: string): FakePodcast {
  const found = top.find((p) => p.name === name);
  if (!found) throw new Error(`Sin ${name} en los datos de prueba`);
  return found;
}
const outsider: FakePodcast = { id: '2000000', name: 'Fuera del top', author: 'Alguien' };
const episodes = [
  ...manyEpisodes(3),
  { id: '9000099', title: 'Sin duración', date: '2026-12-01T10:00:00Z', durationMs: null },
];

const NOW = Date.UTC(2026, 11, 21, 9, 30);
/** Cada petición avanza el reloj un minuto: dos respuestas iguales tienen fechas distintas. */
let clock = NOW;

function itunes(url: string): Promise<Response> {
  if (url.includes('/rss/toppodcasts/')) return Promise.resolve(Response.json(feedResponse(top)));
  const id = new URL(url).searchParams.get('id');
  const podcast = [...top, outsider].find((p) => p.id === id) ?? null;
  return Promise.resolve(Response.json(lookupResponse(podcast, episodes)));
}

interface Options {
  fetch?: (url: string) => Promise<Response>;
  storage?: Storage | null;
  /** Consulta de la URL, p. ej. `?sort=duration-desc`. */
  search?: string;
  /** El reproductor del shell; sin él, la vista pinta su propio `<audio>`. */
  player?: Player | null;
}

function renderPodcast(
  params: Record<string, string>,
  { fetch = itunes, storage = null, search = '', player = null }: Options = {},
) {
  const requests: string[] = [];
  const data = createDataClient({
    fetch: (url) => {
      requests.push(url);
      clock += 60_000;
      return fetch(url);
    },
    now: () => clock,
    retries: 0,
    storage,
    events: new EventTarget(),
    isOnline: () => true,
    isVisible: () => true,
    expose: false,
    observeResources: () => () => undefined,
  });
  const at = (route: Record<string, string>) => {
    const path = route.episodeId
      ? `/podcast/${route.podcastId ?? ''}/episode/${route.episodeId}`
      : `/podcast/${route.podcastId ?? ''}`;
    window.history.replaceState(null, '', path + search);
    return (
      <ShellContext value={{ appName: 'IndiCast' }}>
        <DataContext value={data}>
          <PlayerContext value={player}>
            <MfeScope name="mf-podcast">
              <RouteContext value={route}>
                <PodcastApp />
              </RouteContext>
            </MfeScope>
          </PlayerContext>
        </DataContext>
      </ShellContext>
    );
  };
  const view = render(at(params));
  /** Otra ruta sin desmontar el remote, como al navegar dentro del shell. */
  const go = (route: Record<string, string>) => {
    view.rerender(at(route));
  };
  return { data, requests, go };
}

const sidebar = () => screen.getByRole('region', { name: 'Podcast' });

/** Datos de hace 25 h en el dispositivo: caducados, pero se pueden mostrar. */
function seedStale() {
  const query = podcastDetail(songExploder.id);
  localStorage.setItem(
    `indicast:data:v1:itunes:podcast:v1:${songExploder.id}`,
    JSON.stringify({
      t: NOW - 25 * 3_600_000,
      u: query.url,
      d: query.select(lookupResponse(songExploder, episodes)),
    }),
  );
}
const offline = () => Promise.reject(new TypeError('Failed to fetch'));
/** Sin conexión la primera vez; después, una petición que no termina. */
function offlineThenHanging() {
  let calls = 0;
  return (url: string) =>
    url.includes('/lookup') && calls++ > 0 ? new Promise<Response>(() => undefined) : offline();
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('detalle de podcast', () => {
  it('El detalle muestra la barra lateral y los episodios con fecha y duración', async () => {
    renderPodcast({ podcastId: songExploder.id });

    expect(await screen.findByRole('heading', { level: 1, name: 'Song Exploder' })).toBeDefined();
    expect(within(sidebar()).getByText('Hrishikesh Hirway')).toBeDefined();
    expect(await within(sidebar()).findByText('Resumen de Song Exploder.')).toBeDefined();
    expect(sidebar().querySelector('ic-cover img')?.getAttribute('src')).toMatch(/\/144x144bb\.webp$/);

    expect(screen.getByRole('heading', { level: 2, name: 'Episodios (4)' })).toBeDefined();
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    const [first] = rows;
    if (!first) throw new Error('sin filas');
    const link = within(first).getByRole('link', { name: 'Episodio 3' });
    expect(link.getAttribute('href')).toBe(`/podcast/${songExploder.id}/episode/9000000`);
    expect(within(first).getByText('20/12/2026')).toBeDefined();
    expect(within(first).getByText('10:00')).toBeDefined();
  });

  it('El título del documento nombra la vista', async () => {
    renderPodcast({ podcastId: songExploder.id });
    await screen.findByRole('heading', { level: 1, name: 'Song Exploder' });
    expect(document.title).toBe('Song Exploder · IndiCast');
  });

  it('Un podcast fuera del top 100 se muestra sin descripción', async () => {
    const { data } = renderPodcast({ podcastId: outsider.id });

    expect(await screen.findByRole('heading', { level: 1, name: 'Fuera del top' })).toBeDefined();
    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });
    // El top 100 ya ha llegado y no trae este podcast: no hay descripción ni error.
    await expect.poll(() => data.getState('itunes:top:v1').data).toBeDefined();
    expect(sidebar().querySelector('.ic-podcast__summary')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Un podcast que no existe se explica', async () => {
    renderPodcast({ podcastId: '999' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Podcast no encontrado' })).toBeDefined();
    // Sin podcast no hay enlace de arriba: solo el del mensaje, que vuelve al catálogo.
    const back = screen.getByRole('link', { name: 'Volver al catálogo' });
    expect(back.getAttribute('href')).toBe('/');
    // Un objetivo táctil de 44 px, como «Ir al inicio» del shell.
    expect(back.className).toBe('ic-button');
  });
});

describe('enlaces para volver', () => {
  /** `a` va antes que `b` en el documento. */
  const before = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('el detalle de podcast empieza con «Volver al catálogo»', async () => {
    renderPodcast({ podcastId: songExploder.id });
    const title = await screen.findByRole('heading', { level: 1, name: 'Song Exploder' });

    const back = screen.getByRole('link', { name: 'Volver al catálogo' });
    expect(back.getAttribute('href')).toBe('/');
    expect(back.className).toBe('ic-back');
    expect(before(back, title)).toBe(true);
  });

  it('el detalle de episodio empieza con «Volver al podcast» y no repite otro «Volver»', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    const title = await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const back = screen.getByRole('link', { name: 'Volver al podcast' });
    expect(back.getAttribute('href')).toBe(`/podcast/${songExploder.id}`);
    expect(back.className).toBe('ic-back');
    expect(before(back, sidebar())).toBe(true);
    expect(before(back, title)).toBe(true);
    expect(screen.getAllByRole('link', { name: /^Volver/ })).toHaveLength(1);
  });

  it('el enlace para volver ya está mientras carga y si la carga falla', async () => {
    renderPodcast(
      { podcastId: songExploder.id, episodeId: '9000001' },
      { fetch: () => new Promise<Response>(() => undefined) },
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Cargando el podcast' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Volver al podcast' }).getAttribute('href')).toBe(
      `/podcast/${songExploder.id}`,
    );
    cleanup();

    renderPodcast({ podcastId: songExploder.id }, { fetch: offline });
    await screen.findByRole('heading', { level: 1, name: 'No se ha podido cargar el podcast' });
    expect(screen.getByRole('link', { name: 'Volver al catálogo' }).getAttribute('href')).toBe('/');
  });
});

describe('detalle de episodio', () => {
  it('La barra lateral del episodio enlaza al detalle del podcast', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Episodio 2' })).toBeDefined();
    // El nombre del enlace dice adónde lleva: el podcast y su autor.
    const head = within(sidebar()).getByRole('link', { name: /^Song Exploder/ });
    expect(head.getAttribute('href')).toBe(`/podcast/${songExploder.id}`);
    // Portada, título y autor van dentro del mismo enlace.
    expect(head.querySelector('ic-cover')).not.toBeNull();
    expect(within(head).getByText('Hrishikesh Hirway')).toBeDefined();
  });

  it('sin el reproductor del shell, el reproductor es nativo, con controles y sin precarga', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const audio = document.querySelector('audio');
    expect(audio?.getAttribute('src')).toBe(fakeAudio('9000001'));
    expect(audio?.hasAttribute('controls')).toBe(true);
    expect(audio?.getAttribute('preload')).toBe('none');
  });

  /** Un reproductor del shell falso: un episodio que suena o no, y si su audio ha fallado. */
  function shellPlayer() {
    const listeners = new Set<() => void>();
    let current: string | null = null;
    let paused = true;
    let broken = false;
    const changed = () => {
      act(() => {
        for (const listener of listeners) listener();
      });
    };
    const player: Player = {
      play: vi.fn((track: Track) => {
        current = track.src;
        paused = false;
        changed();
      }),
      pause: vi.fn(() => {
        paused = true;
        changed();
      }),
      state: (src) => (src !== current ? 'idle' : paused ? 'paused' : 'playing'),
      failed: (src) => broken && src === current,
      visit: () => () => undefined,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const fail = () => {
      broken = true;
      changed();
    };
    return { player, fail };
  }

  it('con el reproductor del shell, el episodio solo tiene el botón para reproducirlo', async () => {
    const { player } = shellPlayer();
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' }, { player });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    // Ni reproductor nativo ni audio descargado: el reproductor es la barra del shell.
    expect(document.querySelector('audio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    const [track] = vi.mocked(player.play).mock.calls[0] ?? [];
    expect(track).toMatchObject({
      src: fakeAudio('9000001'),
      title: 'Episodio 2',
      podcast: 'Song Exploder',
      path: `/podcast/${songExploder.id}/episode/9000001`,
    });
    expect(track?.cover).toMatch(/\/80x80bb\.webp$/);
    expect(track?.artwork).toMatch(/\/512x512bb\.webp$/);

    // Si es el que suena, el botón lo pausa.
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeDefined();
  });

  it('con el reproductor del shell, si su audio no carga se dice junto al botón', async () => {
    const { player, fail } = shellPlayer();
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' }, { player });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });
    const button = screen.getByRole('button', { name: 'Reproducir' });
    fireEvent.click(button);
    expect(screen.queryByRole('alert')).toBeNull();

    fail();
    const alert = screen.getByRole('alert');
    expect(
      within(alert).getByRole('link', { name: 'Abrir el audio en otra pestaña' }).getAttribute('href'),
    ).toBe(fakeAudio('9000001'));
    expect(button.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Si el audio no se puede cargar, se dice y se ofrece abrirlo en otra pestaña', async () => {
    const { go } = renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });
    expect(screen.queryByRole('alert')).toBeNull();

    // Lo que hace el navegador si un bloqueador, la red o el formato impiden cargar el audio.
    const audio = document.querySelector('audio');
    if (!audio) throw new Error('Sin reproductor');
    fireEvent.error(audio);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(
      'No se ha podido cargar el audio. Puede que un bloqueador de anuncios o la red lo impidan.',
    );
    const link = within(alert).getByRole('link', { name: 'Abrir el audio en otra pestaña' });
    expect(link.getAttribute('href')).toBe(fakeAudio('9000001'));
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    // El foco no se mueve: quien pulsó reproducir sigue donde estaba.
    expect(alert.contains(document.activeElement)).toBe(false);

    go({ podcastId: songExploder.id, episodeId: '9000002' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 1' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Una descripción en texto plano conserva sus saltos de línea', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const description = document.querySelector('.ic-prose');
    expect(description?.textContent).toBe('Descripción de Episodio 2.');
    expect(description?.classList.contains('ic-prose--plain')).toBe(true);
  });

  it('Un episodio que no existe se explica', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '1' });

    const title = await screen.findByRole('heading', { level: 1, name: 'Episodio no encontrado' });
    // El del mensaje; el de encima de la vista lleva al mismo sitio.
    const panel = title.closest('section');
    if (!panel) throw new Error('sin mensaje');
    const back = within(panel).getByRole('link', { name: 'Volver al podcast' });
    expect(back.getAttribute('href')).toBe(`/podcast/${songExploder.id}`);
    expect(back.className).toBe('ic-button');
  });
});

describe('carga, errores y datos nuevos', () => {
  it('mientras carga, el detalle tiene título y el documento lo nombra', () => {
    renderPodcast({ podcastId: songExploder.id }, { fetch: () => new Promise<Response>(() => undefined) });

    expect(screen.getByRole('heading', { level: 1, name: 'Cargando el podcast' })).toBeDefined();
    expect(document.title).toBe('Cargando el podcast · IndiCast');
  });

  it('Mientras carga el detalle se ve su esqueleto', async () => {
    let answer: (response: Response) => void = () => undefined;
    renderPodcast(
      { podcastId: songExploder.id },
      {
        fetch: (url) => (url.includes('/lookup') ? new Promise<Response>((r) => (answer = r)) : itunes(url)),
      },
    );

    const title = screen.getByRole('heading', { level: 1, name: 'Cargando el podcast' });
    // Dos partes: la barra lateral y la tabla. El título queda entre ellas, fuera de lo oculto:
    // recibe el foco y es lo que se lee.
    const skeletons = [...document.querySelectorAll('.ic-skeleton')];
    expect(skeletons).toHaveLength(2);
    for (const skeleton of skeletons) {
      expect(skeleton.getAttribute('aria-busy')).toBe('true');
      expect(skeleton.getAttribute('aria-hidden')).toBe('true');
      expect(skeleton.hasAttribute('inert')).toBe(true);
      expect(skeleton.contains(title)).toBe(false);
      expect(skeleton.querySelector('a[href], button')).toBeNull();
    }
    // Barra lateral y tabla en su sitio. El título, en la fila donde luego va «Episodios (N)», y la
    // tabla con su cabecera: nada se mueve al llegar los datos.
    expect(document.querySelector('.ic-podcast > .ic-podcast__sidebar.ic-skeleton')).not.toBeNull();
    expect(title.parentElement?.classList.contains('ic-meta')).toBe(true);
    expect(document.querySelectorAll('.ic-skeleton thead th')).toHaveLength(3);
    expect(document.querySelectorAll('.ic-skeleton tbody tr').length).toBeGreaterThanOrEqual(5);
    const layout = document.querySelector('.ic-podcast');

    answer(await itunes(`https://itunes.apple.com/lookup?id=${songExploder.id}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Song Exploder' })).toBeDefined();
    expect(document.querySelector('.ic-skeleton')).toBeNull();
    // El mismo contenedor: el fundido no se repite y la barra lateral no parpadea.
    expect(document.querySelector('.ic-podcast')).toBe(layout);
  });

  it('mientras carga un episodio, el esqueleto es el del episodio', () => {
    renderPodcast(
      { podcastId: songExploder.id, episodeId: '9000001' },
      { fetch: () => new Promise<Response>(() => undefined) },
    );
    expect(document.querySelector('.ic-skeleton table')).toBeNull();
    expect(document.querySelector('.ic-skeleton .ic-bone--player')).not.toBeNull();
  });

  it('si no se puede cargar, el título lo dice y «Reintentar» lleva el foco a él', async () => {
    renderPodcast(
      { podcastId: songExploder.id },
      { fetch: () => Promise.reject(new TypeError('Failed to fetch')) },
    );

    const title = await screen.findByRole('heading', { level: 1, name: 'No se ha podido cargar el podcast' });
    const alert = screen.getByRole('alert');
    // Con el teclado, el foco ya está en el botón al pulsarlo.
    const button = screen.getByRole('button', { name: 'Reintentar' });
    button.focus();
    fireEvent.click(button);

    // Mientras reintenta, el aviso deja paso a la carga y el foco pasa al título.
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    // Si vuelve a fallar, un aviso nuevo: el lector lo anuncia otra vez.
    const again = await screen.findByRole('alert');
    expect(again).not.toBe(alert);
    expect(document.activeElement).toBe(title);
  });

  it('al reintentar, el título no cambia de sitio', async () => {
    let fail = true;
    renderPodcast(
      { podcastId: songExploder.id },
      {
        fetch: (url) =>
          url.includes('/lookup')
            ? fail
              ? Promise.reject(new TypeError('Failed to fetch'))
              : new Promise<Response>(() => undefined)
            : itunes(url),
      },
    );
    const title = await screen.findByRole('heading', { level: 1, name: 'No se ha podido cargar el podcast' });
    // Sin la barra lateral, el error ocupa todo el ancho.
    expect(document.querySelector('.ic-podcast__sidebar')).toBeNull();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { level: 1, name: 'Cargando el podcast' });
    // Mientras reintenta, la barra lateral no vuelve: el título sigue donde estaba.
    expect(screen.getByRole('heading', { level: 1 })).toBe(title);
    expect(document.querySelector('.ic-podcast__sidebar')).toBeNull();
    expect(document.querySelector('.ic-skeleton tbody')).not.toBeNull();
  });

  it('Datos nuevos iguales no deshacen el orden de la tabla', async () => {
    const { data } = renderPodcast({ podcastId: songExploder.id });
    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });
    const table = screen.getByRole('table');
    const before = data.getState(`itunes:podcast:v1:${songExploder.id}`).updatedAt;

    await act(() => data.refresh(podcastDetail(songExploder.id), 'mf-podcast'));

    expect(data.getState(`itunes:podcast:v1:${songExploder.id}`).updatedAt).not.toBe(before);
    // La misma tabla: el orden que eligió la persona y el foco siguen donde estaban.
    expect(screen.getByRole('table')).toBe(table);
  });

  it('el aviso de datos guardados se anuncia y permite reintentar', async () => {
    seedStale();
    renderPodcast({ podcastId: songExploder.id }, { storage: localStorage, fetch: offlineThenHanging() });

    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });
    const live = document.querySelector('.ic-podcast__main [aria-live="polite"]');
    expect(live).not.toBeNull();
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
});

describe('detalle de episodio: lectura', () => {
  it('el episodio dice qué es la fecha y qué la duración', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const meta = document.querySelector('.ic-episode__meta');
    // Y, al final, cuándo se actualizaron los datos.
    expect(meta?.textContent).toMatch(/^Publicado el 19\/12\/2026Duración: 11:00Actualizado/);
    expect(meta?.querySelector('time')?.getAttribute('datetime')).toBe(episodes[1]?.date);
  });

  it('el reproductor va antes que la descripción', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000001' });
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const audio = document.querySelector('audio');
    const description = document.querySelector('.ic-prose');
    if (!audio || !description) throw new Error('falta el reproductor o la descripción');
    expect(audio.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('duración desconocida', () => {
  it('una duración desconocida se ve como raya y se lee «desconocida»', async () => {
    renderPodcast({ podcastId: songExploder.id, episodeId: '9000099' });
    await screen.findByRole('heading', { level: 1, name: 'Sin duración' });

    const meta = document.querySelector('.ic-episode__meta');
    expect(meta?.textContent).toContain('Duración: —desconocida');
    expect(meta?.querySelector('[aria-hidden="true"]')?.textContent).toBe('—');
  });
});

describe('orden de la tabla', () => {
  const durations = () =>
    within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[2]?.textContent);

  it('la tabla se pinta en el orden que guarda la URL', async () => {
    renderPodcast({ podcastId: songExploder.id }, { search: '?sort=duration-desc' });
    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });

    // La duración desconocida, al final.
    expect(durations()).toEqual(['12:00', '11:00', '10:00', '—desconocida']);
    expect(screen.getByRole('columnheader', { name: 'Duración' }).getAttribute('aria-sort')).toBe(
      'descending',
    );
  });

  it('ordenar la tabla guarda el orden en la URL', async () => {
    renderPodcast({ podcastId: songExploder.id });
    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });

    act(() => {
      document.querySelector('ic-sortable-table')?.dispatchEvent(
        new CustomEvent('ic-sort', {
          bubbles: true,
          detail: { column: 'Fecha', index: 1, direction: 'ascending' },
        }),
      );
    });

    expect(window.location.search).toBe('?sort=date-asc');
    expect(durations()[0]).toBe('—desconocida');
  });

  it('una duración desconocida no lleva valor de orden', async () => {
    renderPodcast({ podcastId: songExploder.id });
    await screen.findByRole('heading', { level: 2, name: 'Episodios (4)' });

    const row = screen.getByRole('link', { name: 'Sin duración' }).closest('tr');
    expect(row?.querySelectorAll('td')[2]?.hasAttribute('data-value')).toBe(false);
  });
});

describe('antigüedad en el episodio', () => {
  it('el episodio dice cuándo se actualizaron sus datos y avisa si son guardados', async () => {
    seedStale();
    renderPodcast(
      { podcastId: songExploder.id, episodeId: '9000001' },
      { storage: localStorage, fetch: offline },
    );
    await screen.findByRole('heading', { level: 1, name: 'Episodio 2' });

    const episode = document.querySelector('.ic-episode');
    expect(episode?.querySelector('ic-relative-time')).not.toBeNull();
    const live = episode?.querySelector('[aria-live="polite"]');
    expect(await within(live as HTMLElement).findByRole('button', { name: 'Reintentar' })).toBeDefined();
  });
});

describe('preparación', () => {
  it('declara los datos de cada ruta para que el shell la prepare antes de abrirla', () => {
    // Los mismos que pide la vista: el detalle y el top 100 (de él sale la descripción).
    expect(queries({ podcastId: '42' }).map((q) => q.key)).toEqual([
      podcastDetail('42').key,
      topPodcasts.key,
    ]);
    expect(queries({ podcastId: '42', episodeId: '7' }).map((q) => q.key)).toEqual([
      podcastDetail('42').key,
      topPodcasts.key,
    ]);
  });
});
