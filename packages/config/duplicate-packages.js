// @ts-check
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const PLUGIN = 'IndiCastDuplicatePackages';
const NODE_MODULES = '/node_modules/';

/**
 * Paquete de node_modules al que pertenece un archivo.
 *
 * @param {string} resource
 * @returns {{ name: string; root: string } | undefined}
 */
function packageOf(resource) {
  const path = resource.replaceAll('\\', '/');
  const index = path.lastIndexOf(NODE_MODULES);
  if (index === -1) return undefined;
  const segments = path.slice(index + NODE_MODULES.length).split('/');
  const name = (segments[0]?.startsWith('@') ? segments.slice(0, 2) : segments.slice(0, 1)).join('/');
  return { name, root: path.slice(0, index + NODE_MODULES.length) + name };
}

/** @param {string} root */
function versionOf(root) {
  try {
    const { version } = /** @type {{ version?: string }} */ (
      JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    );
    return version ?? '¿?';
  } catch {
    return '¿?';
  }
}

/**
 * Hace fallar el build si un paquete entra en el bundle desde más de una ubicación,
 * sea con la misma versión o con otra (design.md, D6). Rsdoctor detecta lo mismo, pero
 * solo lo informa como aviso: no bloquea el build.
 */
export class DuplicatePackagesPlugin {
  /** @param {import('@rspack/core').Compiler} compiler */
  apply(compiler) {
    compiler.hooks.thisCompilation.tap(PLUGIN, (compilation) => {
      compilation.hooks.finishModules.tap(PLUGIN, (modules) => {
        /** @type {Map<string, Set<string>>} */
        const roots = new Map();
        for (const module of modules) {
          const resource = /** @type {{ resource?: string }} */ (module).resource;
          const pkg = resource ? packageOf(resource) : undefined;
          if (!pkg) continue;
          roots.set(pkg.name, (roots.get(pkg.name) ?? new Set()).add(pkg.root));
        }
        for (const [name, found] of roots) {
          if (found.size < 2) continue;
          const copies = [...found]
            .sort()
            .map((root) => `${versionOf(root)} en ${relative(compiler.context, root)}`)
            .join(', ');
          compilation.errors.push(
            new compiler.rspack.WebpackError(
              `Paquete duplicado en el bundle: ${name} (${copies}). Alinea las versiones o compártelo como singleton.`,
            ),
          );
        }
      });
    });
  }
}
