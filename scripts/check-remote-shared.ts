/**
 * Comprueba que ningún remote empaqueta su propia copia de lo que provee el shell: las
 * dependencias compartidas (add-foundation, D2 y D6) y el design system
 * (add-design-system, D4). Un remote es cualquier `apps/<nombre>/dist` con `remoteEntry.js`.
 * Busca en todo su JavaScript y su CSS la marca de texto de cada pieza.
 *
 *   node scripts/check-remote-shared.ts [--root <dir>]
 */
import { globSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cssProvidedByShell, providedByShell } from '@indicast/config/mf-shared';

export interface Violation {
  remote: string;
  file: string;
  dependency: string;
}

const toPosix = (p: string) => p.split(sep).join('/');

export function findBundledShared({ root }: { root: string }): {
  remotes: string[];
  violations: Violation[];
} {
  const remotes = globSync('apps/*/dist/remoteEntry.js', { cwd: root })
    .map((entry) => toPosix(entry).split('/')[1] ?? '')
    .sort();
  const violations: Violation[] = [];

  for (const remote of remotes) {
    const dist = join(root, 'apps', remote, 'dist');
    for (const file of globSync('**/*.{js,css}', { cwd: dist }).map(toPosix).sort()) {
      const code = readFileSync(join(dist, file), 'utf8');
      const markers = file.endsWith('.css') ? cssProvidedByShell : providedByShell;
      for (const [dependency, marker] of Object.entries(markers)) {
        if (code.includes(marker)) violations.push({ remote, file, dependency });
      }
    }
  }
  return { remotes, violations };
}

function main(args: string[]): number {
  const i = args.indexOf('--root');
  const root = (i === -1 ? undefined : args[i + 1]) ?? process.cwd();
  const { remotes, violations } = findBundledShared({ root });

  if (remotes.length === 0) {
    console.error('✗ No hay remotes compilados: ningún apps/*/dist/remoteEntry.js. ¿Falta el build?');
    return 1;
  }
  for (const v of violations) {
    console.error(
      `✗ ${v.remote}: ${v.file} contiene una copia de ${v.dependency}, que debería venir del shell.`,
    );
  }
  if (violations.length > 0) return 1;

  console.log(`✓ ${remotes.join(', ')}: sin copias de ${Object.keys(providedByShell).join(', ')}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
