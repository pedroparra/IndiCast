/** Tipos públicos de la capa de datos (design.md, D2, D5 y D8). */

/** Un recurso que se puede pedir. Dos consultas con la misma clave comparten petición y caché. */
export interface Query<T> {
  readonly key: string;
  readonly url: string;
  /** Antigüedad máxima de los datos, en ms. */
  readonly maxAge: number;
  /** Normaliza la respuesta JSON antes de guardarla. Si lanza, la respuesta no tiene el formato esperado. */
  readonly select: (raw: unknown) => T;
}

export type DataErrorKind = 'offline' | 'network' | 'timeout' | 'http' | 'format';

export interface DataError {
  readonly kind: DataErrorKind;
  /** Mensaje para mostrar en la interfaz, en español. */
  readonly message: string;
  /** Código HTTP, si el servidor respondió. */
  readonly status?: number;
}

export interface QueryState<T> {
  readonly data: T | undefined;
  /** Cuándo se obtuvieron los datos (ms desde la época). */
  readonly updatedAt: number | undefined;
  /** Hay una petición de red en curso. */
  readonly fetching: boolean;
  /** Los datos han superado su antigüedad máxima o no se han podido refrescar. */
  readonly stale: boolean;
  /** Último error; puede convivir con datos guardados. */
  readonly error: DataError | undefined;
}

/**
 * Cómo se resolvió una consulta: por la red, desde la caché, uniéndose a una petición en
 * curso, con datos guardados porque no hubo red, con error, o una petición que no pasó por
 * la capa de datos.
 */
export type RequestSource = 'network' | 'cache' | 'shared' | 'stale' | 'error' | 'unattributed';

export interface RequestRecord {
  /** También viaja como `X-Request-Id` a los backends propios. */
  readonly id: string;
  readonly at: number;
  readonly mfe: string;
  readonly key: string;
  readonly url: string;
  readonly source: RequestSource;
  readonly status?: number;
  /** ms */
  readonly duration: number;
  readonly attempts: number;
  /** Petición lanzada para una vista que aún no está abierta (add-search-prediction, D6). */
  readonly prefetch?: true;
  /** Bytes por la red, de `Content-Length`. Sin la cabecera no se cuentan. */
  readonly bytes?: number;
}

/** Métricas de prefetch de la sesión (add-search-prediction, D6). */
export interface PrefetchStats {
  /** Prefetch que salieron a la red. */
  readonly requests: number;
  /** Prefetch que después usó una vista, desde la caché o uniéndose a la petición en curso. */
  readonly hits: number;
  /** Espera que se ahorraron las vistas gracias a los prefetch, en ms. */
  readonly savedMs: number;
  readonly bytes: number;
  /** Bytes de prefetch que ninguna vista ha usado todavía. */
  readonly unusedBytes: number;
}

export type MfeStats = Record<RequestSource, number>;

export interface DataWarning {
  readonly at: number;
  readonly message: string;
  readonly url: string;
  readonly keys: readonly string[];
  readonly mfes: readonly string[];
}

/** Entrada mínima de Resource Timing que necesita la vigilancia de peticiones. */
export interface ResourceEntry {
  readonly name: string;
  readonly initiatorType: string;
}

export interface DataClientOptions {
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** `null` guarda solo en memoria. Por defecto, `localStorage`. */
  storage?: Storage | null;
  now?: () => number;
  random?: () => number;
  isOnline?: () => boolean;
  isVisible?: () => boolean;
  /** Recibe `online` y `visibilitychange`. Por defecto, `window`. */
  events?: EventTarget;
  /** Orígenes que reciben las cabeceras de atribución y peticiones condicionales. Por defecto, el propio. */
  ownOrigins?: readonly string[];
  retries?: number;
  baseDelay?: number;
  maxDelay?: number;
  /** Si `Retry-After` pide esperar más que esto (ms), no se reintenta. */
  maxRetryAfter?: number;
  /** Tiempo máximo por intento, en ms. */
  timeout?: number;
  /** Se llama al empezar cada petición de red; la función devuelta, al terminar. */
  onNetworkStart?: () => () => void;
  /**
   * Por aquí pasa cada petición justo antes de salir: recibe cómo hacerla y su señal de
   * cancelación, y decide cuándo hacerla. El shell lo usa para simular una red lenta o sin
   * conexión (add-network-simulation, D1).
   */
  through?: (send: () => Promise<Response>, signal: AbortSignal) => Promise<Response>;
  /**
   * Recibe cada aviso en cuanto se detecta: una URL pedida con dos claves (el mismo que guarda
   * `warnings()`) o una petición fuera de la capa de datos (sin claves ni MFEs). Lo usa la
   * monitorización del shell.
   */
  onWarning?: (warning: DataWarning) => void;
  /** Fuente de entradas de Resource Timing. Por defecto, un `PerformanceObserver`. */
  observeResources?: (callback: (entries: readonly ResourceEntry[]) => void) => () => void;
  /** Publica el diagnóstico en `globalThis.__INDICAST_DATA__`. Por defecto, sí. */
  expose?: boolean;
}

export interface DataClient {
  /** Pide el recurso si hace falta: sin red si está fresco, compartiendo si ya está en curso. */
  ensure<T>(query: Query<T>, mfe: string): Promise<void>;
  /** Fuerza una petición de red (por ejemplo, un botón «Actualizar»), sin duplicar la que esté en curso. */
  refresh<T>(query: Query<T>, mfe: string): Promise<void>;
  /**
   * Pide un recurso para una vista que aún no está abierta: con prioridad baja (salvo `urgent`),
   * sin reintentos, sin encender el indicador de carga y sin pedir lo que sigue fresco o en curso.
   */
  prefetch<T>(query: Query<T>, mfe: string, options?: { urgent?: boolean }): Promise<void>;
  prefetchStats(): PrefetchStats;
  getState<T>(key: string): QueryState<T>;
  subscribe(key: string, listener: () => void): () => void;
  records(): readonly RequestRecord[];
  stats(): Readonly<Record<string, MfeStats>>;
  warnings(): readonly DataWarning[];
  /** Excluye de la vigilancia URLs que salen por `fetch` sin ser datos (p. ej., el envío de errores). */
  ignoreUnattributed(pattern: RegExp): void;
  /**
   * Borra lo que guarda el cliente, en memoria y en el almacenamiento, y nada más: ni el registro de
   * peticiones ni las claves de otros. Lo que está en pantalla se queda, pero caducado.
   */
  clear(): void;
  dispose(): void;
}
