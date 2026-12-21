import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBudgets } from './size-report.ts';

interface Budget {
  name: string;
  path: string | string[];
  limit: string;
}

function project(budgets: Budget[], files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'size-report-'));
  writeFileSync(join(root, '.size-limit.json'), JSON.stringify(budgets));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

function runCli(root: string, ...args: string[]) {
  const result = spawnSync('node', ['scripts/size-report.ts', '--root', root, ...args], { encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

// Contenido que comprime poco, para que el tamaño gzip sea predecible en orden de magnitud.
const NOISE = Array.from({ length: 400 }, (_, i) => `const v${i} = ${(i * 7919) % 104729};`).join('\n');

describe('budgets de tamaño', () => {
  it('Un cambio que supera el budget se rechaza', () => {
    const root = project([{ name: 'demo', path: 'dist/*.js', limit: '10 B' }], { 'dist/app.js': NOISE });

    const { status, output } = runCli(root);

    expect(status).toBe(1);
    expect(output).toContain('demo');
    expect(output).toContain('10 B');
    expect(output).toMatch(/\d+(,\d)? KB/);
  });

  it('Un cambio dentro del budget informa del margen', () => {
    const root = project([{ name: 'demo', path: 'dist/*.js', limit: '50 KB' }], { 'dist/app.js': NOISE });

    const { status, output } = runCli(root);

    expect(status).toBe(0);
    expect(output).toContain('demo');
    expect(output).toContain('50 KB');
    expect(output).toContain('margen');
  });

  it('suma en gzip todos los archivos del budget y excluye los patrones con «!»', async () => {
    const root = project([{ name: 'demo', path: ['dist/**/*.js', '!dist/index.js'], limit: '50 KB' }], {
      'dist/a.js': NOISE,
      'dist/async/b.js': NOISE,
      'dist/index.js': NOISE,
    });

    const [result] = await checkBudgets({ root });

    expect(result?.files.map((f) => f.path).sort()).toEqual(['dist/a.js', 'dist/async/b.js']);
    expect(result?.size).toBe(result?.files.reduce((sum, f) => sum + f.size, 0));
    expect(result?.size).toBeLessThan(NOISE.length);
  });

  it('Los restos de builds anteriores no cuentan en el budget', async () => {
    // La caché de Turborepo restaura `dist` sin limpiarlo: pueden convivir dos builds.
    const root = project([{ name: 'demo', path: 'apps/demo/dist/static/js/**/*.js', limit: '50 KB' }], {
      'apps/demo/dist/static/js/index.new.js': NOISE,
      'apps/demo/dist/static/js/async/chunk.new.js': NOISE,
      'apps/demo/dist/static/js/index.old.js': NOISE,
      'apps/demo/dist/manifest.json': JSON.stringify({
        allFiles: ['static/js/index.new.js', 'static/js/async/chunk.new.js', 'index.html'],
        entries: {},
      }),
    });

    const [result] = await checkBudgets({ root });

    expect(result?.files.map((f) => f.path)).toEqual([
      'apps/demo/dist/static/js/async/chunk.new.js',
      'apps/demo/dist/static/js/index.new.js',
    ]);
  });

  it('Un chunk diferido sin budget propio bloquea el cambio', () => {
    const manifest = JSON.stringify({
      allFiles: ['/static/js/index.js', '/static/js/async/lazy-ui.js', '/static/js/async/lazy-nuevo.js'],
    });
    const root = project(
      [
        {
          name: 'shell',
          path: ['apps/shell/dist/static/js/**/*.js', '!apps/shell/dist/static/js/async/lazy-*.js'],
          limit: '10 KB',
        },
        { name: 'shell · ui', path: 'apps/shell/dist/static/js/async/lazy-ui.js', limit: '10 KB' },
      ],
      {
        'apps/shell/dist/manifest.json': manifest,
        'apps/shell/dist/static/js/index.js': 'a',
        'apps/shell/dist/static/js/async/lazy-ui.js': 'b',
        'apps/shell/dist/static/js/async/lazy-nuevo.js': 'c',
      },
    );

    const { status, output } = runCli(root);

    expect(status).toBe(1);
    expect(output).toContain('apps/shell/dist/static/js/async/lazy-nuevo.js');
    expect(output).not.toContain('lazy-ui.js no');
  });

  it('falla si ningún archivo coincide, por ejemplo sin build previo', () => {
    const root = project([{ name: 'demo', path: 'dist/*.js', limit: '50 KB' }], {});

    const { status, output } = runCli(root);

    expect(status).toBe(1);
    expect(output).toContain('dist/*.js');
  });

  it('escribe el informe en JSON para consumirlo después', () => {
    const root = project([{ name: 'demo', path: 'dist/*.js', limit: '50 KB' }], { 'dist/app.js': NOISE });

    runCli(root, '--json', 'reports/size.json');
    const report = JSON.parse(readFileSync(join(root, 'reports/size.json'), 'utf8')) as {
      budgets: { name: string; size: number; limit: number; margin: number; passed: boolean }[];
    };

    expect(report.budgets).toHaveLength(1);
    expect(report.budgets[0]).toMatchObject({ name: 'demo', limit: 50 * 1024, passed: true });
    expect(report.budgets[0]?.margin).toBe(50 * 1024 - (report.budgets[0]?.size ?? 0));
  });

  it('acepta una ruta absoluta para el informe JSON', () => {
    const root = project([{ name: 'demo', path: 'dist/*.js', limit: '50 KB' }], { 'dist/app.js': NOISE });
    const target = join(mkdtempSync(join(tmpdir(), 'size-json-')), 'size.json');

    runCli(root, '--json', target);

    expect(JSON.parse(readFileSync(target, 'utf8'))).toHaveProperty('budgets');
  });
});
