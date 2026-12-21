import { hostProvides } from '@indicast/config/mf-shared';
import { qualityPlugins } from '@indicast/config/build-plugins';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

// Host de Module Federation 1.0 de Rspack (add-foundation, D2) que solo provee lo compartido
// (slim-host-sharing, D1): los remotes los carga su propio cargador, sin el plugin.
export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: { index: './src/index.ts' },
    // Marcas de compilación del SDK de Sentry (add-error-monitoring, D10): sin depuración (avisos
    // por consola, validaciones), sin trazas y como build npm. Eliminan código del chunk diferido.
    define: { __SENTRY_DEBUG__: false, __SENTRY_TRACING__: false, __SENTRY_BROWSER_BUNDLE__: false },
  },
  server: { port: 3000 },
  html: { template: './index.html', title: 'IndiCast' },
  // Como `lib-react`: un chunk con nombre para shell-api. Sin él, Rspack emite dos copias
  // (la que se ofrece a los remotes y la de respaldo del propio shell); el navegador solo
  // descarga una, pero el budget contaba las dos (add-podcast-views, D2).
  // `splitChunks` y no `performance.chunkSplit`, obsoleto en Rsbuild 2: sin su `strategy`,
  // plugin-react dejaría de crear `lib-react` y React se partiría en varios chunks.
  splitChunks: {
    cacheGroups: {
      'lib-shell-api': {
        name: 'lib-shell-api',
        test: /[\\/]packages[\\/]shell-api[\\/]/,
        chunks: 'all',
        enforce: true,
      },
      // El SDK de Sentry, dentro de su chunk diferido y no en un chunk de proveedores aparte: así
      // lo cuenta su budget y no el inicial (add-error-monitoring, D10).
      'lazy-monitoring': {
        name: 'lazy-monitoring',
        test: /[\\/]node_modules[\\/]@sentry[\\/]/,
        chunks: 'async',
        enforce: true,
      },
    },
  },
  output: {
    // Lista los archivos de este build: los budgets ignoran los restos de otros.
    manifest: { prefix: false },
    overrideBrowserslist: ['baseline widely available'],
  },
  tools: {
    // `?inline` (la barra del reproductor, add-persistent-player, D3) sin css-loader: Lightning CSS
    // sigue minificando y el chunk recibe el texto tal cual, sin el runtime de css-loader (409 B gzip
    // medidos). A cambio, ese CSS no resuelve `url()` ni `@import`: no los uses en él.
    bundlerChain: (chain, { CHAIN_ID }) => {
      const inline = chain.module.rule(CHAIN_ID.RULE.CSS).oneOf(CHAIN_ID.ONE_OF.CSS_INLINE);
      inline.uses.delete(CHAIN_ID.USE.CSS);
      inline.type('asset/source');
    },
    rspack: (_config, { appendPlugins, isDev, rspack }) => {
      appendPlugins([
        new rspack.sharing.ProvideSharedPlugin({ provides: hostProvides({ dev: isDev }) }),
        ...qualityPlugins(),
      ]);
    },
  },
});
