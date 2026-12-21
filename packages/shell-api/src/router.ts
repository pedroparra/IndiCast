/**
 * Navegación del shell (add-podcast-views, D2 y D3): un router mínimo sobre la History API.
 *
 * Vive en `shell-api`, el singleton compartido, para que los remotes no empaqueten router y
 * vean siempre la misma ruta que el shell. Lo que se añada aquí debe ser aditivo: un remote
 * compilado contra una versión anterior tiene que seguir funcionando.
 */
import {
  createContext,
  createElement,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { PredictionContext } from './prediction';
import { ShellContext } from './shell';

type Kind = 'push' | 'replace' | 'pop';

export interface Snapshot {
  readonly path: string;
  readonly search: string;
}

/** Recibe cada navegación de la persona: el destino y de dónde venía. */
export type NavigationListener = (to: Snapshot, from: Snapshot) => void;

/**
 * Lo que guarda cada entrada del historial: de qué ruta se llegó a ella y, al salir, lo que hay
 * que restaurar al volver.
 */
interface Saved {
  /** Ruta, sin parámetros, de la entrada anterior: la que encuentra un enlace para volver (add-back-links, D2). */
  readonly from?: string | undefined;
  /** Scroll vertical. */
  readonly y?: number;
  /** `href` del enlace por el que se salió. */
  readonly href?: string | undefined;
  /** Su posición en pantalla: al volver, la página se recoloca respecto a él y no a una `y` fija. */
  readonly top?: number | undefined;
}

const listeners = new Set<() => void>();
const navigations = new Set<NavigationListener>();
let snapshot: Snapshot | undefined;
/**
 * Ruta cuya vista debe recibir el foco cuando pinte su título. La marca cada navegación de
 * la persona (no la carga inicial ni los `replace`), y la consume el primer `ViewTitle` de
 * esa ruta. Al ir atrás o adelante lleva lo guardado al salir: el foco vuelve al enlace que
 * se pulsó y la página, a donde estaba (D3).
 */
let focusPending: { path: string; restore?: Partial<Saved> | undefined } | undefined;
/** El `Link` que se está siguiendo: su `href` y su posición en pantalla. */
let leaving: { href: string; top: number } | undefined;
/** El `ViewTitle` montado: `focusViewTitle` lleva el foco a él. */
let currentTitle: HTMLElement | null = null;

function getSnapshot(): Snapshot {
  const { pathname, search } = location;
  if (snapshot?.path !== pathname || snapshot.search !== search) snapshot = { path: pathname, search };
  return snapshot;
}

function changed(kind: Kind): void {
  const before = snapshot?.path;
  const { path } = getSnapshot();
  if (kind !== 'replace' && path !== before) {
    // `history.state` solo lo escribe este router: es lo que `navigate` guardó al salir.
    focusPending = { path, restore: kind === 'pop' ? ((history.state as Saved | null) ?? {}) : undefined };
  }
  for (const listener of listeners) listener();
}

function onPop(): void {
  changed('pop');
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener('popstate', onPop);
    // La posición la restaura el router cuando la vista ya está pintada, no el navegador
    // sobre una página que aún muestra el aviso de carga.
    history.scrollRestoration = 'manual';
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('popstate', onPop);
  };
}

/** Cambia de vista sin recargar. Con `replace`, sin añadir una entrada al historial. */
export function navigate(to: string, { replace = false }: { replace?: boolean } = {}): void {
  const url = new URL(to, location.href);
  if (url.origin !== location.origin) {
    location.assign(url.href);
    return;
  }
  const from = getSnapshot();
  if (replace) {
    history.replaceState(history.state, '', url.href);
  } else {
    // Al salir, la entrada actual guarda dónde estaba la persona y por qué enlace se fue, sin
    // perder de dónde se llegó a ella. La nueva recuerda de qué ruta viene.
    const { from: back } = (history.state as Saved | null) ?? {};
    history.replaceState({ from: back, y: window.scrollY, ...leaving } satisfies Saved, '');
    history.pushState({ from: from.path } satisfies Saved, '', url.href);
  }
  leaving = undefined;
  changed(replace ? 'replace' : 'push');
  if (!replace) for (const listener of navigations) listener(getSnapshot(), from);
}

/**
 * Avisa de cada navegación de la persona (`push`): no de los `replace`, ni de atrás o adelante, ni
 * de la carga inicial. Con él aprende el predictor (add-search-prediction, D8).
 */
export function onNavigate(listener: NavigationListener): () => void {
  navigations.add(listener);
  return () => {
    navigations.delete(listener);
  };
}

