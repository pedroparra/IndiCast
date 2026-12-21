import type { Query } from '@indicast/data';
import { navigate } from '@indicast/shell-api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteModule } from '../remotes/loader';
import { learn } from './learn';
import { emptyModel, type Model } from './model';
import { createPreparer, type PreparerOptions } from './preparer';

const T0 = Date.UTC(2026, 11, 21, 9, 0);
const detail = (id: string): Query<string> => ({
  key: `podcast:${id}`,
  url: `https://itunes.example/lookup?id=${id}`,
  maxAge: 1,
  select: String,
});
const path = (id: string) => `/podcast/${id}`;
const paths = (...ids: string[]) => ids.map(path);

interface Call {
  key: string;
  mfe: string;
  urgent: boolean;
}

/** Cliente de datos falso: cada prefetch sale a la red; con `hold`, no termina hasta `release()`. */
function fakeData({ hold = false } = {}) {
  let requests = 0;
  const calls: Call[] = [];
  const pending: (() => void)[] = [];
  return {
    calls,
    keys: () => calls.map((c) => c.key),
    release: () => pending.shift()?.(),
    prefetch: (query: Query<unknown>, mfe: string, options?: { urgent?: boolean }) => {
      calls.push({ key: query.key, mfe, urgent: options?.urgent ?? false });
      requests++;
      return hold ? new Promise<void>((resolve) => pending.push(resolve)) : Promise.resolve();
    },
    prefetchStats: () => ({ requests, hits: 0, savedMs: 0, bytes: 0, unusedBytes: 0 }),
  };
}

const route = (to: string) => {
  const id = /^\/podcast\/([^/]+)$/.exec(to)?.[1];
  return id ? { remote: 'mf_podcast', name: 'mf-podcast', params: { podcastId: id } } : undefined;
};

const withQueries: RemoteModule = {
  default: () => null,
  queries: ({ podcastId }) => [detail(podcastId ?? '')],
};

const disposers: (() => void)[] = [];

function setup(options: Partial<PreparerOptions> & { model?: Model; hold?: boolean } = {}) {
  const data = fakeData({ hold: options.hold ?? false });
  const load = vi.fn<PreparerOptions['load']>(() => Promise.resolve(withQueries));
  const preparer = createPreparer({
    model: emptyModel(),
    store: vi.fn(),
    changed: vi.fn(),
    data,
    route,
    load,
    now: () => T0,
    random: () => 0,
    online: () => true,
    visible: () => true,
    connection: () => undefined,
    ...options,
  });
  disposers.push(preparer.dispose);
  return { preparer, data, load };
}

/** Avanza el reloj falso y deja correr las promesas pendientes. */
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** `scheduler.postTask`, como en Chrome y WebView de Android (jsdom no lo trae): la tarea, en la siguiente microtarea. */
const postTask = (task: () => void, options?: { signal?: AbortSignal }) =>
  Promise.resolve().then(() => {
    if (options?.signal?.aborted) throw options.signal.reason;
    task();
  });

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('scheduler', { postTask });
});
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('señales', () => {
  it('Pulsar un enlace prepara su destino antes de soltarlo', async () => {
    const { preparer, data, load } = setup();

    preparer.intent(path('7'), 'press');
    await wait(0);

    expect(load).toHaveBeenCalledWith('mf_podcast', 'mf-podcast');
    expect(data.calls).toEqual([{ key: 'podcast:7', mfe: 'mf-podcast', urgent: true }]);
  });

  it('Detenerse con el foco en un enlace prepara su destino', async () => {
    const { preparer, data } = setup();

    preparer.intent(path('1'), 'focus');
    await wait(100);
    preparer.intent(path('2'), 'focus');
    await wait(299);
    expect(data.calls).toHaveLength(0);
    await wait(1);

    expect(data.calls).toEqual([{ key: 'podcast:2', mfe: 'mf-podcast', urgent: false }]);
  });

  it('Una búsqueda con un único resultado prepara ese resultado', async () => {
    const { preparer, data } = setup();

    preparer.anticipate('8400000000017', paths('7'));
    await wait(399);
    expect(data.calls).toHaveLength(0);
    await wait(1);

    expect(data.keys()).toEqual(['podcast:7']);
  });

  it('Repetir una búsqueda que ya llevó a un destino lo prepara', async () => {
    const model = emptyModel();
    learn(model, path('1'), 'disgraceland', T0);
    learn(model, path('1'), 'disgraceland', T0);
    const { preparer, data } = setup({ model });

    preparer.anticipate('dis', paths('3', '1', '4', '5', '6'));
    await wait(400);

    expect(data.keys()).toEqual(['podcast:1']);
  });

  it('Una búsqueda sin un destino claramente probable no prepara nada', async () => {
    const model = emptyModel();
    learn(model, path('0'), '', T0);
    const { preparer, data, load } = setup({ model });

    preparer.anticipate(
      'd',
      Array.from({ length: 30 }, (_, i) => path(String(i))),
    );
    await wait(5000);

    expect(data.calls).toHaveLength(0);
    expect(load).not.toHaveBeenCalled();
  });

  it('Con el buscador vacío se preparan los destinos más consultados', async () => {
    const model = emptyModel();
    for (let n = 0; n < 20; n++) for (const id of ['1', '2', '3']) learn(model, path(id), '', T0);
    learn(model, path('4'), '', T0);
    const { preparer, data } = setup({ model });

    preparer.anticipate('', paths('1', '2', '3', '4', '5', '6', '7', '8', '9', '10'));
    await wait(5000);

    // Tres tienen más del 30 %, pero se preparan como mucho dos.
    expect(data.keys()).toEqual(['podcast:1', 'podcast:2']);
  });
});

