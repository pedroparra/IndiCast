import type { DataClient, DataWarning, MfeStats, PrefetchStats } from '@indicast/data';
import { DataContext } from '@indicast/shell-api';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Performance } from './Performance';
import type { ScriptEntry } from './scripts';
import type { Vital } from './vitals';

const NONE: MfeStats = { network: 0, cache: 0, shared: 0, stale: 0, error: 0, unattributed: 0 };
const NO_PREFETCH: PrefetchStats = { requests: 0, hits: 0, savedMs: 0, bytes: 0, unusedBytes: 0 };

interface Session {
  stats: Record<string, MfeStats>;
  warnings: DataWarning[];
  prefetch: PrefetchStats;
}

/** Cliente de datos falso: solo lo que lee la página, y cuántas veces lo lee. */
function fakeData(session: Session) {
  const reads = { count: 0 };
  const client = {
    stats: () => {
      reads.count++;
      return session.stats;
    },
    warnings: () => session.warnings,
    prefetchStats: () => session.prefetch,
  } as unknown as DataClient;
  return { client, reads };
}

const noVitals = () => Promise.resolve({ watchVitals: () => () => undefined });

function renderPage(session: Partial<Session> = {}, props: Partial<Parameters<typeof Performance>[0]> = {}) {
  const state: Session = { stats: {}, warnings: [], prefetch: NO_PREFETCH, ...session };
  const { client, reads } = fakeData(state);
  render(
    <DataContext value={client}>
      <Performance scripts={() => []} remotes={{}} vitals={noVitals} {...props} />
    </DataContext>,
  );
  return { state, reads };
}

/** Las celdas de cada fila de una tabla, como texto. */
function rows(name: string) {
  const table = screen.getByRole('table', { name });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
}

/** El valor de un término de una lista de definiciones. */
const definition = (term: string) =>
  screen.getByText(term, { selector: 'dt' }).nextElementSibling?.textContent;
/** Los textos de un valor tal y como le llegan al lector de pantalla: uno por nodo, sin separadores ocultos. */
const parts = (term: string) =>
  [...(screen.getByText(term, { selector: 'dt' }).nextElementSibling?.childNodes ?? [])].map(
    (node) => node.textContent,
  );

