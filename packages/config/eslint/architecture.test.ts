import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { architecture } from './architecture.js';
import { bannedImports } from './banned-imports.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

async function lint(code: string, filePath: string) {
  const eslint = new ESLint({
    cwd: REPO_ROOT,
    overrideConfigFile: true,
    overrideConfig: [
      { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tseslint.parser } },
      ...architecture,
    ],
  });
  const [result] = await eslint.lintText(code, { filePath: resolve(REPO_ROOT, filePath) });
  return result?.messages ?? [];
}

describe('reglas de arquitectura', () => {
  it('Una llamada de red directa fuera de la capa de datos se rechaza', async () => {
    const cases = [
      "export const load = () => fetch('/api/podcasts');",
      "export const load = () => window.fetch('/api/podcasts');",
      "export const load = () => globalThis.fetch('/api/podcasts');",
      'export const xhr = new XMLHttpRequest();',
    ];
    for (const code of cases) {
      const messages = await lint(code, 'apps/shell/src/load.ts');
      expect(messages, code).toHaveLength(1);
      expect(messages[0]?.message, code).toContain('capa de datos');
    }
  });

  it('permite las peticiones de red dentro de packages/data', async () => {
    const messages = await lint(
      "export const load = () => fetch('/api/podcasts');",
      'packages/data/src/client.ts',
    );
    expect(messages).toEqual([]);
  });

  it('un remote solo puede importar los tipos del design system, no su código ni sus estilos', async () => {
    const rejected = ["import { IcSearch } from '@indicast/ui';", "import '@indicast/ui/styles.css';"];
    for (const code of rejected) {
      const messages = await lint(code, 'apps/mf-catalog/src/App.tsx');
      expect(messages, code).toHaveLength(1);
      expect(messages[0]?.message, code).toContain('shell');
    }

    expect(await lint("import type { Tag } from '@indicast/ui';", 'apps/mf-catalog/src/App.tsx')).toEqual([]);
    expect(
      await lint("import { defineElements } from '@indicast/ui';", 'apps/shell/src/bootstrap.tsx'),
    ).toEqual([]);
  });

  it('Un remote que importa el código de la capa de datos se rechaza', async () => {
    const messages = await lint(
      "import { createDataClient } from '@indicast/data';",
      'apps/mf-catalog/src/App.tsx',
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toContain('a través del shell');

    expect(
      await lint("import type { Query } from '@indicast/data';", 'apps/mf-catalog/src/queries.ts'),
    ).toEqual([]);
    expect(
      await lint("import { createDataClient } from '@indicast/data';", 'apps/shell/src/data.ts'),
    ).toEqual([]);
    // Los tests de un remote no llegan a su bundle.
    expect(
      await lint("import { createDataClient } from '@indicast/data';", 'apps/mf-catalog/src/App.test.tsx'),
    ).toEqual([]);
  });

  it('los datos de prueba de iTunes solo se importan desde tests', async () => {
    const code = "import { manyPodcasts } from '@indicast/podcasts/testing';";
    for (const file of ['apps/mf-catalog/src/App.tsx', 'packages/shell-api/src/router.ts']) {
      const messages = await lint(code, file);
      expect(messages).toHaveLength(1);
      expect(messages[0]?.message).toContain('solo para tests');
    }
    expect(await lint(code, 'apps/mf-catalog/src/App.test.tsx')).toEqual([]);
  });

  it('un paquete compartido solo puede importar los tipos de la capa de datos, salvo en sus tests', async () => {
    // shell-api llega a los remotes sin que check:shared lo mire: un import de valor
    // colaría una segunda copia del cliente sin que nada lo detectara.
    const messages = await lint(
      "import { createDataClient } from '@indicast/data';",
      'packages/shell-api/src/index.ts',
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toContain('shell');

    expect(
      await lint("import type { DataClient } from '@indicast/data';", 'packages/shell-api/src/index.ts'),
    ).toEqual([]);
    expect(
      await lint(
        "import { createDataClient } from '@indicast/data';",
        'packages/shell-api/src/data.test.tsx',
      ),
    ).toEqual([]);
  });

  it('Importar una librería vetada se rechaza', async () => {
    const expected: Record<string, string> = {
      moment: 'Intl',
      lodash: 'nativ',
      axios: 'capa de datos',
      'date-fns': 'Intl',
      zod: 'valibot',
    };
    expect(bannedImports.map((b) => b.name).sort()).toEqual(Object.keys(expected).sort());

    for (const [name, alternative] of Object.entries(expected)) {
      const messages = await lint(`import lib from '${name}';\nexport default lib;`, 'apps/shell/src/x.ts');
      expect(messages, name).toHaveLength(1);
      expect(messages[0]?.message, name).toContain(name);
      expect(messages[0]?.message, name).toContain(alternative);
    }
  });

  it('veta también los subpaths de las librerías completas', async () => {
    const messages = await lint(
      "import format from 'date-fns/format';\nexport default format;",
      'apps/shell/src/x.ts',
    );
    expect(messages).toHaveLength(1);
  });
});
