import type { DataClient, DataWarning, MfeStats, PrefetchStats } from '@indicast/data';
import {
  DataContext,
  PredictionContext,
  ShellContext,
  type NetworkMode,
  type NetworkSimulation,
  type Prediction,
} from '@indicast/shell-api';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
  const clear = vi.fn();
  const client = {
    stats: () => {
      reads.count++;
      return session.stats;
    },
    warnings: () => session.warnings,
    prefetchStats: () => session.prefetch,
    clear,
  } as unknown as DataClient;
  return { client, reads, clear };
}

const noVitals = () => Promise.resolve({ watchVitals: () => () => undefined });

function renderPage(
  session: Partial<Session> = {},
  props: Partial<Parameters<typeof Performance>[0]> = {},
  network?: NetworkSimulation,
  prediction?: Prediction,
) {
  const state: Session = { stats: {}, warnings: [], prefetch: NO_PREFETCH, ...session };
  const { client, reads, clear } = fakeData(state);
  render(
    <ShellContext value={{ appName: 'IndiCast', ...(network ? { network: () => loaded(network) } : {}) }}>
      <DataContext value={client}>
        <PredictionContext value={prediction ?? null}>
          <Performance scripts={() => []} remotes={{}} vitals={noVitals} {...props} />
        </PredictionContext>
      </DataContext>
    </ShellContext>,
  );
  return { state, reads, clear };
}

/** Una promesa ya resuelta y marcada como tal, como las que `use()` lee sin suspender. */
const promises = new WeakMap<object, Promise<NetworkSimulation>>();
function loaded(network: NetworkSimulation) {
  let promise = promises.get(network);
  if (!promise) {
    promise = Object.assign(Promise.resolve(network), { status: 'fulfilled', value: network });
    promises.set(network, promise);
  }
  return promise;
}

