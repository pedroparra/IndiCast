## MODIFIED Requirements

### Requirement: Página de rendimiento con datos de la sesión
`/rendimiento` SHALL mostrar, leídos del cliente de datos y sin peticiones propias, cuántas peticiones no salieron a internet y todas las de la sesión por MFE y por origen; los prefetch con sus aciertos, el tiempo ahorrado y los bytes sin usar; y, si la capa de datos ha avisado de alguna, las peticiones duplicadas con los MFEs que las lanzaron. Los datos SHALL actualizarse solos mientras la página está visible.

#### Scenario: La página de rendimiento muestra las peticiones de la sesión por MFE y por origen
- **WHEN** el cliente de datos ha resuelto peticiones de varios MFEs desde la red, la caché o uniéndose a otra en curso
- **THEN** el resumen dice cuántas no salieron a internet de cuántas hubo, y el detalle técnico muestra una fila por MFE con el número de peticiones de cada origen

#### Scenario: La página de rendimiento muestra los prefetch y sus aciertos
- **WHEN** la predicción ha hecho prefetch de varios destinos y alguna vista los ha usado
- **THEN** el resumen dice cuántos se abrieron de cuántos se prepararon y la espera ahorrada, y el detalle técnico muestra los prefetch, los aciertos, el tiempo ahorrado y los bytes que ninguna vista ha usado

#### Scenario: La página de rendimiento muestra las peticiones duplicadas con los MFEs que las lanzaron
- **WHEN** la capa de datos ha avisado de una URL pedida con dos claves
- **THEN** el detalle técnico muestra la URL y los MFEs que la pidieron, y sin avisos ese apartado no aparece

#### Scenario: Los datos de la página de rendimiento se actualizan solos mientras está visible
- **WHEN** el cliente de datos registra una petición nueva con la página abierta y visible
- **THEN** la página la refleja sin recargarse, y con la página oculta no vuelve a leer los datos

### Requirement: Peso y Web Vitals medidos en el dispositivo
`/rendimiento` SHALL mostrar el JavaScript que ha descargado el dispositivo, en total en el resumen y por pieza en el detalle técnico, y las Web Vitals de la página (LCP, CLS e INP): en el resumen, en palabras y con su valoración; en el detalle técnico, con su nombre y su valor. Lo que el navegador no pueda medir MUST decirse en vez de mostrarse como cero.

#### Scenario: La página de rendimiento muestra el JavaScript descargado por cada pieza
- **WHEN** el navegador ha descargado scripts del shell y de los remotes
- **THEN** el resumen da el total, el detalle técnico suma los bytes transferidos de cada pieza, y si el navegador no los expone lo dice

#### Scenario: Las Web Vitals se muestran con su valoración y, sin soporte del navegador, se dice
- **WHEN** el navegador informa de LCP, CLS o INP
- **THEN** el resumen muestra cada medida en palabras con su valoración (bueno, mejorable o malo), el detalle técnico su nombre y su valor, y la medida que no llega dice que no hay medida

## ADDED Requirements

### Requirement: Resumen sin jerga y detalle técnico plegado
`/rendimiento` SHALL empezar por un resumen en lenguaje llano que responda, con una cifra y una frase cada una, si la app va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción, seguido de qué hace la app para ir rápida, todo sin términos técnicos. Las cifras exactas SHALL ir en un detalle técnico plegado que se abre con el teclado.

#### Scenario: La página de rendimiento empieza por un resumen sin jerga
- **WHEN** se abre `/rendimiento` después de usar el catálogo y el detalle de un podcast
- **THEN** antes del detalle técnico hay cuatro respuestas (si va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción), cada una con una cifra y una frase, y ni ellas ni la explicación de qué hace la app usan términos como MFE, prefetch, caché, LCP, gzip, chunk o remote

#### Scenario: El detalle técnico de la página de rendimiento está plegado y se abre con el teclado
- **WHEN** se abre `/rendimiento` y se llega con el tabulador al control «Detalle técnico»
- **THEN** el detalle empieza plegado, con sus tablas ocultas, y al pulsar Intro se despliega y se ven las tablas, sin que una actualización de los datos lo vuelva a plegar
