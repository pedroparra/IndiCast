// @ts-check
/**
 * Dependencias compartidas como singleton entre el shell y los microfrontends.
 *
 * - El shell las provee y no las consume (slim-host-sharing): no tiene nada que elegir,
 *   porque su versión es la que hay. Así no carga el código que compara versiones.
 * - Los remotes las declaran con `import: false`: no empaquetan copia propia. Si el
 *   host no las provee, el remote falla en alto en vez de descargar un segundo React
 *   en silencio.
 */
/** @typedef {{ singleton: boolean; requiredVersion: string | false }} SharedConfig */

/** @type {SharedConfig} */
const REACT = { singleton: true, requiredVersion: '^19.0.0' };
/** @type {SharedConfig} */
const SHELL_API = { singleton: true, requiredVersion: false };

/** @type {Record<string, SharedConfig>} */
const SHARED = {
  react: REACT,
  'react/jsx-runtime': REACT,
  'react-dom': REACT,
  '@indicast/shell-api': SHELL_API,
};

/** En desarrollo el JSX se compila contra jsx-dev-runtime: también debe compartirse. */
/** @type {Record<string, SharedConfig>} */
const DEV_ONLY = { 'react/jsx-dev-runtime': REACT };

/**
 * Lo que comparte el shell: qué provee y con qué condiciones lo piden los remotes.
 *
 * @param {{ dev: boolean }} options
 * @returns {Record<string, SharedConfig>}
 */
export function hostShared({ dev }) {
  return dev ? { ...SHARED, ...DEV_ONLY } : { ...SHARED };
}

/**
 * Lo mismo, como lo recibe el `ProvideSharedPlugin` del shell: cada dependencia, en el share
 * scope por defecto y disponible desde el arranque (eager), porque el shell ya la carga al inicio.
 *
 * @param {{ dev: boolean }} options
 * @returns {Record<string, { shareKey: string; shareScope: string; eager: boolean }>}
 */
export function hostProvides({ dev }) {
  return Object.fromEntries(
    Object.keys(hostShared({ dev })).map((name) => [
      name,
      { shareKey: name, shareScope: 'default', eager: true },
    ]),
  );
}

/**
 * Lo que consumen los remotes, sin copia propia.
 *
 * @param {{ dev: boolean }} options
 * @returns {Record<string, SharedConfig & { import: false }>}
 */
export function remoteShared({ dev }) {
  return Object.fromEntries(
    Object.entries(hostShared({ dev })).map(([name, config]) => [name, { ...config, import: false }]),
  );
}

/** Marcas de texto que delatan una copia empaquetada de cada dependencia compartida. */
export const sharedMarkers = {
  react: '__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE',
  'react-dom': '__REACT_DEVTOOLS_GLOBAL_HOOK__',
  '@indicast/shell-api': 'IndiCastShellContext',
};

/**
 * Lo que solo puede venir del shell: las dependencias compartidas, el design system
 * (`@indicast/ui`, marca en cada componente) y el cliente de datos (`@indicast/data`, marca
 * del diagnóstico que publica en `globalThis`).
 */
export const providedByShell = {
  ...sharedMarkers,
  '@indicast/ui': '__INDICAST_UI__',
  '@indicast/data': '__INDICAST_DATA__',
  // Solo el shell inicializa la monitorización (add-error-monitoring, D9): el objeto global del SDK.
  '@sentry/browser': '__SENTRY__',
};

/**
 * Lo mismo para el CSS: un remote puede usar los tokens del design system
 * (`var(--ic-ink)`), pero no definirlos, porque eso es copiar los estilos que carga el shell.
 */
export const cssProvidedByShell = {
  '@indicast/ui/styles.css': '--ic-ink:',
};
