import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { rspack, type Stats } from '@rspack/core';
import { describe, expect, it } from 'vitest';
import { DuplicatePackagesPlugin } from './duplicate-packages.js';

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'duplicates-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const pkg = (name: string, version: string, code: string) => ({
  [`${name}/package.json`]: JSON.stringify({
    name: name.split('node_modules/').at(-1),
    version,
    main: 'index.js',
  }),
  [`${name}/index.js`]: code,
});

function build(root: string): Promise<Stats> {
  return new Promise((resolve, reject) => {
    rspack(
      {
        context: root,
        mode: 'production',
        entry: './index.js',
        output: { path: join(root, 'dist') },
        plugins: [new DuplicatePackagesPlugin()],
      },
      (error, stats) => {
        if (error ?? !stats) reject(error ?? new Error('Sin stats'));
        else resolve(stats);
      },
    );
  });
}

const errorsOf = (stats: Stats) =>
  (stats.toJson({ all: false, errors: true }).errors ?? []).map((e) => e.message).join('\n');

describe('paquetes duplicados', () => {
  it('Un paquete duplicado en el bundle se rechaza', async () => {
    const root = fixture({
      'index.js': "import a from 'pkg-a'; import b from 'pkg-b'; console.log(a, b);",
      ...pkg('node_modules/pkg-a', '1.0.0', 'export default "a1";'),
      ...pkg('node_modules/pkg-b', '1.0.0', 'import a from "pkg-a"; export default a + "b";'),
      ...pkg('node_modules/pkg-b/node_modules/pkg-a', '2.0.0', 'export default "a2";'),
    });

    const stats = await build(root);

    expect(stats.hasErrors()).toBe(true);
    const message = errorsOf(stats);
    expect(message).toContain('pkg-a');
    expect(message).toContain('1.0.0');
    expect(message).toContain('2.0.0');
  });

  it('detecta también los paquetes con scope', async () => {
    const root = fixture({
      'index.js': "import a from '@scope/a'; import b from 'pkg-b'; console.log(a, b);",
      ...pkg('node_modules/@scope/a', '1.0.0', 'export default 1;'),
      ...pkg('node_modules/pkg-b', '1.0.0', 'import a from "@scope/a"; export default a;'),
      ...pkg('node_modules/pkg-b/node_modules/@scope/a', '1.1.0', 'export default 2;'),
    });

    expect(errorsOf(await build(root))).toContain('@scope/a');
  });

  it('acepta un build sin duplicados', async () => {
    const root = fixture({
      'index.js': "import a from 'pkg-a'; import b from 'pkg-b'; console.log(a, b);",
      ...pkg('node_modules/pkg-a', '1.0.0', 'export default "a1";'),
      ...pkg('node_modules/pkg-b', '1.0.0', 'import a from "pkg-a"; export default a + "b";'),
    });

    expect((await build(root)).hasErrors()).toBe(false);
  });
});
