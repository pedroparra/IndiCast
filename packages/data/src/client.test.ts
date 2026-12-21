import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDataClient } from './client';
import {
  deferred,
  fakeFetch,
  HOUR,
  json,
  manualClock,
  manualResources,
  memoryStorage,
  topPodcasts,
} from './fakes';
import type { DataClient, DataClientOptions, Query } from './types';

const clients: DataClient[] = [];

/** Cliente con dependencias falsas: sin red real, sin `localStorage`, sin temporizadores del sistema. */
function client(options: DataClientOptions): DataClient {
  const created = createDataClient({
    storage: memoryStorage(),
    random: () => 0.5,
    isOnline: () => true,
    isVisible: () => true,
    events: new EventTarget(),
    ownOrigins: [],
    expose: false,
    observeResources: manualResources().observeResources,
    retries: 0,
    ...options,
  });
  clients.push(created);
  return created;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function named(key: string, size = 0): Query<string> {
  return {
    key,
    url: `https://itunes.example/${key}.json`,
    maxAge: HOUR,
    select: (raw) => String(raw) + 'x'.repeat(size),
  };
}

afterEach(() => {
  for (const c of clients.splice(0)) c.dispose();
});

describe('deduplicación', () => {
  it('Dos microfrontends que piden el mismo recurso a la vez generan una sola petición', async () => {
    const response = deferred<Response>();
    const { fetch, calls } = fakeFetch(() => response.promise);
    const data = client({ fetch });

    const fromCatalog = data.ensure(topPodcasts, 'mf-catalog');
    const fromPodcast = data.ensure(topPodcasts, 'mf-podcast');
    response.resolve(json({ names: ['Song Exploder', 'DISGRACELAND'] }));
    await Promise.all([fromCatalog, fromPodcast]);

    expect(calls).toHaveLength(1);
    expect(data.getState(topPodcasts.key).data).toEqual(['Song Exploder', 'DISGRACELAND']);
    // La segunda se registra al unirse; la primera, al terminar la petición.
    expect(data.records().map((r) => [r.mfe, r.source])).toEqual([
      ['mf-podcast', 'shared'],
      ['mf-catalog', 'network'],
    ]);
  });
});

describe('caché persistente', () => {
  it('Un recurso pedido hace menos de su antigüedad máxima se sirve sin red', async () => {
    const storage = memoryStorage();
    const clock = manualClock();
    const first = fakeFetch(() => json({ names: ['A'] }));
    await client({ fetch: first.fetch, storage, now: clock.now }).ensure(topPodcasts, 'mf-catalog');

    // Otra carga de la página, 23 horas después.
    clock.advance(23 * HOUR);
    const second = fakeFetch(() => json({ names: ['B'] }));
    const reloaded = client({ fetch: second.fetch, storage, now: clock.now });
    await reloaded.ensure(topPodcasts, 'mf-catalog');

    expect(second.calls).toHaveLength(0);
    expect(reloaded.getState(topPodcasts.key)).toMatchObject({ data: ['A'], stale: false });
    expect(reloaded.records().map((r) => r.source)).toEqual(['cache']);
  });

  it('Si el almacenamiento se llena, se descartan los recursos más antiguos', async () => {
    // Caben dos entradas de ~1.000 caracteres, no tres.
    const storage = memoryStorage(2600);
    const clock = manualClock();
    const { fetch } = fakeFetch((call) => json(call.url));
    const data = client({ fetch, storage, now: clock.now });

    for (const key of ['a', 'b', 'c']) {
      await data.ensure(named(key, 900), 'mf-catalog');
      clock.advance(1000);
    }

    const stored = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    expect(stored.sort()).toEqual(['indicast:data:v1:b', 'indicast:data:v1:c']);
    expect(data.getState('c').error).toBeUndefined();

    // Lo que no cabe ni solo se queda en memoria, sin que falle la petición.
    await data.ensure(named('enorme', 5000), 'mf-catalog');
    expect(data.getState('enorme')).toMatchObject({ error: undefined });
    expect(data.getState<string>('enorme').data).toHaveLength(
      5000 + 'https://itunes.example/enorme.json'.length,
    );
  });
});

describe('borrar los datos guardados', () => {
  it('Borrar los datos guardados obliga a pedirlos de nuevo', async () => {
    const storage = memoryStorage();
    storage.setItem('indicast:predict:v1', 'historial');
    const { fetch, calls } = fakeFetch(() => json({ names: ['A'] }));
    const data = client({ fetch, storage });
    await data.ensure(topPodcasts, 'mf-catalog');
    await data.ensure(named('a'), 'mf-podcast');
    expect(calls).toHaveLength(2);

    data.clear();

    const stored = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    expect(stored).toEqual(['indicast:predict:v1']);
    expect(data.getState(topPodcasts.key).data).toBeUndefined();
    await data.ensure(topPodcasts, 'mf-catalog');
    expect(calls).toHaveLength(3);
    // El registro de la sesión es diagnóstico: no se borra.
    expect(data.records().map((r) => r.source)).toEqual(['network', 'network', 'network']);
  });

  it('lo que está en pantalla se queda, pero caducado: la siguiente consulta sale a la red', async () => {
    const { fetch, calls } = fakeFetch(() => json({ names: ['A'] }));
    const data = client({ fetch });
    await data.ensure(topPodcasts, 'mf-catalog');
    const listener = vi.fn();
    data.subscribe(topPodcasts.key, listener);

    data.clear();

    expect(data.getState(topPodcasts.key)).toMatchObject({ data: ['A'], updatedAt: 0 });
    expect(listener).toHaveBeenCalled();
    await data.ensure(topPodcasts, 'mf-catalog');
    expect(calls).toHaveLength(2);
  });
});

describe('frescura', () => {
  it('Mientras se refresca un recurso caducado, se muestran los datos guardados', async () => {
    const storage = memoryStorage();
    const clock = manualClock();
    await client({
      fetch: fakeFetch(() => json({ names: ['Viejo'] })).fetch,
      storage,
      now: clock.now,
    }).ensure(topPodcasts, 'mf-catalog');

    clock.advance(25 * HOUR);
    const response = deferred<Response>();
    const data = client({ fetch: fakeFetch(() => response.promise).fetch, storage, now: clock.now });
    const done = data.ensure(topPodcasts, 'mf-catalog');

    expect(data.getState(topPodcasts.key)).toMatchObject({ data: ['Viejo'], stale: true, fetching: true });

    response.resolve(json({ names: ['Nuevo'] }));
    await done;
    expect(data.getState(topPodcasts.key)).toMatchObject({
      data: ['Nuevo'],
      stale: false,
      fetching: false,
      updatedAt: clock.now(),
    });
  });
});

describe('paso previo a la red', () => {
  it('cada petición pasa por «through» antes de salir, con su señal de cancelación', async () => {
    const { fetch, calls } = fakeFetch(() => json({ names: ['Uno'] }));
    const held: { send?: () => Promise<Response>; signal?: AbortSignal } = {};
    const release = deferred<undefined>();
    const c = client({
      fetch,
      through: (send, signal) => {
        Object.assign(held, { send, signal });
        return release.promise.then(send);
      },
    });

    const done = c.ensure(topPodcasts, 'mf-catalog');
    await settle();
    // Retenida: aún no ha salido.
    expect(calls).toHaveLength(0);
    expect(held.signal).toBeInstanceOf(AbortSignal);

    release.resolve(undefined);
    await done;
    expect(calls).toHaveLength(1);
    expect(c.getState(topPodcasts.key).data).toEqual(['Uno']);
  });
});

describe('sin conexión', () => {
  async function storedTwoDaysAgo() {
    const storage = memoryStorage();
    const clock = manualClock();
    await client({
      fetch: fakeFetch(() => json({ names: ['Guardado'] })).fetch,
      storage,
      now: clock.now,
    }).ensure(topPodcasts, 'mf-catalog');
    clock.advance(48 * HOUR);
    return { storage, clock };
  }

  it('Sin conexión se muestran los últimos datos guardados', async () => {
    const { storage, clock } = await storedTwoDaysAgo();
    const { fetch, calls } = fakeFetch(() => json({ names: ['Nuevo'] }));
    const offline = client({ fetch, storage, now: clock.now, isOnline: () => false });

    await offline.ensure(topPodcasts, 'mf-catalog');

    expect(calls).toHaveLength(0);
    expect(offline.getState(topPodcasts.key)).toMatchObject({
      data: ['Guardado'],
      stale: true,
      error: { kind: 'offline' },
    });
    expect(offline.records().map((r) => r.source)).toEqual(['stale']);

    // Con conexión, pero con la petición fallando: también los datos guardados.
    const failing = client({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      storage,
      now: clock.now,
    });
    await failing.ensure(topPodcasts, 'mf-catalog');
    expect(failing.getState(topPodcasts.key)).toMatchObject({
      data: ['Guardado'],
      stale: true,
      error: { kind: 'network' },
    });
  });

  it('Al recuperar la conexión o volver a la app se refrescan los recursos caducados en uso', async () => {
    const storage = memoryStorage();
    const clock = manualClock();
    const seed = client({ fetch: fakeFetch((call) => json(call.url)).fetch, storage, now: clock.now });
    const [expired, fresh, unused] = [named('caducado'), named('fresco'), named('sin-uso')];
    await seed.ensure(expired, 'mf-catalog');
    await seed.ensure(unused, 'mf-catalog');
    clock.advance(2 * HOUR);
    await seed.ensure(fresh, 'mf-catalog');

    let online = false;
    let visible = true;
    const events = new EventTarget();
    const { fetch, calls } = fakeFetch((call) => json(call.url), clock.now);
    const data = client({
      fetch,
      storage,
      now: clock.now,
      events,
      isOnline: () => online,
      isVisible: () => visible,
    });
    for (const query of [expired, fresh, unused]) await data.ensure(query, 'mf-catalog');
    data.subscribe(expired.key, () => undefined);
    data.subscribe(fresh.key, () => undefined);

    online = true;
    events.dispatchEvent(new Event('online'));
    await settle();
    expect(calls.map((c) => c.url)).toEqual([expired.url]);

    // Tres horas en el bolsillo: al volver, caduca también el que estaba fresco.
    visible = false;
    events.dispatchEvent(new Event('visibilitychange'));
    clock.advance(3 * HOUR);
    visible = true;
    events.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(calls.map((c) => c.url)).toEqual([expired.url, expired.url, fresh.url]);
  });

  it('Sin datos guardados ni conexión, el error se explica', async () => {
    let online = false;
    let status = 500;
    const { fetch } = fakeFetch(() =>
      status === 200 ? json({ names: ['A'] }) : new Response('', { status }),
    );
    const data = client({ fetch, isOnline: () => online });

    await data.ensure(topPodcasts, 'mf-catalog');
    expect(data.getState(topPodcasts.key)).toMatchObject({ data: undefined, error: { kind: 'offline' } });
    expect(data.getState(topPodcasts.key).error?.message).toMatch(/^Sin conexión/);

    online = true;
    await data.refresh(topPodcasts, 'mf-catalog');
    expect(data.getState(topPodcasts.key).error).toMatchObject({ kind: 'http', status: 500 });
    expect(data.getState(topPodcasts.key).error?.message).toContain('500');

    // Se puede reintentar.
    status = 200;
    await data.refresh(topPodcasts, 'mf-catalog');
    expect(data.getState(topPodcasts.key)).toMatchObject({ data: ['A'], error: undefined });
  });
});

describe('reintentos', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Responde `statuses` en orden y apunta en qué instante llegó cada intento. */
  function sequence(statuses: number[], headers: Record<string, string> = {}) {
    let i = 0;
    return fakeFetch(() => {
      const status = statuses[Math.min(i++, statuses.length - 1)] ?? 200;
      return status === 200 ? json({ names: ['A'] }) : new Response('', { status, headers });
    }, Date.now);
  }

  it('Un fallo transitorio se reintenta con espera creciente y aleatoria', async () => {
    vi.useFakeTimers();
    const waits = async (random: number) => {
      const { fetch, calls } = sequence([503, 503, 200]);
      const data = client({ fetch, retries: 2, random: () => random, now: Date.now });
      const done = data.ensure(topPodcasts, 'mf-catalog');
      await vi.runAllTimersAsync();
      await done;
      expect(data.getState(topPodcasts.key)).toMatchObject({ data: ['A'], error: undefined });
      expect(data.records().at(-1)).toMatchObject({ source: 'network', attempts: 3 });
      return calls.slice(1).map((call, i) => call.at - (calls[i]?.at ?? 0));
    };

    // Espera base de 500 ms que se dobla en cada intento, por un factor aleatorio entre 0,5 y 1.
    const [first = 0, second = 0] = await waits(0.5);
    expect([first, second]).toEqual([375, 750]);
    expect(second).toBeGreaterThan(first);
    // Otro dispositivo, con otro número aleatorio, espera otro tiempo.
    expect(await waits(0)).toEqual([250, 500]);
  });

  it('Un error del cliente no se reintenta', async () => {
    const { fetch, calls } = sequence([404]);
    const data = client({ fetch, retries: 2 });

    await data.ensure(topPodcasts, 'mf-catalog');

    expect(calls).toHaveLength(1);
    expect(data.getState(topPodcasts.key).error).toMatchObject({ kind: 'http', status: 404 });
  });

  it('respeta Retry-After y no reintenta si pide esperar demasiado', async () => {
    vi.useFakeTimers();
    const patient = sequence([429, 200], { 'retry-after': '3' });
    const data = client({ fetch: patient.fetch, retries: 2, now: Date.now });
    const done = data.ensure(topPodcasts, 'mf-catalog');
    await vi.runAllTimersAsync();
    await done;
    expect((patient.calls[1]?.at ?? 0) - (patient.calls[0]?.at ?? 0)).toBe(3000);

    const tooLong = sequence([503, 200], { 'retry-after': '120' });
    const other = client({ fetch: tooLong.fetch, retries: 2 });
    await other.ensure(topPodcasts, 'mf-catalog');
    expect(tooLong.calls).toHaveLength(1);
    expect(other.getState(topPodcasts.key).error).toMatchObject({ status: 503 });
  });

  it('corta un intento que no responde a tiempo', async () => {
    vi.useFakeTimers();
    const hanging = fakeFetch(
      (call) =>
        new Promise<Response>((_, reject) => {
          call.signal?.addEventListener('abort', () => {
            reject(new DOMException('Abortada', 'AbortError'));
          });
        }),
    );
    const data = client({ fetch: hanging.fetch, timeout: 10_000 });
    const done = data.ensure(topPodcasts, 'mf-catalog');
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(data.getState(topPodcasts.key).error).toMatchObject({ kind: 'timeout' });
  });
});

