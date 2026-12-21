# Tasks

## 1. Tests primero

- [x] 1.1 Unitario en `apps/shell/src/remotes/RemoteArea.test.tsx` (o el test del shell que cubra el aviso de carga): con `loading`, el aviso pinta el armazón con el título y el estado, y el esqueleto va oculto al lector, `inert` y sin enlaces; sin `loading`, el aviso de siempre.
- [x] 1.2 E2E: «Mientras se descarga el remote del catálogo se ve su esqueleto» y «Al llegar el remote del catálogo, su esqueleto no cambia de sitio», reteniendo `remoteEntry.js` de `mf-catalog` y luego los datos. Fallan antes de implementar.

## 2. Implementación

- [x] 2.1 `loading` en la tabla de rutas con el armazón del catálogo (D1, D2) y `RemoteLoading` que lo pinta. Pasan 1.1 y 1.2.

## 3. Cierre

- [x] 3.1 Medición del shell inicial en `design.md`.
- [x] 3.2 Revisión con `a11y-reviewer`; aplicar lo que proceda y anotarlo en `docs/IA.md`.
- [x] 3.3 Capturas a 360 y 1280 px con la descarga retenida, `docs/archivos.md` al día y CI local completo.
