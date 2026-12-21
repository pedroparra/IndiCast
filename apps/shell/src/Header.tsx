import { Link, useRoute } from '@indicast/shell-api';
import { useSyncExternalStore } from 'react';
import { useIsLoading } from './loading';
import { networkMode, subscribeNetwork } from './network';

/** Secciones de la app (add-insight-pages, D2). */
const sections = [
  ['/', 'Catálogo'],
  ['/rendimiento', 'Rendimiento'],
] as const;

/**
 * La página abierta lleva `aria-current="page"`. En el detalle de un podcast o de un episodio,
 * Catálogo lleva `aria-current="true"`: no es la página abierta, pero es la sección en la que se está.
 */
function current(path: string, to: string): 'page' | 'true' | undefined {
  if (path === to) return 'page';
  return to === '/' && path.startsWith('/podcast/') ? 'true' : undefined;
}

/**
 * Cabecera del shell (add-design-system, D10): marca, estado de la red (también el de la red
 * simulada, add-network-simulation D5) y barra de carga. Debajo,
 * la navegación entre secciones, fuera de la cabecera fija: a 360 px no cabe en ella.
 */
export function Header() {
  const loading = useIsLoading();
  const { path } = useRoute();
  const mode = useSyncExternalStore(subscribeNetwork, networkMode);
  return (
    <>
      <header className="ic-header">
        <Link className="ic-header__brand" to="/" aria-label="IndiCast: inicio">
          INDICAST
        </Link>
        <div className="ic-header__end">
          <ic-network-status simulated={mode === 'normal' ? undefined : mode} />
        </div>
        {loading && <div className="ic-progress" data-active="" role="progressbar" aria-label="Cargando" />}
      </header>
      <nav className="ic-nav" aria-label="Secciones">
        <ul>
          {sections.map(([to, label]) => (
            <li key={to}>
              <Link to={to} aria-current={current(path, to)}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