describe('revalidación', () => {
  it('Un recurso sin cambios se revalida sin volver a descargarlo', async () => {
    const storage = memoryStorage();
    const clock = manualClock();
    const own: Query<string[]> = { ...topPodcasts, url: 'https://api.indicast.example/top.json' };
    let selects = 0;
    const counted: Query<string[]> = { ...own, select: (raw) => (selects++, own.select(raw)) };
    const first = fakeFetch(() => json({ names: ['A'] }, { headers: { etag: '"v1"' } }));
    await client({
      fetch: first.fetch,
      storage,
      now: clock.now,
      ownOrigins: ['https://api.indicast.example'],
    }).ensure(counted, 'mf-catalog');

    clock.advance(25 * HOUR);
    const second = fakeFetch(() => new Response(null, { status: 304 }));
    const data = client({
      fetch: second.fetch,
      storage,
      now: clock.now,
      ownOrigins: ['https://api.indicast.example'],
    });
    await data.ensure(counted, 'mf-catalog');

    expect(second.calls[0]?.headers['if-none-match']).toBe('"v1"');
    expect(selects).toBe(1);
    expect(data.getState(own.key)).toMatchObject({ data: ['A'], stale: false, updatedAt: clock.now() });
    expect(data.records().at(-1)).toMatchObject({ source: 'network', status: 304 });
  });
});