beforeEach(() => {
  window.history.replaceState(null, '', '/rendimiento');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('página de rendimiento', () => {
  it('La página de rendimiento muestra las peticiones de la sesión por MFE y por origen', () => {
    renderPage({
      stats: {
        'mf-podcast': { ...NONE, network: 2, shared: 1 },
        'mf-catalog': { ...NONE, network: 1, cache: 3, stale: 1 },
      },
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Rendimiento' })).toBeDefined();
    expect(rows('Peticiones por MFE y por origen')).toEqual([
      ['mf-catalog', '1', '3', '0', '1', '0', '0'],
      ['mf-podcast', '2', '0', '1', '0', '0', '0'],
    ]);
    expect(screen.getByText(/8 peticiones en esta sesión/).textContent).toBe(
      '8 peticiones en esta sesión. 4 no salieron a la red: estaban en la caché o se unieron a otra en curso.',
    );

    cleanup();
    renderPage({ stats: { 'mf-catalog': { ...NONE, network: 1, cache: 1 } } });
    expect(screen.getByText(/2 peticiones en esta sesión/).textContent).toBe(
      '2 peticiones en esta sesión. 1 no salió a la red: estaba en la caché o se unió a otra en curso.',
    );
  });

  it('La página de rendimiento muestra los prefetch y sus aciertos', () => {
    renderPage({ prefetch: { requests: 4, hits: 3, savedMs: 1840.6, bytes: 61_440, unusedBytes: 900 } });

    expect(definition('Precargas')).toBe('4');
    expect(definition('Aciertos')).toBe('3 (75 %)');
    expect(definition('Tiempo ahorrado')).toBe('1841 ms');
    expect(definition('Descargado')).toBe('60,0 KB');
    expect(definition('Sin usar')).toBe('900 B');
  });

  it('La página de rendimiento muestra las peticiones duplicadas con los MFEs que las lanzaron', () => {
    renderPage();
    expect(
      screen.getByText('Ninguna en esta sesión: cada URL se ha pedido con una sola clave.'),
    ).toBeDefined();
    cleanup();

    renderPage({
      warnings: [
        {
          at: 1,
          message: 'La URL se pide con dos claves.',
          url: 'https://itunes.apple.com/lookup?id=1&q=secreto',
          keys: ['podcast:1', 'detalle:1'],
          mfes: ['mf-catalog', 'mf-podcast'],
        },
      ],
    });
    const list = screen.getByRole('list', { name: 'Peticiones duplicadas' });
    expect(within(list).getByRole('listitem').textContent).toBe(
      'https://itunes.apple.com/lookup: la pidieron mf-catalog y mf-podcast con las claves podcast:1 y detalle:1.',
    );
  });

  it('La página de rendimiento muestra el JavaScript descargado por cada pieza', () => {
    const shell = location.origin;
    const entries: ScriptEntry[] = [
      { name: `${shell}/static/js/index.0a1b2c3d4e.js`, encodedBodySize: 30_000, transferSize: 30_300 },
      { name: `${shell}/static/js/async/lazy-ui.0123456789.js`, encodedBodySize: 2_700, transferSize: 0 },
      { name: `${shell}/datos.json`, encodedBodySize: 900, transferSize: 1_200 },
      { name: 'http://localhost:3001/remoteEntry.js', encodedBodySize: 4_000, transferSize: 4_300 },
      {
        name: 'http://localhost:3001/static/js/async/n.0123456789.js',
        encodedBodySize: 2_800,
        transferSize: 3_000,
      },
      { name: 'http://localhost:3002/remoteEntry.js', encodedBodySize: 0, transferSize: 0 },
    ];
    renderPage(
      {},
      {
        scripts: () => entries,
        remotes: {
          mf_catalog: 'http://localhost:3001/remoteEntry.js',
          mf_podcast: 'http://localhost:3002/remoteEntry.js',
        },
      },
    );

    expect(rows('JavaScript descargado en esta sesión')).toEqual([
      ['shell', '1', '29,3 KB', '29,6 KB'],
      ['shell · lazy-ui', '1', '2,6 KB', '0 B'],
      ['mf-catalog', '2', '6,6 KB', '7,1 KB'],
      ['mf-podcast', '1', 'sin datos', 'sin datos'],
      ['Total', '5', '38,6 KB', '36,7 KB'],
    ]);
    expect(
      screen.getByText(/El navegador no da el tamaño de 1 archivo de otro origen/).textContent,
    ).toContain('Timing-Allow-Origin');
    // Los budgets que hace cumplir CI, leídos de .size-limit.json en el build.
    expect(rows('Presupuestos que hace cumplir CI')).toContainEqual(['shell', '80 KB']);
  });

  it('Las Web Vitals se muestran con su valoración y, sin soporte del navegador, se dice', async () => {
    let send: (vitals: ReadonlyMap<Vital['name'], Vital>) => void = () => undefined;
    renderPage(
      {},
      {
        vitals: () =>
          Promise.resolve({
            watchVitals: (listener: typeof send) => {
              send = listener;
              return () => undefined;
            },
          }),
      },
    );
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      send(
        new Map<Vital['name'], Vital>([
          ['LCP', { name: 'LCP', value: 1234.4, rating: 'good' }],
          ['INP', { name: 'INP', value: 520, rating: 'poor' }],
        ]),
      );
    });

    expect(parts('LCP · carga del contenido principal')).toEqual(['1234 ms', 'bueno']);
    expect(parts('INP · respuesta a toques y teclas')).toEqual(['520 ms', 'malo']);
    expect(parts('CLS · saltos del contenido')).toEqual(['sin medida']);

    act(() => {
      send(
        new Map<Vital['name'], Vital>([['CLS', { name: 'CLS', value: 0.1234, rating: 'needs-improvement' }]]),
      );
    });
    expect(parts('CLS · saltos del contenido')).toEqual(['0,123', 'mejorable']);
  });

  it('Los datos de la página de rendimiento se actualizan solos mientras está visible', () => {
    vi.useFakeTimers();
    const { state, reads } = renderPage({ stats: { 'mf-catalog': { ...NONE, network: 1 } } });
    expect(rows('Peticiones por MFE y por origen')[0]?.[1]).toBe('1');

    state.stats = { 'mf-catalog': { ...NONE, network: 2 } };
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(rows('Peticiones por MFE y por origen')[0]?.[1]).toBe('2');

    // Oculta: no vuelve a leer.
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    const before = reads.count;
    state.stats = { 'mf-catalog': { ...NONE, network: 3 } };
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(reads.count).toBe(before);
    expect(rows('Peticiones por MFE y por origen')[0]?.[1]).toBe('2');
  });
});
