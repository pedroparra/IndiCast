/**
 * Marca de texto del design system. La comprobación de remotes (`pnpm check:shared`) la
 * busca para detectar copias. La lleva cada clase, no solo `defineElements()`: así se
 * detecta también un remote que importe un único componente.
 */
export const BRAND = '__INDICAST_UI__';