describe('atribución', () => {
  it('Cada petición queda atribuida al microfrontend que la lanzó', async () => {
    const clock = manualClock();
    const { fetch } = fakeFetch((call) => json(call.url));
    const data = client({ fetch, now: clock.now });

    await data.ensure(named('top'), 'mf-catalog');
    await data.ensure(named('top'), 'mf-podcast');
    await data.ensure(named('detalle'), 'mf-podcast');

    expect(data.records()).toEqual([
      expect.objectContaining({ mfe: 'mf-catalog', key: 'top', url: named('top').url, source: 'network' }),
      expect.objectContaining({ mfe: 'mf-podcast', key: 'top', source: 'cache', duration: 0 }),
      expect.objectContaining({ mfe: 'mf-podcast', key: 'detalle', source: 'network' }),
    ]);
    expect(data.records()[0]?.id).toMatch(/\S{8,}/);
    expect(data.stats()).toEqual({
      'mf-catalog': { network: 1, cache: 0, shared: 0, stale: 0, error: 0, unattributed: 0 },
      'mf-podcast': { network: 1, cache: 1, shared: 0, stale: 0, error: 0, unattributed: 0 },
    });
  });

  it('La misma URL pedida con claves distintas se señala', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { fetch } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch });

    await data.ensure(topPodcasts, 'mf-catalog');
    await data.ensure({ ...topPodcasts, key: 'top-100' }, 'mf-podcast');
    await data.ensure({ ...topPodcasts, key: 'top-100' }, 'mf-podcast');

    expect(data.warnings()).toEqual([
      expect.objectContaining({
        url: topPodcasts.url,
        keys: ['top-podcasts', 'top-100'],
        mfes: ['mf-catalog', 'mf-podcast'],
      }),
    ]);
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0]?.[0])).toContain(topPodcasts.url);
    warn.mockRestore();
  });

  it('El registro de peticiones no crece sin límite', async () => {
    const { fetch } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch });
    await data.ensure(topPodcasts, 'mf-catalog');
    for (let i = 0; i < 250; i++) await data.ensure(topPodcasts, 'mf-catalog');

    expect(data.records()).toHaveLength(200);
    expect(data.records()[0]?.source).toBe('cache');
    expect(data.stats()['mf-catalog']).toMatchObject({ network: 1, cache: 250 });
  });

  it('Las peticiones a un backend propio llevan el microfrontend y un identificador', async () => {
    const { fetch, calls } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch, ownOrigins: ['https://api.indicast.example'] });
    const own = (key: string): Query<string[]> => ({
      ...topPodcasts,
      key,
      url: `https://api.indicast.example/${key}`,
    });

    await data.ensure(own('favorites-1'), 'mf-favorites');
    await data.ensure(own('favorites-2'), 'mf-favorites');
    await data.ensure(topPodcasts, 'mf-catalog');

    const [first, second, foreign] = calls;
    expect(first?.headers['x-indicast-mfe']).toBe('mf-favorites');
    expect(first?.headers['x-request-id']).toBe(data.records()[0]?.id);
    expect(second?.headers['x-request-id']).not.toBe(first?.headers['x-request-id']);
    expect(foreign?.headers).toEqual({});
  });
});

