# Tasks

## 1. Tests primero

- [ ] 1.1 Unitarios en `packages/shell-api/src/router.test.tsx` con los títulos «Un enlace para volver regresa por el historial si la vista anterior es su destino» y «Un enlace para volver sin historial previo lleva a su destino sin salir de la app». Comprobar que fallan antes de implementar.
- [ ] 1.2 Unitarios en `apps/mf-podcast/src/App.test.tsx`: el detalle de podcast tiene «Volver al catálogo» con `href="/"` y el de episodio, «Volver al podcast» con el `href` del podcast; los dos van antes del título de la vista. Es trabajo previo a los escenarios de `podcast-detail`. Comprobar que fallan antes de implementar.
- [ ] 1.3 E2E en `e2e/podcast-views.spec.ts` con los títulos «Desde un episodio se vuelve al podcast con la tabla como estaba» y «Desde un podcast se vuelve al catálogo con su filtro», con teclado. Comprobar que fallan antes de implementar.

## 2. Implementación

- [ ] 2.1 `packages/shell-api/src/router.ts`: `navigate` guarda la ruta de procedencia en la entrada nueva y la conserva al salir (D2), y `Link` acepta `back` (D1, D3). Pasan los tests de 1.1 y los demás de `shell-api`.
- [ ] 2.2 `packages/ui/src/styles.css`: `.ic-back` con flecha decorativa y su respaldo, 44 px de alto y foco visible (D4). Lo comprueban el test de contraste y el E2E de objetivos táctiles del design system.
- [ ] 2.3 `apps/mf-podcast/src/App.tsx`: los enlaces «Volver al catálogo» y «Volver al podcast», y `BackLink` con `back` (D4, D5). Pasan los tests de 1.2 y 1.3 y los demás de `mf-podcast`.

## 3. Cierre

- [ ] 3.1 `pnpm size`: el shell sigue dentro de su budget. Anotar en `design.md` (Mediciones) lo que añade a shell, CSS y `mf-podcast`.
- [ ] 3.2 Revisión de accesibilidad con el subagente `a11y-reviewer`; aplicar lo que proceda y anotar en `docs/IA.md` lo que detecte.
- [ ] 3.3 Capturas a 360 y 1280 px del detalle de episodio con el enlace, y actualización del README (Vistas), `docs/archivos.md` y `docs/IA.md`.
- [ ] 3.4 CI local completo, con los E2E y `pnpm spec:coverage --change add-back-links`.

## Workflow follow-up

- Archivar con `/openspec-archive-change` y sincronizar las specs principales.
