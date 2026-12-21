/**
 * Trazabilidad escenario ↔ test.
 *
 * Cada `#### Scenario: <título>` de las specs debe aparecer, con su título exacto,
 * como nombre de un test o en una anotación `# @scenario: <título>` de un workflow
 * de CI. Sin dependencias: Node 24 ejecuta este archivo quitando los tipos.
 *
 *   node scripts/spec-coverage.ts                 # specs principales
 *   node scripts/spec-coverage.ts --change <id>   # deltas de un cambio activo
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Scenario {
  title: string;
  spec: string;
}

export interface CoverageResult {
  scenarios: Scenario[];
  uncovered: Scenario[];
  duplicates: string[];
}

const SCENARIO_RE = /^####\s+Scenario:\s*(.+?)\s*$/gm;
const ANNOTATION_RE = /#\s*@scenario:\s*(.+?)\s*$/gm;
const TEST_FILE_RE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.turbo',
  'coverage',
  'openspec',
  'test-results',
  'playwright-report',
]);

function walk(dir: string, accept: (path: string) => boolean, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!IGNORED_DIRS.has(name)) walk(path, accept, out);
    } else if (accept(path)) {
      out.push(path);
    }
  }
  return out;
}

function specFiles(root: string, change?: string): string[] {
  const base = change ? join(root, 'openspec', 'changes', change, 'specs') : join(root, 'openspec', 'specs');
  const files: string[] = [];
  const visit = (dir: string) => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries.sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) visit(path);
      else if (name === 'spec.md') files.push(path);
    }
  };
  visit(base);
  return files;
}

function toPosix(path: string): string {
  return path.split(sep).join('/');
}

export function collectScenarios(root: string, change?: string): Scenario[] {
  return specFiles(root, change).flatMap((file) => {
    const spec = toPosix(relative(root, file));
    return [...readFileSync(file, 'utf8').matchAll(SCENARIO_RE)].map((m) => ({ title: m[1] ?? '', spec }));
  });
}

/** Textos donde un título cuenta como cubierto: tests y anotaciones de CI. */
function coverageSources(root: string): { tests: string[]; annotations: Set<string> } {
  const tests = walk(root, (p) => TEST_FILE_RE.test(p)).map((p) => readFileSync(p, 'utf8'));
  const annotations = new Set<string>();
  for (const file of walk(join(root, '.github', 'workflows'), (p) => /\.ya?ml$/.test(p))) {
    for (const m of readFileSync(file, 'utf8').matchAll(ANNOTATION_RE)) annotations.add(m[1] ?? '');
  }
  return { tests, annotations };
}

function isNamedInTest(title: string, source: string): boolean {
  return [`'${title}'`, `"${title}"`, `\`${title}\``].some((quoted) => source.includes(quoted));
}

export function checkCoverage({ root, change }: { root: string; change?: string }): CoverageResult {
  const scenarios = collectScenarios(root, change);
  const { tests, annotations } = coverageSources(root);

  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { title } of scenarios) {
    if (seen.has(title)) duplicates.add(title);
    seen.add(title);
  }

  const uncovered = scenarios.filter(
    ({ title }) => !annotations.has(title) && !tests.some((source) => isNamedInTest(title, source)),
  );

  return { scenarios, uncovered, duplicates: [...duplicates] };
}

function readFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

function main(args: string[]): number {
  const root = readFlag(args, '--root') ?? process.cwd();
  const change = readFlag(args, '--change');
  const { scenarios, uncovered, duplicates } = checkCoverage(change ? { root, change } : { root });
  const scope = change ? `cambio «${change}»` : 'specs principales';

  if (scenarios.length === 0) {
    console.log(`No hay escenarios en ${scope}.`);
    return 0;
  }
  for (const title of duplicates) console.error(`✗ Título de escenario duplicado: «${title}»`);
  for (const s of uncovered) console.error(`✗ Sin test: «${s.title}»  (${s.spec})`);

  const covered = scenarios.length - uncovered.length;
  const ok = uncovered.length === 0 && duplicates.length === 0;
  console.log(`${ok ? '✓' : '✗'} ${covered}/${scenarios.length} escenarios cubiertos en ${scope}.`);
  return ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
