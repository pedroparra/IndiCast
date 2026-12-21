# Tasks

## 1. Tests primero

- [x] 1.1 Unitarios de `apps/shell/src/network.ts` y `simulation.ts`: en «Normal» la petición sale sin espera; en «Lenta» espera 3 s (con temporizadores falsos) y respeta la cancelación; en «Sin conexión» rechaza con `TypeError` e `isOnline` es falso; `loadApp` espera o rechaza igual; el modo se lee y se guarda en `sessionStorage`; al salir de «Sin conexión» se emite `online`. Fallan antes de implementar.
- [x] 1.2 Unitario de `<ic-network-status>`: «El indicador de conexión dice cuándo la red es simulada».
- [x] 1.3 Unitario de `mf-insights`: el control pinta tres radios con su `legend`, marca el modo del shell, llama a `set` al cambiar y no se pinta sin `network`.
- [x] 1.4 E2E en `e2e/network-simulation.spec.ts` con los cuatro escenarios de `insight-pages`. Se escribieron después de la implementación; para comprobar que detectan el fallo, se desactivó la simulación en el shell y fallaron los de red lenta y recarga (el de sin conexión depende de `isOnline` y el de teclado, solo del control).

## 2. Implementación

- [x] 2.1 `apps/shell/src/network.ts` (D1, D2, D3) y su uso en `data.ts` y `App.tsx`; `network` en `ShellInfo` (`packages/shell-api`).
- [x] 2.2 `<ic-network-status>` con `simulated` y sus rótulos (D5); `Header` le pasa el modo.
- [x] 2.3 El bloque «Probar con otra red» en `Performance.tsx` (D4), con el `fieldset` sin estilos por defecto en el propio control. Pasan 1.1–1.4.

## 3. Cierre

- [x] 3.1 Mediciones del shell inicial, del CSS, de `mf-insights` y de `lazy-ui` en `design.md`; si el shell pasa de 200 B, mover la espera y el rechazo a `lazy-network` (D6).
- [x] 3.2 Revisión con `a11y-reviewer` y `bundle-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas del control a 360 y 1280 px, `docs/archivos.md` y README («Probarlo en local») al día, y CI local completo con los E2E.

## Workflow follow-up

- Archivar con `/openspec-archive-change` y sincronizar las specs principales.
