// @ts-check
import { RsdoctorRspackPlugin } from '@rsdoctor/rspack-plugin';
import { DuplicatePackagesPlugin } from './duplicate-packages.js';

/**
 * Plugins de Rspack comunes a todas las apps (design.md, D6):
 * - siempre, el bloqueo de paquetes duplicados;
 * - con BUNDLE_REPORT=1 (en CI), el informe estático de Rsdoctor en dist/.rsdoctor.
 *
 * Se usa BUNDLE_REPORT y no RSDOCTOR para que Rsbuild no registre Rsdoctor por su cuenta.
 */
export function qualityPlugins() {
  /** @type {import('@rspack/core').RspackPluginInstance[]} */
  const plugins = [new DuplicatePackagesPlugin()];
  if (process.env.BUNDLE_REPORT) {
    plugins.push(new RsdoctorRspackPlugin({ disableClientServer: true, output: { mode: 'brief' } }));
  }
  return plugins;
}
