/**
 * Comprueba que ningún remote empaqueta su propia copia de lo que provee el shell: las
 * dependencias compartidas (add-foundation, D2 y D6) y el design system
 * (add-design-system, D4). Un remote es cualquier `apps/<nombre>/dist` con `remoteEntry.js`.
 * Busca en todo su JavaScript y su CSS la marca de texto de cada pieza.
 *
 * Comprueba también que el shell provee lo compartido sin consumirlo (slim-host-sharing): su
 * entrada lo registra en el share scope sin el código que elige versiones, y su HTML pide React
 * y el contrato del shell a la vez que la entrada.
 *
 *   node scripts/check-remote-shared.ts [--root <dir>]
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cssProvidedByShell, hostShared, providedByShell } from '@indicast/config/mf-shared';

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

/** Rastro de los datos con que el runtime de consumo elige versión: el host no los necesita. */
const CONSUME_MARKER = 'requiredVersion';
/** Chunks que el HTML del shell debe pedir junto a la entrada, sin esperar a que esta los pida. */
const PARALLEL_CHUNKS = ['lib-react', 'lib-shell-api'];

export function findHostSharingIssues({ root }: { root: string }): string[] {
  const dist = join(root, 'apps', 'shell', 'dist');
  const html = join(dist, 'index.html');
  if (!existsSync(html)) return ['no hay build del shell: falta apps/shell/dist/index.html'];
  const issues: string[] = [];
  const entry = globSync('static/js/index.*.js', { cwd: dist })
    .map((file) => readFileSync(join(dist, file), 'utf8'))
    .join('\n');
  if (entry.includes(CONSUME_MARKER)) {
    issues.push(
      `la entrada del shell incluye el código para consumir dependencias compartidas (${CONSUME_MARKER})`,
    );
  }
  for (const name of Object.keys(hostShared({ dev: false }))) {
    if (!entry.includes(`name:"${name}"`)) issues.push(`el shell no registra «${name}» en el share scope`);
  }
  const page = readFileSync(html, 'utf8');
  for (const chunk of PARALLEL_CHUNKS) {
    if (!new RegExp(`<script[^>]+src="[^"]*/${chunk}\\.[^"]*\\.js"`).test(page)) {
      issues.push(`el HTML del shell no pide ${chunk} a la vez que la entrada`);
    }
  }
  return issues;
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
  const host = findHostSharingIssues({ root });
  for (const issue of host) console.error(`✗ shell: ${issue}.`);
  if (violations.length > 0 || host.length > 0) return 1;

  console.log(`✓ ${remotes.join(', ')}: sin copias de ${Object.keys(providedByShell).join(', ')}.`);
  console.log('✓ shell: provee lo compartido sin el código para consumirlo, y lo pide desde el HTML.');
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
