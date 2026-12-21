# Proposal

## Why

La persona que revisa la app lo ha visto al cargar: «la pagina de cargando el catalogo tampoco tiene skeleton para mientras carga». `add-loading-feedback` puso el esqueleto dentro del catálogo (`mf-catalog`), pero ese esqueleto solo sale cuando el código del catálogo ya ha llegado y faltan los datos. Antes, mientras el shell descarga el remote, el área enseña un título («Catálogo») y «Cargando Catálogo…», sin forma. Es lo que se ve en la primera visita y con red lenta. Y en las visitas siguientes, con los datos guardados, el esqueleto del catálogo ni llega a pintarse: el aviso del shell es lo único que se ve mientras carga.

## What Changes

- Mientras se descarga `mf-catalog`, el área de la ruta `/` pinta el mismo armazón que el catálogo cuando espera sus datos: el panel con el título «Top 100 de podcasts de música», el hueco del buscador con su forma, la fila de estado «Cargando podcasts…» y las doce filas de esqueleto, ocultas al lector y sin foco.
- Al llegar el remote, su propia vista ocupa el mismo sitio: el título y las filas no se mueven.
- Las rutas del detalle y `/rendimiento` siguen con el aviso de ahora.

**Fuera de alcance**: el esqueleto del shell para las rutas del detalle. Su remote suele llegar preparado por la predicción antes de abrirse, así que su aviso apenas se ve; pintarlo en el shell costaría unos 300 B más en el arranque por cada vista. Tampoco cambia el esqueleto del propio catálogo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `micro-frontend-runtime`: nuevo requisito «Esqueleto mientras se descarga el catálogo».

## Impact

- **Código**: `apps/shell/src/routes.tsx` (la ruta del catálogo declara su esqueleto), `apps/shell/src/remotes/RemoteArea.tsx` (el aviso de carga lo pinta si la ruta lo tiene) y sus tests; un E2E.
- **Dependencias**: ninguna.
- **Peso**: el armazón va en el shell inicial; se mide. Se planteó con 361 B de margen, y `slim-host-sharing` lo dejó en 3.408 B antes de aplicarlo. No añade CSS: usa las clases del catálogo y del design system.
- **Peticiones**: ninguna nueva.
- **Para quien usa la app**: desde el primer instante ve la forma del catálogo en su sitio, también con red lenta, y al llegar los datos nada salta. El lector de pantalla sigue oyendo el título y «Cargando podcasts…».
