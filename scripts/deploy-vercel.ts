/**
 * Publica la app en Vercel, cada pieza en su proyecto y su URL, como en local cada una en su
 * puerto: así un remote se puede publicar (o volver atrás) sin tocar el shell. Primero los
 * remotes; después el shell, con un `remotes.config.js` que apunta a sus URLs de producción.
 *
 * Necesita el build (`pnpm build`) y la CLI de Vercel con la sesión iniciada (`vercel login`).
 * Cada proyecto se prepara en `.vercel-deploy/<proyecto>/`: con `--yes`, la CLI toma el nombre de
 * la carpeta como nombre del proyecto y guarda en ella su enlace (`.vercel/`) para la próxima vez.
 *
 *   pnpm deploy:vercel
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STAGE = join(ROOT, '.vercel-deploy');

/** Cada remote: su app, su proyecto en Vercel y su nombre en `__INDICAST_REMOTES__`. */
const REMOTES = [
  { app: 'mf-catalog', project: 'indicast-catalog', name: 'mf_catalog' },
  { app: 'mf-podcast', project: 'indicast-podcast', name: 'mf_podcast' },
  { app: 'mf-insights', project: 'indicast-insights', name: 'mf_insights' },
] as const;
const SHELL = { app: 'shell', project: 'indicast' } as const;

interface Header {
  readonly source: string;
  readonly headers: readonly { readonly key: string; readonly value: string }[];
}

interface VercelConfig {
  readonly headers: readonly Header[];
  readonly rewrites?: readonly { readonly source: string; readonly destination: string }[];
}

const header = (source: string, key: string, value: string): Header => ({
  source,
  headers: [{ key, value }],
});

/** El `vercel.json` de cada pieza. */
export function vercelConfig(kind: 'shell' | 'remote'): VercelConfig {
  // Lo que lleva hash en el nombre no cambia nunca.
  const immutable = header('/static/(.*)', 'Cache-Control', 'public, max-age=31536000, immutable');
  if (kind === 'remote') {
    return {
      headers: [
        // Para que `/rendimiento` mida desde el shell cuánto JavaScript ha descargado cada remote.
        header('/(.*)', 'Timing-Allow-Origin', '*'),
        // La entrada del remote cambia con cada publicación: siempre la última.
        header('/remoteEntry.js', 'Cache-Control', 'no-cache'),
        immutable,
      ],
    };
  }
  return {
    // Las rutas de la app (sin punto, como `/podcast/1/episode/2`) sirven su única página.
    rewrites: [{ source: '/((?!.*\\.).*)', destination: '/index.html' }],
    headers: [header('/(remotes|monitoring).config.js', 'Cache-Control', 'no-cache'), immutable],
  };
}

/** El `remotes.config.js` de producción: nombre del remote → su `remoteEntry.js`. */
export function remotesConfig(urls: Readonly<Record<string, string>>): string {
  const entries = Object.fromEntries(
    Object.entries(urls).map(([name, url]) => [name, `${url}/remoteEntry.js`]),
  );
  return [
    '// Remotes que carga el shell en producción: generado por scripts/deploy-vercel.ts.',
    `window.__INDICAST_REMOTES__ = ${JSON.stringify(entries, null, 2)};`,
    '',
  ].join('\n');
}

/** La URL estable del proyecto (`Aliased:`), no la de esa publicación, que cambia cada vez. */
export function productionUrl(output: string): string {
  const url = /Aliased: (https:\/\/\S+)/.exec(output)?.[1];
  if (!url) throw new Error(`La CLI de Vercel no ha dado la URL de producción:\n${output}`);
  return url;
}

/** Copia el build de una pieza a su carpeta de publicación, con su `vercel.json`. */
function stage(app: string, project: string, config: VercelConfig): string {
  const dist = join(ROOT, 'apps', app, 'dist');
  if (!existsSync(dist)) throw new Error(`Falta el build de ${app}: ejecuta pnpm build`);
  const dir = join(STAGE, project);
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    if (entry !== '.vercel') rmSync(join(dir, entry), { recursive: true, force: true });
  }
  cpSync(dist, dir, { recursive: true, filter: (path) => !path.endsWith('rsdoctor-report.html') });
  writeFileSync(join(dir, 'vercel.json'), `${JSON.stringify(config, null, 2)}\n`);
  return dir;
}

/** Publica una carpeta en producción y devuelve la URL estable de su proyecto. */
function publish(dir: string): string {
  // La CLI escribe el progreso y los alias en stderr; los dos se leen juntos.
  const output = execFileSync('sh', ['-c', 'vercel deploy --prod --yes 2>&1'], {
    cwd: dir,
    encoding: 'utf8',
  });
  return productionUrl(output);
}

function main(): void {
  const urls: Record<string, string> = {};
  for (const remote of REMOTES) {
    urls[remote.name] = publish(stage(remote.app, remote.project, vercelConfig('remote')));
    console.log(`${remote.app}: ${urls[remote.name] ?? ''}`);
  }
  const shell = stage(SHELL.app, SHELL.project, vercelConfig('shell'));
  writeFileSync(join(shell, 'remotes.config.js'), remotesConfig(urls));
  console.log(`shell: ${publish(shell)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
