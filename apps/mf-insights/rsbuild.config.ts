import { remoteShared } from '@indicast/config/mf-shared';
import { qualityPlugins } from '@indicast/config/build-plugins';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { budgetsDefine } from './budgets.define';

// Remote de la página de rendimiento (add-insight-pages, D1): como los demás,
// un contenedor de Module Federation 1.0 de Rspack que se despliega por su lado.
export default defineConfig({
  plugins: [pluginReact()],
  source: { entry: { index: './src/index.ts' }, define: budgetsDefine },
  server: {
    port: 3004,
    // Sin esta cabecera, el navegador da tamaño cero a los scripts de otro origen y la página de
    // rendimiento no puede contar lo descargado (add-insight-pages, D5).
    headers: { 'Timing-Allow-Origin': '*' },
  },
  dev: {
    // Los chunks del remote se piden a su propio servidor, no al del shell.
    assetPrefix: 'auto',
    // Sin página propia, el HMR del remote no aporta nada y retrasaría su contenedor (ver mf-catalog).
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
          name: 'mf_insights',
          filename: 'remoteEntry.js',
          exposes: { './App': './src/App.tsx' },
          shared: remoteShared({ dev: isDev }),
        }),
        ...qualityPlugins(),
      ]);
    },
  },
});
