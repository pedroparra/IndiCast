/**
 * Budgets de tamaño (design.md, D6).
 *
 * Lee `.size-limit.json`, mide en gzip con size-limit y `@size-limit/file` cada archivo
 * de cada budget, informa del tamaño y del margen, y falla si alguno se supera.
 *
 * Solo cuenta los archivos del build actual: si el `dist` de un archivo tiene
 * `manifest.json` (Rsbuild, `output.manifest`), descarta lo que no esté en su `allFiles`.
 * La caché de Turborepo restaura `dist` sin limpiarlo y pueden convivir dos builds.
 * Falla también si algún chunk diferido (`lazy-*`) de un build no lo cuenta ningún
 * budget: cada pieza diferida necesita el suyo (add-design-system, D9).
 * Con `--json <archivo>` deja además un informe para consumirlo después (CI, /rendimiento).
 *
 *   node scripts/size-report.ts [--root <dir>] [--json <archivo>]
 *
 * Unidades: 1 KB = 1024 bytes.
 */
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import filePlugin from '@size-limit/file';
import sizeLimit from 'size-limit';

interface BudgetConfig {
  name: string;
  path: string | string[];
  limit: string;
}

export interface BudgetResult {
  name: string;
  /** Bytes en gzip. */
  size: number;
  limit: number;
  margin: number;
  passed: boolean;
  files: { path: string; size: number }[];
  /** Patrones sin ningún archivo: normalmente, falta el build. */
  missing: string[];
}

const UNITS: Record<string, number> = { b: 1, kb: 1024, mb: 1024 * 1024 };

export function parseLimit(limit: string): number {
  const match = /^(\d+(?:[.,]\d+)?)\s*(B|KB|MB)$/i.exec(limit.trim());
  const unit = UNITS[match?.[2]?.toLowerCase() ?? ''];
  if (!match?.[1] || !unit) throw new Error(`Límite no válido: «${limit}». Usa B, KB o MB.`);
  return Math.round(Number(match[1].replace(',', '.')) * unit);
}

const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

export function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${decimal.format(bytes / 1024)} KB`;
}

const toPosix = (p: string) => p.split(sep).join('/');

const manifests = new Map<string, Set<string> | null>();

function readManifest(dist: string): Set<string> | null {
  try {
    const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8')) as { allFiles?: string[] };
    return new Set((manifest.allFiles ?? []).map((f) => f.replace(/^\/+/, '')));
  } catch {
    return null;
  }
}

/** Archivos del build actual según `<dist>/manifest.json`, o `null` si no hay manifiesto. */
function currentBuild(root: string, dist: string): Set<string> | null {
  const key = join(root, dist);
  if (!manifests.has(key)) manifests.set(key, readManifest(key));
  return manifests.get(key) ?? null;
}

function isFromCurrentBuild(root: string, file: string): boolean {
  const i = file.lastIndexOf('/dist/');
  if (i === -1) return true;
  const build = currentBuild(root, file.slice(0, i + '/dist'.length));
  return build === null || build.has(file.slice(i + '/dist/'.length));
}

function resolveFiles(root: string, patterns: string[]): { files: string[]; missing: string[] } {
  const include = patterns.filter((p) => !p.startsWith('!'));
  const exclude = new Set(
    patterns
      .filter((p) => p.startsWith('!'))
      .flatMap((p) => globSync(p.slice(1), { cwd: root }).map(toPosix)),
  );
  const missing: string[] = [];
  const files = new Set<string>();
  for (const pattern of include) {
    const matches = globSync(pattern, { cwd: root })
      .map(toPosix)
      .filter((p) => !exclude.has(p) && isFromCurrentBuild(root, p));
    if (matches.length === 0) missing.push(pattern);
    for (const match of matches) files.add(match);
  }
  return { files: [...files].sort(), missing };
}

async function gzipSizes(root: string, files: string[]): Promise<number[]> {
  if (files.length === 0) return [];
  // gzip: true es obligatorio: sin él, @size-limit/file mide brotli.
  const checks = files.map((file) => ({ files: [join(root, file)], gzip: true }));
  const results = (await sizeLimit([filePlugin], { checks })) as { size?: number }[];
  return results.map((r) => r.size ?? 0);
}

export async function checkBudgets({ root }: { root: string }): Promise<BudgetResult[]> {
  const budgets = JSON.parse(readFileSync(join(root, '.size-limit.json'), 'utf8')) as BudgetConfig[];
  return Promise.all(
    budgets.map(async (budget) => {
      const patterns = Array.isArray(budget.path) ? budget.path : [budget.path];
      const { files, missing } = resolveFiles(root, patterns);
      const sizes = await gzipSizes(root, files);
      const size = sizes.reduce((sum, s) => sum + s, 0);
      const limit = parseLimit(budget.limit);
      return {
        name: budget.name,
        size,
        limit,
        margin: limit - size,
        passed: missing.length === 0 && size <= limit,
        files: files.map((path, i) => ({ path, size: sizes[i] ?? 0 })),
        missing,
      };
    }),
  );
}

const LAZY = /(?:^|\/)lazy-[^/]*\.(?:js|css)$/;

/** Chunks diferidos (`lazy-*`) de los builds actuales de `apps/*` que no cuenta ningún budget. */
export function findUnbudgetedLazy(root: string, results: BudgetResult[]): string[] {
  const counted = new Set(results.flatMap((r) => r.files.map((f) => f.path)));
  const unbudgeted: string[] = [];
  for (const manifest of globSync('apps/*/dist/manifest.json', { cwd: root }).map(toPosix).sort()) {
    const dist = dirname(manifest);
    for (const file of currentBuild(root, dist) ?? []) {
      const path = `${dist}/${file}`;
      if (LAZY.test(file) && !counted.has(path)) unbudgeted.push(path);
    }
  }
  return unbudgeted.sort();
}

function readFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

async function main(args: string[]): Promise<number> {
  const root = readFlag(args, '--root') ?? process.cwd();
  const jsonPath = readFlag(args, '--json');
  const results = await checkBudgets({ root });
  const width = Math.max(...results.map((r) => r.name.length));

  console.log('Budgets de tamaño (gzip)');
  for (const r of results) {
    const name = r.name.padEnd(width);
    if (r.missing.length > 0) {
      console.error(`✗ ${name}  ningún archivo coincide con ${r.missing.join(', ')} (¿falta el build?)`);
    } else if (r.passed) {
      console.log(
        `✓ ${name}  ${formatBytes(r.size)} de ${formatBytes(r.limit)} · margen ${formatBytes(r.margin)}`,
      );
    } else {
      console.error(
        `✗ ${name}  ${formatBytes(r.size)} supera el límite de ${formatBytes(r.limit)} en ${formatBytes(-r.margin)}`,
      );
    }
  }

  const unbudgeted = findUnbudgetedLazy(root, results);
  for (const file of unbudgeted) {
    console.error(`✗ ${file} no tiene budget: cada chunk diferido necesita el suyo en .size-limit.json`);
  }

  if (jsonPath) {
    const target = resolve(root, jsonPath);
    mkdirSync(dirname(target), { recursive: true });
    const report = { generatedAt: new Date().toISOString(), compression: 'gzip', budgets: results };
    writeFileSync(target, JSON.stringify(report, null, 2) + '\n');
  }

  return results.every((r) => r.passed) && unbudgeted.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