/** La red simulada del shell, en memoria. */
function fakeNetwork(start: NetworkMode) {
  let mode = start;
  const listeners = new Set<() => void>();
  const set = vi.fn((next: NetworkMode) => {
    mode = next;
    for (const listener of listeners) listener();
  });
  const network: NetworkSimulation = {
    mode: () => mode,
    set,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return { network, set };
}

/** Las celdas de cada fila de una tabla, como texto. */
function rows(name: string) {
  const table = screen.getByRole('table', { name });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
}

/** Una respuesta del resumen, por su pregunta: la cifra, su etiqueta, la valoración y todo su texto. */
function answer(question: string) {
  const block = screen.getByRole('heading', { level: 2, name: question }).closest('section');
  if (!block) throw new Error(`sin bloque: ${question}`);
  const text = (selector: string) => block.querySelector(selector)?.textContent ?? null;
  return {
    value: text('.ic-answer__value'),
    label: text('.ic-answer__label'),
    rating: text('.ic-answer .ic-rating'),
    text: block.textContent,
  };
}

/** Despliega el detalle técnico, como haría la persona. */
function openDetails() {
  const details = document.querySelector('details');
  if (!details) throw new Error('sin detalle técnico');
  act(() => {
    details.open = true;
  });
}

/** Términos técnicos que el resumen no puede usar (D2). */
const JARGON =
  /(?<![\p{L}\d])(MFE|microfrontends?|prefetch|precargas?|cach[eé]|LCP|CLS|INP|gzip|chunks?|remotes?|lazy|web vitals|CI)(?![\p{L}\d])/iu;

const SHELL_SCRIPTS: ScriptEntry[] = [
  { name: `${location.origin}/static/js/index.0a1b2c3d4e.js`, encodedBodySize: 30_000, transferSize: 30_300 },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/rendimiento');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('página de rendimiento', () => {
  it('La página de rendimiento empieza por un resumen sin jerga', () => {
    renderPage(
      {
        stats: { 'mf-catalog': { ...NONE, network: 1, cache: 2 }, 'mf-podcast': { ...NONE, shared: 1 } },
        prefetch: { requests: 2, hits: 1, savedMs: 300, bytes: 6_000, unusedBytes: 3_000 },
      },
      { scripts: () => SHELL_SCRIPTS },
    );

    const questions = ['¿Va rápida?', '¿Cuánto pesa?', '¿Cuánto usa internet?', '¿Acierta la predicción?'];
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings.slice(0, 4)).toEqual(questions);
    for (const question of questions) {
      const { value, text } = answer(question);
      // Una cifra y una frase que la explica.
      expect(value, question).toMatch(/\S/);
      expect(text.length, question).toBeGreaterThan((value?.length ?? 0) + 40);
    }

    // Todo lo que hay antes del detalle técnico, sin términos técnicos; el detalle sí los usa.
    const insights = document.querySelector('.ic-insights');
    if (!insights) throw new Error('sin página');
    const summary = insights.cloneNode(true) as HTMLElement;
    summary.querySelector('details')?.remove();
    expect(summary.textContent).not.toMatch(JARGON);
    expect(document.querySelector('details')?.textContent).toMatch(JARGON);
    expect(document.querySelector('details')?.open).toBe(false);

    // Sin datos y en un navegador que no mide nada: tampoco hay jerga.
    cleanup();
    renderPage({}, { measures: () => false });
    const empty = document.querySelector('.ic-insights')?.cloneNode(true) as HTMLElement;
    empty.querySelector('details')?.remove();
    expect(empty.textContent).not.toMatch(JARGON);
  });

  it('La página de rendimiento muestra las peticiones de la sesión por MFE y por origen', () => {
    renderPage({
      stats: {
        'mf-podcast': { ...NONE, network: 2, shared: 1 },
        'mf-catalog': { ...NONE, network: 1, cache: 3, stale: 1 },
      },
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Rendimiento' })).toBeDefined();
    expect(answer('¿Cuánto usa internet?')).toMatchObject({ value: '4 de 8', label: 'sin salir a internet' });
    openDetails();
    expect(rows('Peticiones por MFE y por origen')).toEqual([
      ['mf-catalog', '1', '3', '0', '1', '0', '0'],
      ['mf-podcast', '2', '0', '1', '0', '0', '0'],
    ]);

    cleanup();
    renderPage();
    expect(answer('¿Cuánto usa internet?').text).toContain('Aún no ha pedido nada.');
  });

  it('La página de rendimiento muestra los prefetch y sus aciertos', () => {
    renderPage({ prefetch: { requests: 4, hits: 3, savedMs: 1840.6, bytes: 61_440, unusedBytes: 900 } });

    const prediction = answer('¿Acierta la predicción?');
    expect(prediction).toMatchObject({ value: '3 de 4', label: 'preparados que luego abriste' });
    expect(prediction.text).toContain('1,8 segundos de espera');
    expect(prediction.text).toContain('ocupa 900 bytes');
    openDetails();
    expect(rows('Precargas de la predicción')).toEqual([
      ['Precargas', '4'],
      ['Aciertos', '3 (75 %)'],
      ['Tiempo ahorrado', '1841 ms'],
      ['Descargado', '60,0 KB'],
      ['Sin usar', '900 B'],
    ]);

    cleanup();
    renderPage();
    expect(answer('¿Acierta la predicción?').text).toContain('Aún no ha preparado nada');
  });

  it('La página de rendimiento muestra las peticiones duplicadas con los MFEs que las lanzaron', () => {
    renderPage();
    openDetails();
    // Sin avisos, el apartado no aparece.
    expect(screen.queryByRole('heading', { name: 'Peticiones duplicadas' })).toBeNull();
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
    openDetails();
    expect(screen.getByRole('heading', { level: 3, name: 'Peticiones duplicadas' })).toBeDefined();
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

    // Un archivo sin tamaño: el total es un mínimo, y se dice por qué.
    const weight = answer('¿Cuánto pesa?');
    expect(weight).toMatchObject({ value: 'al menos 38,6 KB', label: 'de código descargado' });
    expect(weight.text).toContain('no puede pasar de 80 KB');
    expect(weight.text).toContain('1 archivo de otro servidor');
    openDetails();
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
        measures: () => true,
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

    const speed = answer('¿Va rápida?');
    expect(speed).toMatchObject({
      value: '1,2 s',
      label: 'en verse el contenido principal',
      // La valoración dice qué es: suelta, «bueno» no se entiende.
      rating: 'Valoración: bueno',
    });
    expect(speed.text).toContain('Responde a un toque en 520 milisegundos (malo).');
    expect(speed.text).toContain('Se movió al cargar: sin medida todavía.');
    openDetails();
    expect(rows('Web Vitals de esta carga')).toEqual([
      ['LCP · carga del contenido principal', '1234 ms', 'bueno'],
      ['CLS · saltos del contenido', 'sin medida', ''],
      ['INP · respuesta a toques y teclas', '520 ms', 'malo'],
    ]);

    act(() => {
      send(
        new Map<Vital['name'], Vital>([['CLS', { name: 'CLS', value: 0.1234, rating: 'needs-improvement' }]]),
      );
    });
    expect(answer('¿Va rápida?')).toMatchObject({
      value: 'sin medida',
      label: 'todavía de lo que tarda en verse el contenido principal',
      rating: null,
    });
    expect(answer('¿Va rápida?').text).toContain('Se movió al cargar: algo (mejorable).');
    expect(rows('Web Vitals de esta carga')[1]).toEqual(['CLS · saltos del contenido', '0,123', 'mejorable']);
  });

  it('si el navegador no mide la velocidad, el resumen lo dice en vez de esperar', () => {
    renderPage({}, { measures: () => false });
    const speed = answer('¿Va rápida?');
    expect(speed).toMatchObject({
      value: 'sin medida',
      label: 'porque este navegador no mide lo que tarda en verse el contenido principal',
      rating: null,
    });
    expect(speed.text).toContain('Se movió al cargar: este navegador no lo mide.');
    expect(speed.text).toContain('Responde a un toque: este navegador no lo mide.');
  });

  it('el bloque «Probar la app» borra los datos guardados y el historial, lo anuncia y deja el foco', () => {
    vi.useFakeTimers();
    const forget = vi.fn();
    const prediction = { forget } as unknown as Prediction;
    const { clear } = renderPage({}, {}, fakeNetwork('normal').network, prediction);

    const block = screen.getByRole('heading', { level: 2, name: 'Probar la app' }).closest('section');
    if (!block) throw new Error('Sin bloque');
    // Las tres partes, también la red, salen al navegar por encabezados.
    expect(
      within(block)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Red de esta pestaña', 'Datos guardados', 'Historial']);
    const statuses = within(block).getAllByRole('status');
    expect(statuses.map((status) => status.textContent)).toEqual(['', '']);
    const later = () => {
      act(() => {
        vi.advanceTimersByTime(100);
      });
    };

    const clearData = within(block).getByRole('button', { name: 'Borrar datos guardados' });
    clearData.focus();
    fireEvent.click(clearData);
    expect(clear).toHaveBeenCalledTimes(1);
    later();
    expect(statuses[0]?.textContent).toBe('Datos guardados borrados');
    expect(document.activeElement).toBe(clearData);
    // Pulsar otra vez vacía el mensaje y lo vuelve a poner: el lector de pantalla lo anuncia de nuevo.
    fireEvent.click(clearData);
    expect(clear).toHaveBeenCalledTimes(2);
    expect(statuses[0]?.textContent).toBe('');
    later();
    expect(statuses[0]?.textContent).toBe('Datos guardados borrados');

    const clearHistory = within(block).getByRole('button', { name: 'Borrar historial' });
    clearHistory.focus();
    fireEvent.click(clearHistory);
    expect(forget).toHaveBeenCalledTimes(1);
    later();
    expect(statuses[1]?.textContent).toBe('Historial borrado');
    expect(document.activeElement).toBe(clearHistory);
    vi.useRealTimers();
  });

  it('sin predicción ni red simulada, el bloque solo ofrece borrar los datos guardados', () => {
    renderPage();
    const block = screen.getByRole('heading', { level: 2, name: 'Probar la app' }).closest('section');
    if (!block) throw new Error('Sin bloque');
    within(block).getByRole('button', { name: 'Borrar datos guardados' });
    expect(within(block).queryByRole('button', { name: 'Borrar historial' })).toBeNull();
    expect(within(block).queryByRole('group')).toBeNull();
  });

  it('el control de red simulada marca el modo del shell y lo cambia al elegir otra opción', () => {
    const { network, set } = fakeNetwork('slow');
    renderPage({}, {}, network);

    // Justo después de las cuatro respuestas.
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings[4]).toBe('Probar la app');
    const group = screen.getByRole('group', {
      name: 'Red de esta pestaña',
      description: /^Para ver cómo se comporta la app con mala red\. Se aplica al momento/,
    });
    const radio = (name: string) => within(group).getByRole<HTMLInputElement>('radio', { name });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((input) => (input as HTMLInputElement).labels?.[0]?.textContent),
    ).toEqual(['Normal', 'Lenta (3 segundos más por petición)', 'Sin conexión']);
    expect(radio('Lenta (3 segundos más por petición)').checked).toBe(true);

    fireEvent.click(radio('Sin conexión'));
    expect(set).toHaveBeenCalledExactlyOnceWith('offline');
    expect(radio('Sin conexión').checked).toBe(true);

    // Si el shell cambia el modo por su cuenta, el control lo sigue.
    act(() => {
      network.set('normal');
    });
    expect(radio('Normal').checked).toBe(true);

    // Otro host sin red simulada: el bloque no se pinta.
    cleanup();
    renderPage();
    expect(screen.queryByRole('group', { name: 'Red de esta pestaña' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Probar con otra red' })).toBeNull();
  });

  it('Los datos de la página de rendimiento se actualizan solos mientras está visible', () => {
    vi.useFakeTimers();
    const { state, reads } = renderPage({ stats: { 'mf-catalog': { ...NONE, network: 1 } } });
    openDetails();
    expect(rows('Peticiones por MFE y por origen')[0]?.[1]).toBe('1');

    state.stats = { 'mf-catalog': { ...NONE, network: 2 } };
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(rows('Peticiones por MFE y por origen')[0]?.[1]).toBe('2');
    expect(answer('¿Cuánto usa internet?').value).toBe('0 de 2');
    // Repintar no pliega el detalle técnico.
    expect(document.querySelector('details')?.open).toBe(true);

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
