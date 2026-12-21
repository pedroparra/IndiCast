// @ts-check
/**
 * Librerías vetadas por peso: todas tienen una alternativa nativa o mucho más ligera.
 * Cada mensaje nombra la librería y la alternativa recomendada.
 *
 * @type {{ name: string; message: string }[]}
 */
export const bannedImports = [
  {
    name: 'moment',
    message:
      'moment (~20 KB gzip, no tree-shakeable) está vetada: usa Intl.DateTimeFormat / Intl.RelativeTimeFormat.',
  },
  {
    name: 'lodash',
    message:
      'lodash completo está vetada: usa métodos nativos (Array, Object, structuredClone) o una función propia.',
  },
  {
    name: 'axios',
    message: 'axios está vetada: las peticiones pasan por la capa de datos (@indicast/data), que usa fetch.',
  },
  {
    name: 'date-fns',
    message: 'date-fns está vetada: usa Intl.DateTimeFormat; las fechas del enunciado no necesitan más.',
  },
  {
    name: 'zod',
    message: 'zod clásico (~13 KB gzip) está vetada: usa valibot (~1-2 KB por esquema).',
  },
];
