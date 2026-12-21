# Tasks

## 1. Tests primero

- [x] 1.1 Unitario del contrato (`packages/shell-api`): `useEpisodePlayer` da el estado del episodio, si ha fallado y `toggle()`, avisa de la visita y devuelve `null` sin reproductor del shell.
- [x] 1.2 Unitarios del reproductor del shell: `play` cambia el `src` solo para otro episodio y reanuda el mismo; el estado de cada episodio; un audio que no carga; salir de la página sin barra lo para; cerrar; la barra se descarga una vez al sonar y conecta Media Session.
- [x] 1.3 Unitario de la barra: sus botones con nombre, retroceder y avanzar, el control de posición con su `aria-valuetext`, cerrar con el foco en el título, el error y Media Session.
- [x] 1.4 Unitario de `mf-podcast`: el botón reproduce y pausa su episodio, el aviso con el reproductor del shell y el `<audio>` nativo sin él.
- [x] 1.5 E2E en `e2e/audio-player.spec.ts` con los escenarios de `audio-player`, y los de `podcast-detail` adaptados en `e2e/podcast-views.spec.ts`. Fallan antes de implementar.

## 2. Implementación

- [x] 2.1 Contrato en `packages/shell-api` (D1).
- [x] 2.2 El reproductor del shell y la barra diferida con sus estilos dentro del chunk (D1, D3, D4).
- [x] 2.3 Media Session (D5).
- [x] 2.4 El botón del episodio y el aviso (D2, D6).

## 3. Cierre

- [x] 3.1 Budget de `lazy-player` en `.size-limit.json` y mediciones en `design.md`.
- [x] 3.2 Revisión con `a11y-reviewer` y `bundle-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas con la barra a 360 y 1280 px, `docs/archivos.md` y README al día, y CI local completo con los E2E.
