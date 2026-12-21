# Tasks

## 1. Tests primero

- [x] 1.1 Unitario «Mientras carga el catálogo se ven filas de esqueleto» en `apps/mf-catalog/src/App.test.tsx`: falla antes de implementar.
- [x] 1.2 Unitario «Mientras carga el detalle se ve su esqueleto» en `apps/mf-podcast/src/App.test.tsx`, y otro para el esqueleto del episodio: fallan antes de implementar.
- [x] 1.3 E2E en `e2e/design-system.spec.ts`: «Los iconos no hacen peticiones y siguen el color del texto», «Los iconos no cambian el nombre accesible», «Las vistas aparecen con un fundido breve» y «Con movimiento reducido no hay fundido ni brillo». Fallan antes de implementar.

## 2. Implementación

- [x] 2.1 `packages/ui/src/styles.css`: tokens de iconos, regla de iconos, `.ic-back` con icono, lupa del buscador y señal tachada sin conexión (D2). La demo del design system enseña los iconos.
- [x] 2.2 `packages/ui/src/styles.css`: `.ic-skeleton` con formas, tono, brillo solo sin movimiento reducido y colores forzados (D1); fundido y transiciones (D3).
- [x] 2.3 `apps/mf-catalog/src/App.tsx`: filas de esqueleto mientras carga y `data-icon="retry"` en «Reintentar». Pasan 1.1 y los tests del catálogo.
- [x] 2.4 `apps/mf-podcast/src/App.tsx`: esqueleto del detalle y del episodio en `Pending`, estado solo para el lector, `data-icon` en «Reintentar». Pasan 1.2 y los tests del detalle.
- [x] 2.5 Todo dentro del budget de CSS de 4 KB (D4). Pasan 1.3 y `pnpm size`.

## 3. Cierre

- [x] 3.1 Medición de CSS, `mf-catalog` y `mf-podcast` en `design.md` (Mediciones).
- [x] 3.2 Revisión con `a11y-reviewer` y `bundle-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas del esqueleto a 360 y 1280 px con la red frenada, y CI local completo con los E2E.

## Workflow follow-up

- Archivar con `/openspec-archive-change` y sincronizar las specs principales.
