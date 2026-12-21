// @ts-check
import tseslint from 'typescript-eslint';
import { bannedImports } from './banned-imports.js';

/** Los generadores de respuestas de iTunes son para tests y E2E: en runtime acabarían en el bundle. */
const TEST_DATA = {
  name: '@indicast/podcasts/testing',
  message:
    'Los datos de prueba de iTunes son solo para tests y E2E: en código de runtime acabarían en el bundle.',
};

/**
 * Sentry lo inicia el shell, una vez y en su chunk diferido (add-error-monitoring). En un remote
 * sería una segunda copia; en un paquete compartido, como shell-api, acabaría en el inicial del
 * shell sin que check:shared lo viera.
 */
const SENTRY = {
  group: ['@sentry/*'],
  message:
    'Sentry lo inicia el shell una sola vez, en su chunk diferido: los errores llegan a la monitorización sin importar el SDK.',
};

const NETWORK_MESSAGE =
  'Las peticiones de red van por la capa de datos (@indicast/data): deduplica, cachea y atribuye cada petición a su MFE.';

/**
 * Reglas de arquitectura del proyecto, independientes del resto del lint
 * para poder probarlas de forma aislada.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export const architecture = [
  {
    name: 'indicast/architecture',
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: NETWORK_MESSAGE },
        { name: 'XMLHttpRequest', message: NETWORK_MESSAGE },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message: NETWORK_MESSAGE },
        { object: 'globalThis', property: 'fetch', message: NETWORK_MESSAGE },
        { object: 'self', property: 'fetch', message: NETWORK_MESSAGE },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: bannedImports,
          patterns: bannedImports.map(({ name, message }) => ({ group: [`${name}/*`], message })),
        },
      ],
    },
  },
  {
    // Lo que provee el shell, una sola vez para todos (design system y cliente de datos):
    // un remote solo puede importar sus tipos.
    name: 'indicast/architecture/remotes',
    files: ['apps/**'],
    // Los tests no llegan al bundle y sí necesitan crear un cliente de datos de prueba.
    ignores: ['apps/shell/**', '**/*.test.{ts,tsx}'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@indicast/ui',
              allowTypeImports: true,
              message:
                'El shell registra los componentes del design system una vez para todos: en un remote, usa sus etiquetas (<ic-search>…) y, como mucho, sus tipos.',
            },
            {
              name: '@indicast/data',
              allowTypeImports: true,
              message:
                'El cliente de datos lo crea el shell una vez para todos: en un remote, pide los datos a través del shell con useQuery de @indicast/shell-api.',
            },
            {
              name: '@indicast/ui/styles.css',
              message:
                'El shell carga los estilos del design system: importarlos en un remote los duplicaría.',
            },
            TEST_DATA,
          ],
          patterns: [SENTRY],
        },
      ],
    },
  },
  {
    // Los paquetes compartidos (como shell-api, que los remotes reciben sin empaquetarlo)
    // solo pueden usar los tipos del cliente: un import de valor colaría una segunda copia
    // que check:shared no vería. Los tests sí crean clientes.
    name: 'indicast/architecture/packages',
    files: ['packages/**'],
    ignores: ['packages/data/**', '**/*.test.{ts,tsx}'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@indicast/data',
              allowTypeImports: true,
              message:
                'El cliente de datos lo crea el shell una vez para todos: en un paquete compartido, usa solo sus tipos.',
            },
            TEST_DATA,
          ],
          patterns: [SENTRY],
        },
      ],
    },
  },
  {
    name: 'indicast/architecture/data-layer',
    files: ['packages/data/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
];
