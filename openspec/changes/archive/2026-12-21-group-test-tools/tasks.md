# Tasks

## 1. Tests primero

- [x] 1.1 Unitario de `packages/data`: «Borrar los datos guardados obliga a pedirlos de nuevo», más entradas con suscriptores que quedan caducadas y el registro que no se borra. Falla antes de implementar.
- [x] 1.2 Unitario de `mf-insights`: el bloque «Probar la app» con sus dos botones; cada uno llama a lo suyo, anuncia el resultado y deja el foco; sin `DataContext` o sin `PredictionContext`, su parte no se pinta.
- [x] 1.3 Unitario de `mf-catalog`: «Consultados a menudo» sin botón.
- [x] 1.4 E2E con los dos escenarios de `insight-pages`, en `e2e/insight-pages.spec.ts`; el de borrar el historial sustituye al de `e2e/search-prediction.spec.ts`. Fallan antes de implementar.

## 2. Implementación

- [x] 2.1 `clear()` en `packages/data` (D3).
- [x] 2.2 El bloque «Probar la app» en `Performance.tsx` (D1, D2).
- [x] 2.3 El catálogo sin el botón y sin `.ic-meta--actions` (D4).

## 3. Cierre

- [x] 3.1 Mediciones del shell inicial, del CSS, de `mf-insights` y de `mf-catalog` en `design.md`.
- [x] 3.2 Revisión con `a11y-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas de `/rendimiento`, `docs/archivos.md` y README al día, y CI local completo con los E2E.