describe('peticiones fuera de la capa de datos', () => {
  it('registra como sin atribuir lo que no pidió el cliente, salvo lo excluido', async () => {
    const resources = manualResources();
    const { fetch } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch, observeResources: resources.observeResources });
    data.ignoreUnattributed(/sentry\.example/);

    await data.ensure(topPodcasts, 'mf-catalog');
    resources.emit(
      { name: topPodcasts.url, initiatorType: 'fetch' }, // la del cliente
      { name: topPodcasts.url, initiatorType: 'fetch' }, // la misma URL otra vez, por fuera
      { name: 'https://otra.example/datos.json', initiatorType: 'xmlhttprequest' },
      { name: 'https://sentry.example/envelope', initiatorType: 'fetch' },
      { name: 'https://cdn.example/remoteEntry.js', initiatorType: 'script' },
    );

    expect(
      data
        .records()
        .filter((r) => r.source === 'unattributed')
        .map((r) => r.url),
    ).toEqual([topPodcasts.url, 'https://otra.example/datos.json']);
    expect(data.stats()['sin atribuir']?.unattributed).toBe(2);
  });

  it('La capa de datos avisa de cada petición duplicada y de cada petición fuera de ella', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const resources = manualResources();
    const onWarning = vi.fn();
    const { fetch } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch, observeResources: resources.observeResources, onWarning });
    data.ignoreUnattributed(/sentry\.example/);

    await data.ensure(topPodcasts, 'mf-catalog');
    await data.ensure({ ...topPodcasts, key: 'top-100' }, 'mf-podcast');
    resources.emit(
      { name: topPodcasts.url, initiatorType: 'fetch' }, // la del cliente
      { name: 'https://otra.example/datos.json', initiatorType: 'fetch' },
      { name: 'https://sentry.example/envelope', initiatorType: 'fetch' },
    );

    // En el momento en que se detecta, no solo en el diagnóstico.
    expect(onWarning.mock.calls.map(([warning]: unknown[]) => warning)).toEqual([
      expect.objectContaining({
        url: topPodcasts.url,
        keys: ['top-podcasts', 'top-100'],
        mfes: ['mf-catalog', 'mf-podcast'],
      }),
      expect.objectContaining({ url: 'https://otra.example/datos.json', keys: [], mfes: [] }),
    ]);
    // `warnings()` sigue siendo solo de duplicados.
    expect(data.warnings()).toHaveLength(1);
    vi.restoreAllMocks();
  });
});

