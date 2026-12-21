## MODIFIED Requirements

### Requirement: Diseño en pantallas anchas
Con un viewport ancho, el contenido SHALL ocupar una columna centrada de 72rem como máximo, con la cabecera y la navegación alineadas con ella. Las vistas SHALL adaptarse al ancho de su contenedor: el catálogo en columnas, en el mismo orden que recorre el teclado, y las respuestas del resumen de la página de rendimiento de dos en dos. Ninguna vista MUST hacer scroll horizontal entre 320 y 1920 px de ancho.

#### Scenario: En una pantalla ancha, el contenido se centra y la cabecera se alinea con él
- **WHEN** se abren el catálogo y el detalle de un podcast con un viewport de 1280 px
- **THEN** el contenido de ambas vistas ocupa la misma columna centrada de 72rem como máximo, y la marca de la cabecera y el primer enlace de la navegación empiezan dentro de esa columna

#### Scenario: En una pantalla ancha, el catálogo reparte los podcasts en columnas sin cambiar su orden
- **WHEN** se abre el catálogo con un viewport de 1280 px
- **THEN** los tres primeros podcasts comparten fila, de izquierda a derecha en el orden de la lista, el cuarto queda bajo el primero, y a 360 px la lista vuelve a una sola columna

#### Scenario: En una pantalla ancha, la página de rendimiento coloca sus bloques en dos columnas
- **WHEN** se abre `/rendimiento` con un viewport de 1280 px
- **THEN** las cuatro respuestas del resumen van de dos en dos, en el orden en que se leen, el detalle técnico ocupa el ancho entero, y a 360 px todos los bloques van uno debajo de otro

#### Scenario: Las cifras de las tablas de rendimiento quedan bajo su cabecera
- **WHEN** se abre `/rendimiento` con un viewport de 1280 px y se despliega su detalle técnico
- **THEN** en cada columna numérica de sus tablas, la cabecera y las cifras se alinean por la derecha

#### Scenario: Ninguna vista hace scroll horizontal entre 320 y 1920 px
- **WHEN** se abren el catálogo, el detalle de un podcast, el de un episodio y `/rendimiento` a 320, 768, 1280 y 1920 px de ancho
- **THEN** ninguna página es más ancha que el viewport
