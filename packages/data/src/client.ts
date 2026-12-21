/**
 * Cliente de datos de IndiCast (design.md de add-data-layer). El shell crea uno y lo
 * comparte con todos los MFEs: deduplica, cachea en el dispositivo y atribuye cada petición.
 */
import type {
  DataClient,
  DataClientOptions,
  DataError,
  DataWarning,
  MfeStats,
  PrefetchStats,
  Query,
  QueryState,
  RequestRecord,
  RequestSource,
} from './types';

const PREFIX = 'indicast:data:v1:';
/** Entradas que conserva el registro de peticiones (D8). */
const LOG_SIZE = 200;
/** Claves sin suscriptores que se mantienen en memoria (D13). */
const IDLE_MAX = 20;
/** Quién figura en el registro cuando una petición no pasó por la capa de datos (D9). */
const UNATTRIBUTED = 'sin atribuir';
const DATA_INITIATORS = new Set(['fetch', 'xmlhttprequest', 'beacon']);

const EMPTY: QueryState<never> = {
  data: undefined,
  updatedAt: undefined,
  fetching: false,
  stale: false,
  error: undefined,
};

const ERRORS = {
  offline: { kind: 'offline', message: 'Sin conexión. Se volverá a intentar al recuperarla.' },
  network: { kind: 'network', message: 'No se ha podido conectar con el servidor.' },
  timeout: { kind: 'timeout', message: 'El servidor no ha respondido a tiempo.' },
  format: { kind: 'format', message: 'La respuesta del servidor no tiene el formato esperado.' },
} as const satisfies Record<string, DataError>;

const httpError = (status: number): DataError => ({
  kind: 'http',
  status,
  message: `El servidor ha respondido con un error (${String(status)}).`,
});

/** Fallo de un intento, con lo necesario para decidir si se reintenta. */
class Failure extends Error {
  constructor(
    readonly error: DataError,
    readonly retryAfter?: number,
  ) {
    super(error.message);
  }
}

interface Entry {
  state: QueryState<unknown>;
  listeners: Set<() => void>;
  query?: Query<unknown>;
  mfe?: string;
  etag?: string;
  /** Datos que trajo un prefetch y que ninguna vista ha usado aún (add-search-prediction, D6). */
  prefetched?: { bytes: number; duration: number };
}

/** Prefetch en curso. `saved` existe desde que una vista se une a él. */
interface Prefetching {
  started: number;
  saved?: number;
  done?: (() => void) | undefined;
}

/** Prefetch con prioridad baja o urgente (lo que se pulsa); sin modo, la petición de una vista. */
type Mode = 'low' | 'urgent';

/** Formato en el dispositivo. `t` va primero para leerlo sin parsear la entrada entera. */
interface Stored {
  t: number;
  e?: string;
  u: string;
  d: unknown;
}

interface Fetched {
  status: number;
  body?: unknown;
  bytes?: number;
  etag?: string;
  attempts: number;
}

const zero = (): MfeStats => ({ network: 0, cache: 0, shared: 0, stale: 0, error: 0, unattributed: 0 });