describe('peticiones fallidas y Resource Timing', () => {
  it('no confunde un intento fallido o abortado con una petición fuera de la capa', async () => {
    // Chromium deja entrada de Resource Timing también para los fallos de red y las
    // peticiones abortadas (estado 0): comprobado en Chromium el 2026-12-21.
    const resources = manualResources();
    const data = client({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      observeResources: resources.observeResources,
    });

    await data.ensure(topPodcasts, 'mf-catalog');
    resources.emit({ name: topPodcasts.url, initiatorType: 'fetch' });

    expect(data.records().map((r) => r.source)).toEqual(['error']);
  });
});

describe('memoria', () => {
  it('saca de memoria las claves sin uso por encima de 20 y las vuelve a leer del dispositivo', async () => {
    const storage = memoryStorage();
    const { fetch, calls } = fakeFetch((call) => json(call.url));
    const data = client({ fetch, storage });
    const queries = Array.from({ length: 22 }, (_, i) => named(`p${String(i)}`));
    for (const query of queries) {
      await data.ensure(query, 'mf-podcast');
      data.subscribe(query.key, () => undefined)();
    }

    const first = queries[0];
    if (!first) throw new Error('sin consultas');
    const read = vi.spyOn(storage, 'getItem');
    expect(data.getState(first.key).data).toBe(first.url);
    expect(read).toHaveBeenCalledWith(`indicast:data:v1:${first.key}`);
    expect(calls).toHaveLength(22);
  });
});

