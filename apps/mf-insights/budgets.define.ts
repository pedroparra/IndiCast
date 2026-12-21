import { readFileSync } from 'node:fs';

interface Budget {
  readonly name: string;
  readonly limit: string;
}

const limits = JSON.parse(
  readFileSync(new URL('../../.size-limit.json', import.meta.url), 'utf8'),
) as Budget[];

/**
 * Los budgets de `.size-limit.json` como pares `[nombre, límite]`, inyectados en el build y en
 * los tests (add-insight-pages, D7). Sin las rutas internas ni los demás campos, que la página no
 * muestra: importar el JSON entero costaba 195 B gzip más en el remote.
 */
export const budgetsDefine = {
  __BUDGETS__: JSON.stringify(limits.map(({ name, limit }) => [name, limit])),
};