/** Parámetros de la ruta casada (`podcastId`, `episodeId`…): los pone el shell. */
export const RouteContext = createContext<Readonly<Record<string, string>>>({});
RouteContext.displayName = 'IndiCastRoute';

export interface Route {
  readonly path: string;
  readonly query: URLSearchParams;
  readonly params: Readonly<Record<string, string>>;
}

export function useRoute(): Route {
  const { path, search } = useSyncExternalStore(subscribe, getSnapshot);
  const params = use(RouteContext);
  const query = useMemo(() => new URLSearchParams(search), [search]);
  return { path, query, params };
}

export type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string;
  replace?: boolean;
  /**
   * Enlace para volver (add-back-links, D1): si la entrada anterior es la ruta de `to`, vuelve
   * a ella por el historial, tal como se dejó; si no, navega a `to` sin salir de la app.
   */
  back?: boolean;
};

/**
 * Un `<a href>` de verdad: se puede abrir en otra pestaña, copiar o leer con lector de
 * pantalla. Solo intercepta el clic principal sin modificadores hacia el mismo origen.
 */
export function Link({ to, replace, back, onClick, onPointerDown, onFocus, ...rest }: LinkProps) {
  const prediction = use(PredictionContext);
  return createElement('a', {
    ...rest,
    href: to,
    // Intención: el shell puede preparar el destino antes de que se suelte el dedo o la tecla.
    onPointerDown(event: PointerEvent<HTMLAnchorElement>) {
      onPointerDown?.(event);
      prediction?.intent(to, event.pointerType === 'touch' ? 'touch' : 'press');
    },
    onFocus(event: FocusEvent<HTMLAnchorElement>) {
      onFocus?.(event);
      prediction?.intent(to, 'focus');
    },
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      onClick?.(event);
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (rest.target && rest.target !== '_self') ||
        rest.download !== undefined
      ) {
        return;
      }
      const url = new URL(to, location.href);
      if (url.origin !== location.origin) return;
      event.preventDefault();
      if (back && (history.state as Saved | null)?.from === url.pathname) {
        history.back();
        return;
      }
      leaving = { href: to, top: event.currentTarget.getBoundingClientRect().top };
      navigate(url.pathname + url.search + url.hash, { replace: Boolean(replace) });
    },
  });
}

/**
 * Título principal de una vista: pinta el `<h1>` y nombra la vista en el título del documento.
 * Tras una navegación de la persona recibe el foco, para que el teclado y el lector de
 * pantalla sigan al contenido nuevo. Al volver atrás, el foco va al enlace por el que se
 * salió, si sigue en la vista.
 */
export function ViewTitle({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const appName = use(ShellContext)?.appName ?? 'IndiCast';

  useEffect(() => {
    document.title = `${children} · ${appName}`;
  }, [children, appName]);

  // Antes de pintar: la vista aparece ya en su sitio, sin un salto desde arriba.
  useLayoutEffect(() => {
    const title = ref.current;
    const pending = focusPending;
    if (!title || pending?.path !== location.pathname) return;
    focusPending = undefined;
    const { y = 0, href, top = 0 } = pending.restore ?? {};
    window.scrollTo(0, y);
    // El enlace por el que se salió. Si sale más de una vez (al volver, una sección nueva puede
    // pintar otra copia más arriba), el que queda más cerca de donde estaba.
    const distance = (a: Element) => Math.abs(a.getBoundingClientRect().top - top);
    const back = href
      ? [...(title.closest('main') ?? document).querySelectorAll('a')]
          .filter((a) => a.getAttribute('href') === href)
          .sort((a, b) => distance(a) - distance(b))[0]
      : undefined;
    // Y se deja en el mismo sitio de la pantalla, aunque lo de encima haya cambiado de altura.
    const shift = back ? back.getBoundingClientRect().top - top : 0;
    if (shift) window.scrollTo(0, y + shift);
    (back ?? title).focus({ preventScroll: true });
  }, [children]);

  useLayoutEffect(() => {
    const title = ref.current;
    currentTitle = title;
    return () => {
      if (currentTitle === title) currentTitle = null;
      // Un título con el foco que desaparece («Cargando el podcast») se lo pasa al siguiente
      // de la misma ruta, en vez de dejarlo caer en <body>.
      if (title && document.activeElement === title) focusPending ??= { path: location.pathname };
    };
  }, []);

  return createElement('h1', { ref, tabIndex: -1, className: 'ic-view-title' }, children);
}

/** Lleva el foco al título de la vista, por ejemplo antes de que desaparezca un botón «Reintentar». */
export function focusViewTitle(): void {
  currentTitle?.focus();
}
