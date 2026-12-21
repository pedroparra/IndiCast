/** Dobles para los tests de la capa de datos: almacenamiento con cuota, `fetch` controlable y reloj. */
import type { DataClientOptions, Query, ResourceEntry } from './types';

/** `Storage` en memoria. Con `quota`, lanza como el navegador si el total de caracteres la supera. */
export function memoryStorage(quota = Infinity): Storage {
  const items = new Map<string, string>();
  const used = () => [...items].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      const previous = items.get(key);
      items.set(key, value);
      if (used() > quota) {
        if (previous === undefined) items.delete(key);
        else items.set(key, previous);
        throw new DOMException('Se ha superado la cuota.', 'QuotaExceededError');
      }
    },
    removeItem: (key) => {
      items.delete(key);
    },
    clear: () => {
      items.clear();
    },
  };
}

interface FakeCall {
  url: string;
  headers: Record<string, string>;
  at: number;
  signal: AbortSignal | undefined;
  priority: RequestPriority | undefined;
}

type Responder = (call: FakeCall) => Response | Promise<Response>;

/** `fetch` que registra cada llamada y responde con lo que diga `respond`. */
export function fakeFetch(respond: Responder, clock: () => number = Date.now) {
  const calls: FakeCall[] = [];
  const fetch = (url: string, init: RequestInit): Promise<Response> => {
    const call: FakeCall = {
      url,
      headers: Object.fromEntries(new Headers(init.headers)),
      at: clock(),
      signal: init.signal ?? undefined,
      priority: init.priority,
    };
    calls.push(call);
    return Promise.resolve(respond(call));
  };
  return { fetch, calls };
}

export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), { status: 200, ...init, headers });
}

/** Promesa que se resuelve desde fuera. */
export function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Reloj manual. */
export function manualClock(start = Date.UTC(2026, 11, 21, 9, 0)) {
  let time = start;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

export const HOUR = 60 * 60 * 1000;

export const topPodcasts: Query<string[]> = {
  key: 'top-podcasts',
  url: 'https://itunes.example/top.json',
  maxAge: 24 * HOUR,
  select: (raw) => (raw as { names: string[] }).names,
};

/** Fuente de Resource Timing manual: `emit()` entrega entradas como lo haría el navegador. */
export function manualResources() {
  let callback: (entries: readonly ResourceEntry[]) => void = () => undefined;
  const observeResources: NonNullable<DataClientOptions['observeResources']> = (cb) => {
    callback = cb;
    return () => {
      callback = () => undefined;
    };
  };
  return {
    observeResources,
    emit: (...entries: ResourceEntry[]) => {
      callback(entries);
    },
  };
}
