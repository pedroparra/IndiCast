import { Link, RouteContext, useRoute, ViewTitle } from '@indicast/shell-api';
import { useMemo } from 'react';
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
}

const catalog = { remote: 'mf_catalog', name: 'mf-catalog', label: 'Catálogo' } as const;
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
      <RemoteArea key={route.name} name={route.name} label={route.label} load={() => load(route.remote)} />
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
