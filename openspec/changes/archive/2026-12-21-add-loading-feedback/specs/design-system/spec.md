## ADDED Requirements

### Requirement: Iconos ligeros
El design system SHALL ofrecer iconos SVG embebidos en su CSS, sin peticiones propias, que tomen el color del texto del elemento que los lleva y que se vean con colores forzados. Los iconos SHALL ser decorativos: el nombre accesible de cada control sale de su texto, nunca del icono.

#### Scenario: Los iconos no hacen peticiones y siguen el color del texto
- **WHEN** se abre el catálogo y el buscador muestra su lupa
- **THEN** ninguna petición descarga un icono, y la lupa se pinta con el color del texto de su campo

#### Scenario: Con colores forzados los iconos se ven
- **WHEN** se ven «Volver», «Reintentar» y el estado «Sin conexión» con colores forzados, en esquema claro y en oscuro
- **THEN** cada icono contrasta al menos 3:1 con el fondo sobre el que está

#### Scenario: Los iconos no cambian el nombre accesible
- **WHEN** se leen con el árbol de accesibilidad «Volver al podcast» y «Reintentar», que llevan icono
- **THEN** su nombre accesible es solo su texto

### Requirement: Movimiento breve y opcional
Las animaciones del design system SHALL ser breves y SHALL desaparecer con movimiento reducido: las vistas aparecen con un fundido de 200 ms como mucho, y el brillo de los esqueletos solo existe sin la preferencia de movimiento reducido y se para solo antes de 5 s.

#### Scenario: Las vistas aparecen con un fundido breve
- **WHEN** aparece la lista del catálogo tras cargar sus datos
- **THEN** lo hace con un fundido de 200 ms o menos

#### Scenario: El brillo de los esqueletos se para solo
- **WHEN** el catálogo tarda en cargar sin la preferencia de movimiento reducido
- **THEN** el brillo del esqueleto recorre las formas y se detiene antes de 5 s, aunque los datos sigan sin llegar

#### Scenario: Con movimiento reducido no hay fundido ni brillo
- **WHEN** con la preferencia de movimiento reducido se abre el catálogo mientras cargan sus datos
- **THEN** el esqueleto se ve sin brillo y la lista aparece sin fundido