describe('prefetch', () => {
  const sized = (body: unknown, length?: number) =>
    json(body, length === undefined ? {} : { headers: { 'content-length': String(length) } });

  it('Un prefetch se pide con prioridad baja y queda marcado en el registro', async () => {
    const { fetch, calls } = fakeFetch((call) =>
      call.url.endsWith('top.json') ? sized({ names: ['A'] }, 1234) : sized(call.url),
    );
    const data = client({ fetch });

    await data.prefetch(topPodcasts, 'mf-podcast');
    await data.prefetch(named('urgente'), 'mf-podcast', { urgent: true });
    await data.ensure(named('vista'), 'mf-catalog');

    expect(calls.map((c) => c.priority)).toEqual(['low', undefined, undefined]);
    const [low, urgent, view] = data.records();
    expect(low).toMatchObject({ source: 'network', mfe: 'mf-podcast', key: topPodcasts.key, prefetch: true });
    // Con `Content-Length`, los bytes por la red. Sin él no se cuentan: medirlos copiaría el
    // cuerpo entero (unos 80 KB por lookup) en la memoria del móvil.
    expect(low?.bytes).toBe(1234);
    expect(urgent).toMatchObject({ prefetch: true });
    expect(urgent?.bytes).toBeUndefined();
    expect(view?.prefetch).toBeUndefined();
    expect(view?.bytes).toBeUndefined();
    expect(data.getState(topPodcasts.key).data).toEqual(['A']);
  });

  it('Un recurso fresco en caché no se vuelve a pedir al hacer prefetch', async () => {
    const slow = deferred<Response>();
    const { fetch, calls } = fakeFetch((call) =>
      call.url.endsWith('lento.json') ? slow.promise : json(call.url),
    );
    const data = client({ fetch });

    await data.ensure(named('fresco'), 'mf-catalog');
    await data.prefetch(named('fresco'), 'mf-podcast');
    const running = data.ensure(named('lento'), 'mf-catalog');
    await data.prefetch(named('lento'), 'mf-podcast');
    slow.resolve(json('lento'));
    await running;

    expect(calls.map((c) => c.url)).toEqual([named('fresco').url, named('lento').url]);
    expect(data.records().map((r) => r.source)).toEqual(['network', 'network']);
  });

  it('no hace prefetch sin conexión', async () => {
    const { fetch, calls } = fakeFetch(() => json({ names: [] }));
    const data = client({ fetch, isOnline: () => false });
    await data.prefetch(topPodcasts, 'mf-podcast');
    expect(calls).toHaveLength(0);
    expect(data.records()).toHaveLength(0);
  });

  it('Un prefetch fallido no reintenta ni muestra error', async () => {
    const { fetch, calls } = fakeFetch(() => new Response('', { status: 503 }));
    const data = client({ fetch, retries: 2, baseDelay: 1, maxDelay: 1 });

    await data.prefetch(topPodcasts, 'mf-podcast');

    expect(calls).toHaveLength(1);
    expect(data.getState(topPodcasts.key)).toMatchObject({
      error: undefined,
      fetching: false,
      data: undefined,
    });
    expect(data.records()[0]).toMatchObject({ source: 'error', prefetch: true, status: 503 });
  });

  it('Si un prefetch falla mientras una vista lo espera, la vista hace su petición normal', async () => {
    const first = deferred<Response>();
    let n = 0;
    const { fetch, calls } = fakeFetch(() => {
      n++;
      if (n === 1) return first.promise;
      return n === 2 ? new Response('', { status: 503 }) : json({ names: ['A'] });
    });
    const data = client({ fetch, retries: 1, baseDelay: 1, maxDelay: 1 });

    const prefetching = data.prefetch(topPodcasts, 'mf-podcast');
    data.subscribe(topPodcasts.key, () => undefined);
    const view = data.ensure(topPodcasts, 'mf-podcast');
    first.resolve(new Response('', { status: 503 }));
    await Promise.all([prefetching, view]);

    // El prefetch (sin reintentos) y la petición normal, que reintenta una vez.
    expect(calls.map((c) => c.priority)).toEqual(['low', undefined, undefined]);
    expect(data.getState(topPodcasts.key)).toMatchObject({ data: ['A'], error: undefined, fetching: false });
    expect(data.prefetchStats().hits).toBe(0);
  });

  it('Un prefetch no enciende el indicador de carga hasta que una vista lo espera', async () => {
    const slow = deferred<Response>();
    const { fetch } = fakeFetch(() => slow.promise);
    let active = 0;
    const data = client({
      fetch,
      onNetworkStart: () => {
        active++;
        return () => {
          active--;
        };
      },
    });

    const prefetching = data.prefetch(topPodcasts, 'mf-podcast');
    expect(active).toBe(0);
    const view = data.ensure(topPodcasts, 'mf-podcast');
    expect(active).toBe(1);
    slow.resolve(json({ names: ['A'] }));
    await Promise.all([prefetching, view]);
    expect(active).toBe(0);
  });

  it('Las métricas de prefetch cuentan aciertos, tiempo ahorrado y bytes sin usar', async () => {
    const clock = manualClock();
    const third = deferred<Response>();
    const { fetch } = fakeFetch((call) => {
      if (call.url.endsWith('a.json')) {
        clock.advance(300);
        return sized('a', 1000);
      }
      if (call.url.endsWith('b.json')) {
        clock.advance(200);
        return sized('b', 2000);
      }
      return third.promise;
    });
    const data = client({ fetch, now: clock.now, expose: true });

    await data.prefetch(named('a'), 'mf-podcast');
    await data.prefetch(named('b'), 'mf-podcast');
    await data.ensure(named('a'), 'mf-podcast');
    await data.ensure(named('a'), 'mf-podcast');
    expect(data.prefetchStats()).toEqual({
      requests: 2,
      hits: 1,
      savedMs: 300,
      bytes: 3000,
      unusedBytes: 2000,
    });

    // Una vista que se une a un prefetch en curso ahorra lo que ya llevaba esperando.
    const prefetching = data.prefetch(named('c'), 'mf-podcast');
    clock.advance(150);
    const view = data.ensure(named('c'), 'mf-podcast');
    third.resolve(sized('c', 500));
    await Promise.all([prefetching, view]);

    const stats = { requests: 3, hits: 2, savedMs: 450, bytes: 3500, unusedBytes: 2000 };
    expect(data.prefetchStats()).toEqual(stats);
    const diagnostics = Reflect.get(globalThis, '__INDICAST_DATA__') as { prefetch: () => unknown };
    expect(diagnostics.prefetch()).toEqual(stats);
    Reflect.deleteProperty(globalThis, '__INDICAST_DATA__');
  });
});
