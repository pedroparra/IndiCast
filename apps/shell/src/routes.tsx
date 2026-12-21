import { Link, RouteContext, useRoute, ViewTitle } from '@indicast/shell-api';
import { useMemo, type ReactNode } from 'react';
import type { RemoteModule } from './remotes/loader';
import { RemoteArea } from './remotes/RemoteArea';

/**
 * Rutas de la app (add-podcast-views, D1 y D2). Cada ruta, a su remote; las del mismo remote
 * comparten `RemoteArea`, que sigue montada al pasar de una a otra.
 */
interface AppRoute {
  readonly pattern: string;
  /** Contenedor de Module Federation (nombre en remotes.config.js). */
  readonly remote: string;
  /** Nombre del MFE en el registro de peticiones. */
  readonly name: string;
  /** Nombre del área para quien usa la app. */
  readonly label: string;
  /** Destino que la predicción puede preparar antes de abrirlo (add-search-prediction, D3). */
  readonly prepare?: true;
  /** Lo que se pinta mientras llega el remote; sin él, el aviso de carga (add-remote-loading-skeleton, D1). */
  readonly loading?: ReactNode;
}

/**
 * Huesos quietos: el brillo lo pone el esqueleto del catálogo al llegar. Si brillaran también
 * aquí, con red lenta se movería más de 5 s seguidos (WCAG 2.2.2).
 */
const still = { animation: 'none' };

/**
 * Mientras llega `mf-catalog`, el mismo armazón que pinta el catálogo al esperar sus datos: su
 * título, el hueco del buscador, su estado y sus filas de esqueleto, con sus clases. Al llegar el
 * remote, nada cambia de sitio (add-remote-loading-skeleton, D2).
 */
const catalogLoading = (
  <>
    <section className="ic-panel">
      <ViewTitle>Top 100 de podcasts de música</ViewTitle>
      {/* La forma del buscador, sin campo y atenuada: no parece que se pueda escribir hasta que llega. */}
      <div aria-hidden="true" inert style={{ opacity: 0.6 }}>
        <ic-search>
          <label>Buscar podcast</label>
          <div className="ic-field" />
        </ic-search>
      </div>
    </section>
    <div className="ic-meta">
      <p role="status">Cargando podcasts…</p>
    </div>
    <ol className="ic-list ic-skeleton" aria-busy="true" aria-hidden="true" inert>
      {Array.from({ length: 12 }, (_, i) => (
        <li key={i}>
          <div className="ic-row">
            <span className="ic-row__rank ic-bone" style={still} />
            <span className="ic-bone ic-bone--cover" style={still} />
            <span className="ic-row__text">
              <span className="ic-row__title ic-bone" style={still} />
              <span className="ic-row__subtitle ic-bone" style={still} />
            </span>
          </div>
        </li>
      ))}
    </ol>
  </>
);

const catalog = {
  remote: 'mf_catalog',
  name: 'mf-catalog',
  label: 'Catálogo',
  loading: catalogLoading,
} as const;
const podcast = { remote: 'mf_podcast', name: 'mf-podcast' } as const;
// Páginas de diagnóstico en su propio remote (add-insight-pages, D1).
const insights = { remote: 'mf_insights', name: 'mf-insights' } as const;

const routes: readonly AppRoute[] = [
  { pattern: '/', ...catalog },
  { pattern: '/podcast/:podcastId', ...podcast, label: 'Detalle del podcast', prepare: true },
  { pattern: '/podcast/:podcastId/episode/:episodeId', ...podcast, label: 'Detalle del episodio' },
  { pattern: '/rendimiento', ...insights, label: 'Rendimiento' },
];

const segments = (path: string) => path.split('/').filter(Boolean);

export function matchRoute(path: string): { route: AppRoute; params: Record<string, string> } | undefined {
  const parts = segments(path);
  for (const route of routes) {
    const pattern = segments(route.pattern);
    if (pattern.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = pattern.every((segment, i) => {
      const part = parts[i] ?? '';
      if (!segment.startsWith(':')) return segment === part;
      params[segment.slice(1)] = decodeURIComponent(part);
      return true;
    });
    if (matches) return { route, params };
  }
  return undefined;
}

/** Remote, MFE y parámetros de una ruta que se prepara; nada si la ruta no se prepara. */
export function preparedRoute(path: string) {
  const match = matchRoute(path);
  return match?.route.prepare
    ? { remote: match.route.remote, name: match.route.name, params: match.params }
    : undefined;
}

export function RoutedArea({ load }: { load: (remote: string) => Promise<RemoteModule> }) {
  const { path } = useRoute();
  const match = useMemo(() => matchRoute(path), [path]);
  if (!match) return <NotFound />;
  const { route, params } = match;
  return (
    <RouteContext value={params}>
      <RemoteArea
        key={route.name}
        name={route.name}
        label={route.label}
        loading={route.loading}
        load={() => load(route.remote)}
      />
    </RouteContext>
  );
}

function NotFound() {
  return (
    <section className="ic-panel">
      <ViewTitle>Página no encontrada</ViewTitle>
      <p>Esta dirección no corresponde a ninguna vista de IndiCast.</p>
      <p>
        <Link to="/" className="ic-button">
          Ir al inicio
        </Link>
      </p>
    </section>
  );
}
