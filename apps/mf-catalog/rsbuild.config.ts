import { remoteShared } from '@indicast/config/mf-shared';
import { qualityPlugins } from '@indicast/config/build-plugins';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

// Contenedor de Module Federation 1.0 de Rspack (design.md, D2): ~4 KB por remote.
export default defineConfig({
  plugins: [pluginReact()],
  source: { entry: { index: './src/index.ts' } },
  server: {
    port: 3001,
    // Sin esta cabecera, el navegador da tamaño cero a los scripts de otro origen y la página de
    // rendimiento no puede contar lo descargado (add-insight-pages, D5).
    headers: { 'Timing-Allow-Origin': '*' },
  },
  dev: {
    // Los chunks del remote se piden a su propio servidor, no al del shell.
    assetPrefix: 'auto',
    // Sin página propia, el HMR del remote no aporta nada. Además, su cliente se inyecta en la
    // entrada del contenedor y aplaza su arranque: el host recibiría un contenedor vacío.
    hmr: false,
    liveReload: false,
    browserLogs: false,
  },
  output: {
    assetPrefix: 'auto',
    // Lista los archivos de este build: los budgets ignoran los restos de otros.
    manifest: { prefix: false },
    overrideBrowserslist: ['baseline widely available'],
  },
  tools: {
    htmlPlugin: false,
    rspack: (_config, { appendPlugins, isDev, rspack }) => {
      appendPlugins([
        new rspack.container.ModuleFederationPluginV1({
          name: 'mf_catalog',
          filename: 'remoteEntry.js',
          exposes: { './App': './src/App.tsx' },
          shared: remoteShared({ dev: isDev }),
        }),
        ...qualityPlugins(),
      ]);
    },
  },
});
