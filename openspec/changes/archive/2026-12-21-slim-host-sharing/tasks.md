# Tasks

## 1. Tests primero

- [x] 1.1 Test de `scripts/check-remote-shared.ts`: «El shell provee las dependencias compartidas sin el código para consumirlas» y «falla si no encuentra el build del shell». Fallan antes de implementar, y el check falla sobre el build de antes.

## 2. Implementación

- [x] 2.1 `hostProvides` en `packages/config/mf-shared.js` y `ProvideSharedPlugin` en `apps/shell/rsbuild.config.ts` (D1).
- [x] 2.2 `src/index.ts` sin límite asíncrono (D2).
- [x] 2.3 `findHostSharingIssues` en `pnpm check:shared` (D3).

## 3. Cierre

- [x] 3.1 Mediciones en `design.md`.
- [x] 3.2 CI local completo con los E2E de micro-frontends (instancia compartida, remote caído y reintento), una carga del catálogo con `pnpm dev` sin errores y `docs/archivos.md` al día.