function uuid(): string {
  // `randomUUID` solo existe en contextos seguros (HTTPS o localhost).
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** `Retry-After` en ms: segundos o fecha HTTP. */
function retryAfter(response: Response, now: number): number | undefined {
  const header = response.headers.get('retry-after');
  if (!header) return undefined;
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : undefined;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** Peticiones del navegador vía Resource Timing, incluidas las anteriores (`buffered`). */
const performanceResources: NonNullable<DataClientOptions['observeResources']> = (callback) => {
  if (typeof PerformanceObserver === 'undefined') return () => undefined;
  const observer = new PerformanceObserver((list) => {
    callback(list.getEntries() as PerformanceResourceTiming[]);
  });
  try {
    observer.observe({ type: 'resource', buffered: true });
  } catch {
    return () => undefined;
  }
  return () => {
    observer.disconnect();
  };
};

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createDataClient(options: DataClientOptions = {}): DataClient {
  const {
    fetch: request = (url: string, init: RequestInit) => globalThis.fetch(url, init),
    storage = defaultStorage(),
    now = Date.now,
    random = Math.random,
    isOnline = () => globalThis.navigator.onLine,
    isVisible = () => globalThis.document.visibilityState !== 'hidden',
    ownOrigins = typeof location === 'undefined' ? [] : [location.origin],
    retries = 2,
    baseDelay = 500,
    maxDelay = 4000,
    maxRetryAfter = 10_000,
    timeout = 10_000,
    onNetworkStart,
    through = (send: () => Promise<Response>) => send(),
    onWarning,
    observeResources = performanceResources,
    expose = true,
  } = options;
  // Fuera del navegador (tests, SSR) no hay `window`.
  const events: EventTarget | undefined =
    options.events ?? (typeof window === 'undefined' ? undefined : window);
  const base = typeof location === 'undefined' ? 'http://localhost/' : location.href;
  const absolute = (url: string) => new URL(url, base).href;
  const isOwn = (url: string) => ownOrigins.includes(new URL(url, base).origin);

  const entries = new Map<string, Entry>();
  const inflight = new Map<string, Promise<void>>();
  const log: RequestRecord[] = [];
  const counts: Record<string, MfeStats> = {};
  const notes: DataWarning[] = [];
  /** Clave y MFE con que se pidió cada URL por primera vez, para avisar de claves distintas. */
  const urls = new Map<string, { key: string; mfe: string }>();
  const warned = new Set<string>();
  /** Peticiones del cliente cuya entrada de Resource Timing aún no ha llegado, por URL absoluta. */
  const expected = new Map<string, number>();
  const ignored: RegExp[] = [];
  /** Claves sin suscriptores, de la más antigua a la más reciente. */
  const idle = new Set<string>();
  const prefetching = new Map<string, Prefetching>();
  const totals = { requests: 0, hits: 0, savedMs: 0, bytes: 0 };

  // Persistencia (D4) ---------------------------------------------------------------------

  function read(key: string): Partial<Entry> {
    const raw = storage?.getItem(PREFIX + key);
    if (!raw) return {};
    try {
      const stored = JSON.parse(raw) as Stored;
      return {
        state: { ...EMPTY, data: stored.d, updatedAt: stored.t },
        ...(stored.e ? { etag: stored.e } : {}),
      };
    } catch {
      storage?.removeItem(PREFIX + key);
      return {};
    }
  }

  /** Borra la entrada guardada más antigua, salvo `except`. Devuelve si ha borrado alguna. */
  function evictOldest(except: string): boolean {
    if (!storage) return false;
    let oldest: { key: string; t: number } | undefined;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(PREFIX) || key === PREFIX + except) continue;
      const t = Number(/^\{"t":(\d+)/.exec(storage.getItem(key) ?? '')?.[1] ?? 0);
      if (!oldest || t < oldest.t) oldest = { key, t };
    }
    if (!oldest) return false;
    storage.removeItem(oldest.key);
    return true;
  }

  function persist(key: string, stored: Stored): void {
    if (!storage) return;
    // `t` primero: quien llama lo construye así y `evictOldest` lo lee sin parsear.
    const value = JSON.stringify(stored);
    for (;;) {
      try {
        storage.setItem(PREFIX + key, value);
        return;
      } catch {
        // Lleno: se hace sitio con lo más antiguo. Si no cabe ni solo, se queda en memoria.
        if (!evictOldest(key)) return;
      }
    }
  }

  // Estado y registro ---------------------------------------------------------------------

  function entry(key: string): Entry {
    let found = entries.get(key);
    if (!found) {
      found = { state: EMPTY, listeners: new Set(), ...read(key) };
      entries.set(key, found);
    }
    return found;
  }

  function update(key: string, patch: Partial<QueryState<unknown>>): void {
    const target = entry(key);
    target.state = { ...target.state, ...patch };
    for (const listener of target.listeners) listener();
  }

  function record(
    source: RequestSource,
    target: { key: string; url: string },
    mfe: string,
    extra: Partial<RequestRecord> = {},
  ): void {
    log.push({
      id: uuid(),
      at: now(),
      mfe,
      key: target.key,
      url: target.url,
      source,
      duration: 0,
      attempts: 0,
      ...extra,
    });
    if (log.length > LOG_SIZE) log.shift();
    (counts[mfe] ??= zero())[source]++;
  }

  const isExpired = (target: Entry, query: Query<unknown>) =>
    target.state.updatedAt === undefined || now() - target.state.updatedAt >= query.maxAge;

  // Red (D6, D7) --------------------------------------------------------------------------

  async function attempt(
    query: Query<unknown>,
    mfe: string,
    id: string,
    etag: string | undefined,
    low: boolean,
  ): Promise<Fetched> {
    const headers: Record<string, string> = {};
    // Atribución y peticiones condicionales solo a orígenes propios: hacia otro origen
    // obligarían a una petición CORS previa.
    if (isOwn(query.url)) {
      headers['X-IndiCast-MFE'] = mfe;
      headers['X-Request-Id'] = id;
      if (etag) headers['If-None-Match'] = etag;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeout);
    const url = absolute(query.url);
    expected.set(url, (expected.get(url) ?? 0) + 1);
    try {
      const response = await through(
        () =>
          request(query.url, {
            headers,
            signal: controller.signal,
            // Que el prefetch no compita con lo que la persona espera (add-search-prediction, D6).
            ...(low ? { priority: 'low' as const } : {}),
          }),
        controller.signal,
      );
      if (response.status === 304) return { status: 304, attempts: 1 };
      if (!response.ok) throw new Failure(httpError(response.status), retryAfter(response, now()));
      const tag = response.headers.get('etag');
      // Bytes por la red, de `Content-Length`: iTunes no envía `Timing-Allow-Origin` y Resource
      // Timing daría 0 en otro origen. Sin la cabecera no se cuentan.
      const bytes = Number(response.headers.get('content-length'));
      return {
        status: response.status,
        body: (await response.json()) as unknown,
        ...(bytes ? { bytes } : {}),
        ...(tag ? { etag: tag } : {}),
        attempts: 1,
      };
    } catch (error) {
      if (error instanceof Failure) throw error;
      if (error instanceof SyntaxError) throw new Failure(ERRORS.format);
      // No se descuenta de `expected`: Chromium deja entrada de Resource Timing también para
      // los fallos de red y las peticiones abortadas (estado 0).
      throw new Failure(controller.signal.aborted ? ERRORS.timeout : ERRORS.network);
    } finally {
      clearTimeout(timer);
    }
  }

  const retryable = ({ error }: Failure) =>
    error.kind === 'network' ||
    error.kind === 'timeout' ||
    (error.kind === 'http' && (error.status === 429 || (error.status ?? 0) >= 500));

  /** Espera exponencial con *jitter*: muchos clientes que vuelven a la vez no reintentan a la vez. */
  async function withRetries(
    query: Query<unknown>,
    mfe: string,
    id: string,
    etag: string | undefined,
    mode: Mode | undefined,
  ): Promise<Fetched> {
    // Un prefetch no reintenta: si el backend sufre, la predicción es lo primero que se recorta.
    const max = mode ? 0 : retries;
    for (let n = 0; ; n++) {
      try {
        return { ...(await attempt(query, mfe, id, etag, mode === 'low')), attempts: n + 1 };
      } catch (failure) {
        if (!(failure instanceof Failure) || !retryable(failure) || n >= max) throw failure;
        const backoff = Math.min(maxDelay, baseDelay * 2 ** n) * (0.5 + random() * 0.5);
        const wait = Math.max(backoff, failure.retryAfter ?? 0);
        if (wait > maxRetryAfter) throw failure;
        await sleep(wait);
        if (!isOnline()) throw new Failure(ERRORS.offline);
      }
    }
  }

  function load(query: Query<unknown>, mfe: string, mode?: Mode): Promise<void> {
    const key = query.key;
    const target = entry(key);
    const hasData = target.state.data !== undefined;

    if (!isOnline()) {
      update(key, { stale: hasData, error: ERRORS.offline });
      record(hasData ? 'stale' : 'error', query, mfe);
      return Promise.resolve();
    }

    const started = now();
    const id = uuid();
    let attempts = 1;
    update(key, { fetching: true, stale: hasData && isExpired(target, query) });
    // La barra de carga es para lo que una vista espera: un prefetch la enciende al unirse una.
    const pre: Prefetching | undefined = mode ? { started } : undefined;
    if (pre) prefetching.set(key, pre);
    const done = pre ? undefined : onNetworkStart?.();
    const marks = pre ? { prefetch: true as const } : {};

    const promise: Promise<void> = withRetries(query, mfe, id, hasData ? target.etag : undefined, mode)
      .then((fetched) => {
        attempts = fetched.attempts;
        const current = entry(key);
        // 304: lo guardado sigue valiendo y solo se renueva la fecha.
        let data = current.state.data;
        if (fetched.status !== 304) {
          try {
            data = query.select(fetched.body);
          } catch {
            throw new Failure(ERRORS.format);
          }
          if (fetched.etag) current.etag = fetched.etag;
          else delete current.etag;
        }
        const bytes = fetched.bytes ?? 0;
        // Si una vista se unió, el acierto ya está contado; si no, lo contará la que la use.
        if (pre && pre.saved === undefined) current.prefetched = { bytes, duration: now() - started };
        else delete current.prefetched;
        if (pre) totals.bytes += bytes;
        const t = now();
        persist(key, { t, u: query.url, d: data, ...(current.etag ? { e: current.etag } : {}) });
        update(key, { data, updatedAt: t, fetching: false, stale: false, error: undefined });
        record('network', query, mfe, {
          id,
          status: fetched.status,
          duration: now() - started,
          attempts,
          ...(fetched.bytes === undefined ? {} : { bytes }),
          ...marks,
        });
      })
      .catch((failure: unknown): Promise<void> | undefined => {
        const error: DataError = failure instanceof Failure ? failure.error : ERRORS.network;
        const stillHasData = entry(key).state.data !== undefined;
        record(stillHasData ? 'stale' : 'error', query, mfe, {
          id,
          ...(error.status ? { status: error.status } : {}),
          duration: now() - started,
          attempts,
          ...marks,
        });
        if (!pre) {
          update(key, { fetching: false, stale: stillHasData, error });
          return undefined;
        }
        const waiting = pre.saved !== undefined || entry(key).listeners.size > 0;
        if (pre.saved !== undefined) {
          // El acierto contado al unirse no llegó a serlo.
          totals.hits--;
          totals.savedMs -= pre.saved;
        }
        if (!waiting) {
          // Nadie la espera: el fallo no se ve y la próxima vista pedirá con normalidad.
          update(key, { fetching: false });
          return undefined;
        }
        // Una vista la espera: su petición normal, con reintentos y errores visibles.
        inflight.delete(key);
        return load(query, mfe);
      })
      .finally(() => {
        if (inflight.get(key) === promise) inflight.delete(key);
        if (pre && prefetching.get(key) === pre) prefetching.delete(key);
        done?.();
        pre?.done?.();
      });
    inflight.set(key, promise);
    if (pre) totals.requests++;
    return promise;
  }

  function remember(query: Query<unknown>, mfe: string): Entry {
    const target = entry(query.key);
    target.query = query;
    target.mfe = mfe;
    // La misma URL con otra clave no comparte petición ni caché: casi siempre es un error.
    const first = urls.get(query.url);
    if (!first) urls.set(query.url, { key: query.key, mfe });
    else if (first.key !== query.key && !warned.has(`${query.url} ${query.key}`)) {
      warned.add(`${query.url} ${query.key}`);
      const message = `La URL ${query.url} se pide con dos claves: «${first.key}» y «${query.key}».`;
      const note: DataWarning = {
        at: now(),
        message,
        url: query.url,
        keys: [first.key, query.key],
        mfes: [first.mfe, mfe],
      };
      notes.push(note);
      onWarning?.(note);
      console.warn(message);
    }
    return target;
  }

  // Refresco al recuperar la conexión o volver a la app (D5) ------------------------------

  function refreshExpiredInUse(): void {
    if (!isOnline() || !isVisible()) return;
    for (const [key, target] of entries) {
      const { query, mfe } = target;
      if (!query || !mfe || target.listeners.size === 0 || inflight.has(key)) continue;
      if (isExpired(target, query)) void load(query, mfe);
    }
  }
  events?.addEventListener('online', refreshExpiredInUse);
  events?.addEventListener('visibilitychange', refreshExpiredInUse);

  // Peticiones fuera de la capa de datos (D9) ---------------------------------------------

  const stopObserving = observeResources((resources) => {
    for (const resource of resources) {
      if (!DATA_INITIATORS.has(resource.initiatorType)) continue;
      const pending = expected.get(resource.name) ?? 0;
      if (pending > 1) expected.set(resource.name, pending - 1);
      else if (pending === 1) expected.delete(resource.name);
      else if (!ignored.some((pattern) => pattern.test(resource.name))) {
        record('unattributed', { key: '', url: resource.name }, UNATTRIBUTED);
        onWarning?.({
          at: now(),
          message: `La URL ${resource.name} se pide fuera de la capa de datos.`,
          url: resource.name,
          keys: [],
          mfes: [],
        });
      }
    }
  });

  /** Una vista se une a la petición en curso. Si es un prefetch, es un acierto. */
  function join(query: Query<unknown>, mfe: string): Promise<void> | undefined {
    const running = inflight.get(query.key);
    if (!running) return undefined;
    record('shared', query, mfe);
    const pre = prefetching.get(query.key);
    if (pre && pre.saved === undefined) {
      pre.saved = now() - pre.started;
      totals.hits++;
      totals.savedMs += pre.saved;
      pre.done = onNetworkStart?.();
    }
    return running;
  }

  function prefetchStats(): PrefetchStats {
    let unusedBytes = 0;
    for (const { prefetched } of entries.values()) unusedBytes += prefetched?.bytes ?? 0;
    return { ...totals, unusedBytes };
  }

  const client: DataClient = {
    ensure(query, mfe) {
      const target = remember(query, mfe);
      const running = join(query, mfe);
      if (running) return running;
      if (target.state.data !== undefined && !isExpired(target, query)) {
        record('cache', query, mfe);
        const used = target.prefetched;
        if (used) {
          totals.hits++;
          totals.savedMs += used.duration;
          delete target.prefetched;
        }
        return Promise.resolve();
      }
      return load(query, mfe);
    },
    prefetch(query, mfe, { urgent = false } = {}) {
      const target = remember(query, mfe);
      const fresh = target.state.data !== undefined && !isExpired(target, query);
      if (fresh || inflight.has(query.key) || !isOnline()) return Promise.resolve();
      return load(query, mfe, urgent ? 'urgent' : 'low');
    },
    prefetchStats,
    refresh(query, mfe) {
      remember(query, mfe);
      return join(query, mfe) ?? load(query, mfe);
    },
    getState: <T>(key: string) => entry(key).state as QueryState<T>,
    subscribe(key, listener) {
      const target = entry(key);
      target.listeners.add(listener);
      idle.delete(key);
      return () => {
        target.listeners.delete(listener);
        if (target.listeners.size > 0) return;
        // Memoria acotada (D13): lo que nadie muestra sale de memoria y sigue en el dispositivo.
        idle.delete(key);
        idle.add(key);
        for (const old of idle) {
          if (idle.size <= IDLE_MAX) break;
          idle.delete(old);
          if (!inflight.has(old)) entries.delete(old);
        }
      };
    },
    records: () => log,
    stats: () => counts,
    warnings: () => notes,
    ignoreUnattributed(pattern) {
      ignored.push(pattern);
    },
    clear() {
      // Primero se recogen las claves: borrar mientras se recorre cambia los índices.
      const saved = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage?.key(i));
      for (const key of saved) if (key?.startsWith(PREFIX)) storage?.removeItem(key);
      for (const [key, target] of entries) {
        if (target.listeners.size === 0) {
          entries.delete(key);
          idle.delete(key);
        } else {
          // Lo que está en pantalla se queda, caducado: la siguiente consulta sale a la red.
          update(key, { updatedAt: 0 });
        }
      }
    },
    dispose() {
      events?.removeEventListener('online', refreshExpiredInUse);
      events?.removeEventListener('visibilitychange', refreshExpiredInUse);
      stopObserving();
    },
  };

  // Diagnóstico desde la depuración remota de Chrome. El nombre es además la marca que busca
  // `check:shared` para detectar un remote con su propia copia del cliente (D8, D11).
  if (expose) {
    Reflect.set(globalThis, '__INDICAST_DATA__', {
      records: () => log,
      stats: () => counts,
      warnings: () => notes,
      prefetch: prefetchStats,
    });
  }
  return client;
}
