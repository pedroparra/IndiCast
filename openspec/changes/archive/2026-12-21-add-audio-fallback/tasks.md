## 1. Tests primero

- [x] 1.1 Unitario «Si el audio no se puede cargar, se dice y se ofrece abrirlo en otra pestaña» en `apps/mf-podcast/src/App.test.tsx`: falla antes de implementar.
- [x] 1.2 E2E en `e2e/podcast-views.spec.ts` con el audio bloqueado y un clic real en reproducir: falla antes de implementar.

## 2. Implementación

- [x] 2.1 `EpisodeAudio` en `apps/mf-podcast/src/App.tsx`: evento `error`, aviso con `role="alert"` y enlace (D1 a D4). Pasan los tests de 1.1 y 1.2 y los demás de `mf-podcast`.

## 3. Cierre

- [x] 3.1 Captura del aviso a 360 y 1280 px; peso de `mf-podcast` en Mediciones.
- [x] 3.2 README y `docs/IA.md`.
- [x] 3.3 CI local completo, con los E2E.
