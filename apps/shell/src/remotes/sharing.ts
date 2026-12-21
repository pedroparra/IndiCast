// Rspack sustituye estas variables al compilar con Module Federation: son la API de
// contenedores dinámicos de webpack 5. Viven aquí para que los tests puedan simularlas.
declare const __webpack_init_sharing__: (scope: string) => Promise<void>;
declare const __webpack_share_scopes__: Record<string, unknown>;

/** Inicializa el share scope del shell y lo devuelve para pasárselo a los remotes. */
export async function initSharing(): Promise<unknown> {
  await __webpack_init_sharing__('default');
  return __webpack_share_scopes__.default;
}