describe('límites', () => {
  it('Sin conexión no se prepara nada', async () => {
    const { preparer, data, load } = setup({ online: () => false });

    preparer.intent(path('1'), 'press');
    preparer.anticipate('8400000000017', paths('7'));
    await wait(5000);

    expect(load).not.toHaveBeenCalled();
    expect(data.calls).toHaveLength(0);
  });

  it('Con ahorro de datos o red 2G solo se prepara lo que se pulsa', async () => {
    const model = emptyModel();
    for (let n = 0; n < 20; n++) learn(model, path('1'), '', T0);
    for (const connection of [{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }]) {
      const { preparer, data } = setup({ model, connection: () => connection });

      preparer.intent(path('2'), 'focus');
      await wait(300);
      preparer.anticipate('8400000000017', paths('7'));
      await wait(400);
      preparer.anticipate('', paths('1', '3'));
      await wait(5000);
      preparer.intent(path('8'), 'touch');
      await wait(0);
      preparer.intent(path('9'), 'press');
      await wait(0);

      expect(data.calls).toEqual([{ key: 'podcast:9', mfe: 'mf-podcast', urgent: true }]);
    }
  });

  it('Los prefetch especulativos tienen un máximo seguido y se recuperan con el tiempo', async () => {
    let clock = T0;
    const { preparer, data } = setup({ hold: true, now: () => clock });

    // De una en una: la segunda espera a que termine la primera.
    preparer.anticipate('a', paths('1'));
    await wait(400);
    preparer.anticipate('b', paths('2'));
    await wait(400);
    expect(data.keys()).toEqual(['podcast:1']);
    data.release();
    await wait(0);
    expect(data.keys()).toEqual(['podcast:1', 'podcast:2']);

    for (let i = 3; i <= 12; i++) {
      data.release();
      preparer.anticipate(String(i), paths(String(i)));
      await wait(400);
    }
    data.release();
    await wait(0);
    expect(data.calls).toHaveLength(8);

    // Lo que se pulsa con ratón o lápiz no cuenta: la vista lo pediría igual.
    preparer.intent(path('99'), 'press');
    await wait(0);
    expect(data.calls.at(-1)).toEqual({ key: 'podcast:99', mfe: 'mf-podcast', urgent: true });
    data.release();

    // Medio minuto después aún no hay hueco; al minuto, una más.
    clock += 30_000;
    preparer.anticipate('c', paths('30'));
    await wait(400);
    expect(data.calls).toHaveLength(9);
    clock += 30_000;
    preparer.anticipate('d', paths('60'));
    await wait(400);
    expect(data.keys().at(-1)).toBe('podcast:60');
  });

  it('Un toque en pantalla prepara su destino, pero cuenta como prefetch especulativo', async () => {
    const { preparer, data } = setup({ hold: true });

    preparer.intent(path('1'), 'touch');
    await wait(0);
    expect(data.calls).toEqual([{ key: 'podcast:1', mfe: 'mf-podcast', urgent: true }]);

    // Siete toques más agotan el máximo, aunque ninguno termine en abrir el podcast.
    for (let i = 2; i <= 9; i++) {
      preparer.intent(path(String(i)), 'touch');
      await wait(0);
    }
    expect(data.calls).toHaveLength(8);

    const saving = setup({ connection: () => ({ saveData: true }) });
    saving.preparer.intent(path('1'), 'touch');
    await wait(0);
    expect(saving.data.calls).toHaveLength(0);
  });

  it('Los prefetch desde el historial esperan un tiempo aleatorio', async () => {
    const model = emptyModel();
    for (let n = 0; n < 20; n++) learn(model, path('1'), '', T0);

    for (const [random, delay] of [
      [0, 1000],
      [0.75, 4000],
    ] as const) {
      const { preparer, data } = setup({ model, random: () => random });
      preparer.anticipate('', paths('1', '2'));
      await wait(delay - 1);
      expect(data.calls).toHaveLength(0);
      await wait(1);
      expect(data.keys()).toEqual(['podcast:1']);
    }
  });

  it('Cambiar la búsqueda o la vista cancela el prefetch pendiente', async () => {
    const { preparer, data } = setup();

    preparer.anticipate('8400000000017', paths('7'));
    await wait(200);
    preparer.anticipate('8', paths('7', '8', '9'));
    await wait(5000);
    expect(data.calls).toHaveLength(0);

    preparer.anticipate('8400000000017', paths('7'));
    preparer.intent(path('5'), 'focus');
    await wait(200);
    navigate(path('3'));
    await wait(5000);

    expect(data.calls).toHaveLength(0);
  });
});

