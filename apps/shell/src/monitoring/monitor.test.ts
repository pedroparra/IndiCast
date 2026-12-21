import { createDataClient, type DataClientOptions, type Query, type ResourceEntry } from '@indicast/data';
import { navigate } from '@indicast/shell-api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// La cola no tiene `dispose` (no se paga en el arranque): los tests sueltan aquí su suscripción
// a las navegaciones para que no pase de un test a otro.
const { stops } = vi.hoisted(() => ({ stops: [] as (() => void)[] }));
vi.mock('@indicast/shell-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@indicast/shell-api')>();
  return {
    ...actual,
    onNavigate: (listener: Parameters<typeof actual.onNavigate>[0]) => {
      const stop = actual.onNavigate(listener);
      stops.push(stop);
      return stop;
    },
  };
});
import { createMonitor, type Report, type SenderDeps } from './monitor';

const DSN = 'https://clave@sentry.invalid/1';

/** El chunk diferido, falso: guarda lo que recibe y deja decidir cuándo llega. */
function fakeLoad() {
  const sent: Report[] = [];
  const started: SenderDeps[] = [];
  let arrive: () => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const load = vi.fn(
    () =>
      new Promise<{ start: (config: unknown, deps: SenderDeps) => { send: (report: Report) => void } }>(
        (resolve, reject) => {
          arrive = () => {
            resolve({
              start: (_config, deps) => {
                started.push(deps);
                return { send: (report) => sent.push(report) };
              },
            });
          };
          fail = reject;
        },
      ),
  );
  return {
    load,
    sent,
    started,
    arrive: async () => {
      arrive();
      await Promise.resolve();
      await Promise.resolve();
    },
    fail: async (error: Error) => {
      fail(error);
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

const errorEvent = (error: unknown) => new ErrorEvent('error', { error, message: String(error) });
const rejection = (reason: unknown) => Object.assign(new Event('unhandledrejection'), { reason });

let events: EventTarget;
let online = true;
const disposers: (() => void)[] = [];

function monitor(dsn: string | null = DSN, sender = fakeLoad()) {
  const created = createMonitor({
    config: dsn === null ? undefined : { dsn },
    load: sender.load,
    events,
    online: () => online,
  });
  return { ...created, ...sender };
}

beforeEach(() => {
  events = new EventTarget();
  online = true;
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  for (const stop of stops.splice(0)) stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cola de errores', () => {
  it('Un error de antes de que llegue el código de envío se envía al llegar', async () => {
    const m = monitor();
    const early = new Error('antes');
    events.dispatchEvent(errorEvent(early));
    events.dispatchEvent(rejection('promesa'));

    // Se pide el código de envío una sola vez, y hasta que llega no se pierde nada.
    expect(m.load).toHaveBeenCalledOnce();
    expect(m.sent).toEqual([]);

    await m.arrive();
    expect(m.sent).toEqual([
      { error: early, level: 'error' },
      { error: 'promesa', level: 'error' },
    ]);

    // Lo de después va directo.
    const late = new Error('después');
    events.dispatchEvent(errorEvent(late));
    expect(m.sent.at(-1)).toEqual({ error: late, level: 'error' });
    expect(m.load).toHaveBeenCalledOnce();
  });

  it('Sin destino configurado no se envía nada', () => {
    // Sin configuración o con el DSN vacío del archivo del repo.
    for (const dsn of [null, '']) {
      const m = monitor(dsn);
      events.dispatchEvent(errorEvent(new Error('sin destino')));
      m.report({ error: new Error('desde un remote'), level: 'error', mfe: 'mf-podcast' });
      expect(m.load).not.toHaveBeenCalled();
    }
  });

  it('si el código de envío no llega, lo intenta otra vez con el siguiente error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = monitor();
    events.dispatchEvent(errorEvent(new Error('uno')));
    await m.fail(new Error('chunk perdido'));
    expect(warn).toHaveBeenCalledOnce();

    events.dispatchEvent(errorEvent(new Error('dos')));
    expect(m.load).toHaveBeenCalledTimes(2);
    await m.arrive();
    expect(m.sent.map((r) => (r.error as Error).message)).toEqual(['uno', 'dos']);
  });
});

describe('límites', () => {
  it('Una avalancha de errores envía como mucho 10 eventos', async () => {
    const m = monitor();
    for (let i = 0; i < 50; i++) events.dispatchEvent(errorEvent(new Error(`error ${String(i)}`)));
    await m.arrive();
    events.dispatchEvent(errorEvent(new Error('uno más')));

    expect(m.sent).toHaveLength(10);
    expect((m.sent.at(-1)?.error as Error).message).toBe('error 9');
  });

  it('el mismo error seguido no cuenta dos veces', async () => {
    const m = monitor();
    const looping = new Error('en bucle');
    for (let i = 0; i < 5; i++) events.dispatchEvent(errorEvent(looping));
    events.dispatchEvent(errorEvent(new Error('otro')));
    events.dispatchEvent(errorEvent(looping));
    await m.arrive();

    expect(m.sent.map((r) => (r.error as Error).message)).toEqual(['en bucle', 'otro', 'en bucle']);
  });

  it('Sin conexión, los errores esperan a que vuelva', async () => {
    online = false;
    const m = monitor();
    events.dispatchEvent(errorEvent(new Error('sin red')));
    events.dispatchEvent(errorEvent(new Error('sigue sin red')));
    expect(m.load).not.toHaveBeenCalled();

    online = true;
    events.dispatchEvent(new Event('online'));
    expect(m.load).toHaveBeenCalledOnce();
    await m.arrive();
    expect(m.sent).toHaveLength(2);
  });
});

/** Fuente de Resource Timing manual, como la de los tests de la capa de datos. */
function resources() {
  let callback: (entries: readonly ResourceEntry[]) => void = () => undefined;
  const observeResources: NonNullable<DataClientOptions['observeResources']> = (cb) => {
    callback = cb;
    return () => undefined;
  };
  return {
    observeResources,
    emit: (...entries: ResourceEntry[]) => {
      callback(entries);
    },
  };
}

const top: Query<unknown> = {
  key: 'top-podcasts',
  url: 'https://itunes.example/top.json',
  maxAge: 1000,
  select: (raw) => raw,
};

function dataFor(m: ReturnType<typeof monitor>, source = resources()) {
  const data = createDataClient({
    fetch: () => Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } })),
    storage: null,
    expose: false,
    observeResources: source.observeResources,
    onWarning: m.warn,
  });
  m.watch(data);
  disposers.push(() => {
    data.dispose();
  });
  return { data, source };
}

describe('avisos de la capa de datos', () => {
  it('Una petición duplicada se envía como aviso con los MFEs que la lanzaron', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = monitor();
    const { data } = dataFor(m);

    await data.ensure(top, 'mf-catalog');
    await data.ensure({ ...top, key: 'top-100' }, 'mf-podcast');
    await m.arrive();

    expect(m.sent).toEqual([
      {
        error: expect.stringContaining(top.url) as unknown,
        level: 'warning',
        mfes: ['mf-catalog', 'mf-podcast'],
        context: { url: top.url, keys: ['top-podcasts', 'top-100'] },
      },
    ]);
  });
});

describe('migas', () => {
  it('guarda las 10 últimas navegaciones, sin la búsqueda', async () => {
    const m = monitor();
    for (let i = 1; i <= 12; i++) navigate(`/podcast/${String(i)}?q=secreto`);
    events.dispatchEvent(errorEvent(new Error('tras navegar')));
    await m.arrive();

    const navigations = m.started[0]?.navigations ?? [];
    expect(navigations.map((n) => n.path)).toEqual(
      Array.from({ length: 10 }, (_, i) => `/podcast/${String(i + 3)}`),
    );
  });
});
