/**
 * El envío de errores (add-error-monitoring, D1, D4 y D6). Llega en el chunk `lazy-monitoring`
 * con el primer evento: una sesión sin errores no lo descarga. Usa el cliente mínimo del SDK de
 * Sentry, sin sus integraciones globales: la cola del chunk inicial ya escucha los errores y
 * deduplica.
 */
import {
  BrowserClient,
  defaultStackParser,
  linkedErrorsIntegration,
  makeFetchTransport,
  Scope,
  type Breadcrumb,
  type BrowserOptions,
} from '@sentry/browser';
import type { MonitoringConfig, Sender, SenderDeps } from './monitor';

/** Peticiones de la capa de datos que viajan como migas. */
const DATA_CRUMBS = 20;

/** Sin búsqueda ni fragmento: lo que se busca en la app no sale del dispositivo. */
const bare = (url: string) => url.split(/[?#]/, 1)[0] ?? '';

interface Options {
  transport?: BrowserOptions['transport'];
  /** Contenedor → URL de su `remoteEntry.js`. Por defecto, `/remotes.config.js`. */
  remotes?: Readonly<Record<string, string>>;
}

export function start(
  { dsn, environment, release, sampleRate = 1 }: MonitoringConfig,
  { navigations, data }: SenderDeps,
  { transport = makeFetchTransport, remotes = window.__INDICAST_REMOTES__ ?? {} }: Options = {},
): Sender {
  // Carpeta de cada remote → nombre del MFE. El contenedor es el nombre con guiones bajos
  // (`mf_podcast` → `mf-podcast`), el mismo que usa la atribución de peticiones (D4).
  const bases = Object.entries(remotes).map(
    ([container, entry]) => [new URL('.', entry).href, container.replaceAll('_', '-')] as const,
  );
  const owner = (url = '') => bases.find(([base]) => url.startsWith(base))?.[1];

  // Los envíos al DSN no son datos de la app: sin esto, cada uno contaría como petición fuera de
  // la capa de datos, avisaría, y el aviso provocaría otro envío (D5). Va aquí y no en el chunk
  // inicial porque antes de que llegue este código no se envía nada.
  if (dsn)
    data?.ignoreUnattributed(new RegExp(`^${new URL(dsn).origin.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/`));

  const client = new BrowserClient({
    dsn,
    environment,
    release,
    sampleRate,
    // Nada de la persona ni de lo que busca: ni usuario, ni cookies, ni cabeceras, ni cuerpos,
    // ni parámetros de búsqueda (D6). En la v11 del SDK sustituye a `sendDefaultPii`.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // Sin informes de eventos descartados: cada bloqueo de pantalla del móvil sería una petición
    // más justo durante una avalancha (D5).
    sendClientReports: false,
    transport,
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration()],
  });
  const scope = new Scope();
  scope.setClient(client);
  client.init();

  // Un error global: el marco más reciente que sea de un remote. Un remote que usa mal un
  // componente compartido falla dentro de React, que sirve el shell (D4).
  scope.addEventProcessor((event) => {
    if (!event.tags?.mfe) {
      const frames = (event.exception?.values ?? []).flatMap((value) => value.stacktrace?.frames ?? []);
      let mfe: string | undefined;
      for (let i = frames.length - 1; i >= 0 && !mfe; i--) mfe = owner(frames[i]?.filename);
      event.tags = { ...event.tags, mfe: mfe ?? 'shell' };
    }
    event.tags.ruta = location.pathname;
    return event;
  });

  return {
    send({ error, level, mfe, mfes, context }) {
      const event = scope.clone();
      event.setLevel(level);
      const url = typeof context?.url === 'string' ? context.url : undefined;
      // Un aviso de petición fuera de la capa llega sin MFEs (`[]`): entonces decide la URL.
      const known = mfe ?? (mfes?.length ? mfes.join(' + ') : owner(url));
      if (known) event.setTag('mfe', known);
      if (context) event.setContext('detalle', { ...context, ...(url ? { url: bare(url) } : {}) });

      // Migas: navegaciones y peticiones de la capa de datos, en orden y sin búsquedas (D6).
      const crumbs: Breadcrumb[] = [
        ...navigations.map(({ path, at }) => ({
          category: 'navigation',
          message: path,
          timestamp: at / 1000,
        })),
        ...(data?.records() ?? []).slice(-DATA_CRUMBS).map((r) => ({
          category: 'data',
          message: `${r.source} ${r.key || bare(r.url)}`,
          level: r.source === 'error' ? ('error' as const) : ('info' as const),
          data: { mfe: r.mfe, status: r.status, duration: r.duration, url: bare(r.url) },
          timestamp: r.at / 1000,
        })),
      ].sort((a, b) => a.timestamp - b.timestamp);
      for (const crumb of crumbs) event.addBreadcrumb(crumb);

      if (typeof error === 'string') event.captureMessage(error, level);
      else event.captureException(error);
    },
  };
}