describe('remote y datos', () => {
  it('Preparar una ruta descarga su remote y pide los datos que declara', async () => {
    const twoQueries: RemoteModule = {
      default: () => null,
      queries: ({ podcastId }) => [detail(podcastId ?? ''), detail('top')],
    };
    const load = vi.fn<PreparerOptions['load']>(() => Promise.resolve(twoQueries));
    const { preparer, data } = setup({ load });

    preparer.intent(path('7'), 'press');
    await wait(0);

    expect(load).toHaveBeenCalledExactlyOnceWith('mf_podcast', 'mf-podcast');
    expect(data.calls).toEqual([
      { key: 'podcast:7', mfe: 'mf-podcast', urgent: true },
      { key: 'podcast:top', mfe: 'mf-podcast', urgent: true },
    ]);
  });

  it('Un remote que no declara sus datos se prepara solo con su código', async () => {
    const load = vi.fn(() => Promise.resolve({ default: () => null } satisfies RemoteModule));
    const { preparer, data } = setup({ load });

    preparer.intent(path('7'), 'press');
    await wait(0);

    expect(load).toHaveBeenCalledTimes(1);
    expect(data.calls).toHaveLength(0);
  });

  it('Una preparación que falla no afecta a la vista actual', async () => {
    const load = vi
      .fn<PreparerOptions['load']>()
      .mockRejectedValueOnce(new Error('No se ha podido descargar el remote'))
      .mockResolvedValue(withQueries);
    const { preparer, data } = setup({ load });

    preparer.intent(path('7'), 'press');
    await wait(0);
    expect(data.calls).toHaveLength(0);

    // Lo siguiente se prepara con normalidad: el fallo no se queda guardado.
    preparer.intent(path('7'), 'press');
    await wait(0);
    expect(load).toHaveBeenCalledTimes(2);
    expect(data.keys()).toEqual(['podcast:7']);
  });

  it('al arrancar, lo caducado sale del dispositivo y lo vigente no se reescribe', () => {
    const old = emptyModel();
    learn(old, path('1'), 'disgr', T0 - 31 * 24 * 60 * 60 * 1000);
    const store = vi.fn();
    setup({ model: old, store });
    expect(store).toHaveBeenCalledExactlyOnceWith('{"d":[],"q":[]}');

    const recent = emptyModel();
    learn(recent, path('1'), 'disgr', T0);
    const untouched = vi.fn();
    setup({ model: recent, store: untouched });
    expect(untouched).not.toHaveBeenCalled();
  });

  it('una ruta que no se prepara no descarga nada', async () => {
    const { preparer, load } = setup();
    preparer.intent('/podcast/7/episode/1', 'press');
    preparer.intent('/', 'focus');
    await wait(1000);
    expect(load).not.toHaveBeenCalled();
  });
});
