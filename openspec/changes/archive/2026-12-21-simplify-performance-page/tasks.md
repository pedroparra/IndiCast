# Tasks

## 1. Tests primero

- [x] 1.1 Unitarios en `apps/mf-insights/src/performance/Performance.test.tsx`: «La página de rendimiento empieza por un resumen sin jerga» y los seis escenarios modificados con su nueva comprobación (resumen y detalle técnico; sin avisos no hay apartado de duplicadas). Fallan antes de implementar.
- [x] 1.2 E2E: «El detalle técnico de la página de rendimiento está plegado y se abre con el teclado» en `e2e/insight-pages.spec.ts`; las dos columnas y las cifras alineadas (con el detalle desplegado) en `e2e/desktop-layout.spec.ts`. Fallan antes de implementar.

## 2. Implementación

- [x] 2.1 `Performance.tsx`: las cuatro respuestas (D1) con las palabras de D2 y sus estados sin datos.
- [x] 2.2 `Performance.tsx`: «Qué hace la app para ir rápida» reescrito (D2) y el detalle técnico en `<details>` (D3, D4).
- [x] 2.3 `packages/ui/src/styles.css`: `.ic-answer` y `.ic-details`, y sale `.ic-figures` (D6). Pasan 1.1 y 1.2.

## 3. Cierre

- [x] 3.1 Mediciones de `mf-insights` y del CSS del shell en `design.md`.
- [x] 3.2 Revisión con `a11y-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas de la página a 360 y 1280 px, `docs/archivos.md` al día y CI local completo con los E2E.

## Workflow follow-up

- Archivar con `/openspec-archive-change` y sincronizar las specs principales.
