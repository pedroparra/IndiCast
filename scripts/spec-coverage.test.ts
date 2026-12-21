import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkCoverage } from './spec-coverage.ts';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'spec-coverage.ts');

let roots: string[] = [];

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'spec-coverage-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

function spec(...titles: string[]): string {
  return [
    '# demo',
    '',
    '## Requirements',
    '',
    '### Requirement: Demo',
    'El sistema SHALL hacer algo.',
    '',
    ...titles.flatMap((title) => [`#### Scenario: ${title}`, '- **WHEN** algo', '- **THEN** otra cosa', '']),
  ].join('\n');
}

function runCli(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots = [];
});

describe('spec-coverage', () => {
  it('Un escenario sin test bloquea el cambio', () => {
    const root = repo({
      'openspec/specs/demo/spec.md': spec('Escenario cubierto por test', 'Escenario sin test'),
      'src/demo.test.ts': "it('Escenario cubierto por test', () => {});\n",
    });

    const result = checkCoverage({ root });
    expect(result.uncovered).toEqual([{ title: 'Escenario sin test', spec: 'openspec/specs/demo/spec.md' }]);

    const cli = runCli(root);
    expect(cli.status).toBe(1);
    expect(cli.stdout + cli.stderr).toContain('Escenario sin test');
    expect(cli.stdout + cli.stderr).toContain('openspec/specs/demo/spec.md');
  });

  it('Un paso de CI anotado cubre un escenario', () => {
    const root = repo({
      'openspec/specs/demo/spec.md': spec('Escenario cubierto en CI'),
      '.github/workflows/ci.yml': [
        'jobs:',
        '  checks:',
        '    steps:',
        '      # @scenario: Escenario cubierto en CI',
        '      - run: pnpm typecheck',
        '',
      ].join('\n'),
    });

    expect(checkCoverage({ root }).uncovered).toEqual([]);
    expect(runCli(root).status).toBe(0);
  });

  it('Comprobar la cobertura de un cambio antes de archivarlo', () => {
    const root = repo({
      'openspec/specs/demo/spec.md': spec('Escenario principal sin test'),
      'openspec/changes/nuevo-cambio/specs/otra/spec.md': spec(
        'Escenario del cambio cubierto',
        'Escenario del cambio pendiente',
      ),
      'src/cambio.test.ts': 'test("Escenario del cambio cubierto", () => {});\n',
    });

    const result = checkCoverage({ root, change: 'nuevo-cambio' });
    expect(result.scenarios.map((s) => s.title)).toEqual([
      'Escenario del cambio cubierto',
      'Escenario del cambio pendiente',
    ]);
    expect(result.uncovered.map((s) => s.title)).toEqual(['Escenario del cambio pendiente']);

    const cli = runCli(root, '--change', 'nuevo-cambio');
    expect(cli.status).toBe(1);
    expect(cli.stdout + cli.stderr).toContain('Escenario del cambio pendiente');
    expect(cli.stdout + cli.stderr).not.toContain('Escenario principal sin test');
  });

  it('rechaza títulos de escenario duplicados', () => {
    const root = repo({
      'openspec/specs/a/spec.md': spec('Título repetido'),
      'openspec/specs/b/spec.md': spec('Título repetido'),
      'src/a.test.ts': "it('Título repetido', () => {});\n",
    });

    expect(checkCoverage({ root }).duplicates).toEqual(['Título repetido']);
    expect(runCli(root).status).toBe(1);
  });

  it('solo cuenta el título exacto, no uno que lo contiene', () => {
    const root = repo({
      'openspec/specs/demo/spec.md': spec('Carga el listado'),
      'src/demo.test.ts': "it('Carga el listado completo', () => {});\n",
    });

    expect(checkCoverage({ root }).uncovered.map((s) => s.title)).toEqual(['Carga el listado']);
  });

  it('ignora node_modules y dist al buscar tests', () => {
    const root = repo({
      'openspec/specs/demo/spec.md': spec('Escenario solo en dependencias'),
      'node_modules/pkg/x.test.ts': "it('Escenario solo en dependencias', () => {});\n",
      'apps/x/dist/y.test.js': "it('Escenario solo en dependencias', () => {});\n",
    });

    expect(checkCoverage({ root }).uncovered).toHaveLength(1);
  });
});
