## ADDED Requirements

### Requirement: Esqueleto mientras se descarga el catálogo
Mientras el shell descarga el remote del catálogo, el área de la ruta `/` SHALL pintar el mismo armazón que el catálogo muestra mientras espera sus datos, con el esqueleto oculto al lector de pantalla y fuera del orden de tabulación. Al llegar el remote, el título y las filas MUST NOT cambiar de sitio.

#### Scenario: Mientras se descarga el remote del catálogo se ve su esqueleto
- **WHEN** se abre `/` y el código del catálogo tarda en llegar
- **THEN** el área muestra el título «Top 100 de podcasts de música», el estado «Cargando podcasts…» y filas de esqueleto ocultas al lector y sin foco

#### Scenario: Al llegar el remote del catálogo, su esqueleto no cambia de sitio
- **WHEN** llega el código del catálogo mientras sus datos aún no han llegado
- **THEN** el título y la primera fila de esqueleto están en la misma posición que en el esqueleto del shell, a 360 y a 1280 px
