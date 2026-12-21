# insight-pages Specification

## Purpose

La página `/rendimiento`, servida por su propio remote. Muestra en la propia app, con datos de la sesión en el dispositivo, lo que se ha hecho por el rendimiento y cómo está funcionando.

## Requirements

### Requirement: Navegación a la página de rendimiento
El shell SHALL enlazar el catálogo y la página de rendimiento en todas las vistas, marcando la página actual con `aria-current="page"` y no solo con color. En el detalle de un podcast o de un episodio, el enlace al catálogo SHALL marcarse como sección actual (`aria-current="true"`). La ruta `/rendimiento` SHALL cargarla el remote `mf-insights`, que se despliega por su lado. Si ese remote no carga, el resto de la app MUST seguir funcionando.

#### Scenario: La navegación enlaza Catálogo y Rendimiento y marca la página actual
- **WHEN** se abre el catálogo, la página de rendimiento o el detalle de un podcast
- **THEN** la navegación del shell muestra los dos enlaces, solo el de la página abierta lleva `aria-current="page"` y, en el detalle, el de Catálogo lleva `aria-current="true"`

#### Scenario: La ruta de rendimiento la sirve el remote mf-insights
- **WHEN** se resuelve `/rendimiento`
- **THEN** el shell carga el contenedor `mf_insights` y atribuye sus peticiones al MFE `mf-insights`

#### Scenario: Si el remote de la página de rendimiento no carga, el catálogo sigue funcionando
- **WHEN** `mf-insights` no se puede descargar y se abre `/rendimiento`
- **THEN** su área muestra el aviso de remote no disponible y, al volver al catálogo, la lista de podcasts aparece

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

### Requirement: Resumen sin jerga y detalle técnico plegado
`/rendimiento` SHALL empezar por un resumen en lenguaje llano que responda, con una cifra y una frase cada una, si la app va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción, seguido de qué hace la app para ir rápida, todo sin términos técnicos. Las cifras exactas SHALL ir en un detalle técnico plegado que se abre con el teclado.

#### Scenario: La página de rendimiento empieza por un resumen sin jerga
- **WHEN** se abre `/rendimiento` después de usar el catálogo y el detalle de un podcast
- **THEN** antes del detalle técnico hay cuatro respuestas (si va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción), cada una con una cifra y una frase, y ni ellas ni la explicación de qué hace la app usan términos como MFE, prefetch, caché, LCP, gzip, chunk o remote

#### Scenario: El detalle técnico de la página de rendimiento está plegado y se abre con el teclado
- **WHEN** se abre `/rendimiento` y se llega con el tabulador al control «Detalle técnico»
- **THEN** el detalle empieza plegado, con sus tablas ocultas, y al pulsar Intro se despliega y se ven las tablas, sin que una actualización de los datos lo vuelva a plegar

### Requirement: Simular una red lenta o sin conexión
`/rendimiento` SHALL ofrecer, justo después del resumen, un control que simule la red de esta pestaña: «Normal», «Lenta (3 segundos más por petición)» o «Sin conexión». La simulación SHALL afectar a las peticiones de datos y a los remotes que aún no se habían cargado, SHALL durar lo que la pestaña aunque se recargue y, en «Normal», MUST NOT añadir espera. Si su código no se descarga, la app MUST seguir funcionando sin ella.

#### Scenario: Con la red simulada lenta, los datos tardan 3 s más y se ven los esqueletos
- **WHEN** se elige «Lenta» en `/rendimiento` y se abre un podcast cuyos datos no están guardados
- **THEN** el esqueleto del detalle se ve al menos 3 s y después llega el detalle

#### Scenario: Con la red simulada sin conexión, la app sirve lo guardado y lo dice
- **WHEN** se elige «Sin conexión» después de haber visto el catálogo, y se abre el catálogo y luego un podcast que no está guardado
- **THEN** el catálogo se ve con los datos guardados, la cabecera dice «Sin conexión (simulada)», el podcast muestra su error con «Reintentar», y ninguna de las dos vistas hace una petición

#### Scenario: La red simulada sigue al recargar la pestaña
- **WHEN** se elige «Sin conexión» y se recarga la pestaña
- **THEN** la opción sigue elegida, la cabecera lo dice desde el arranque y un remote que aún no se había cargado muestra su aviso con «Reintentar»; al volver a «Normal», las peticiones salen sin espera

#### Scenario: Si la simulación de red no se descarga, la app sigue funcionando sin ella
- **WHEN** la descarga del código de la simulación falla
- **THEN** las peticiones y los remotes salen por el camino de siempre, sin quedarse esperando, y no se vuelve a pedir en bucle

#### Scenario: El control de red simulada se usa con el teclado
- **WHEN** se llega al control con el tabulador y se cambia de opción con las flechas
- **THEN** el grupo se anuncia con su nombre, cada opción mide al menos 44 px de alto y la opción elegida se aplica al momento

### Requirement: Borrar lo guardado en el dispositivo
`/rendimiento` SHALL reunir en un bloque «Probar la app» el control de la red simulada y dos botones: «Borrar datos guardados», que vacía los datos que la app guarda para abrir sin esperar, y «Borrar historial», que vacía lo que la predicción ha aprendido. Cada botón SHALL anunciar el resultado como mensaje de estado y MUST NOT mover el foco.

#### Scenario: Borrar los datos guardados desde la página de rendimiento hace que el siguiente podcast se pida a la red
- **WHEN** se abre un podcast, se pulsa «Borrar datos guardados» en `/rendimiento` y se vuelve a abrir el mismo podcast
- **THEN** se anuncia «Datos guardados borrados», el foco sigue en el botón, el podcast enseña su esqueleto y se pide a la red

#### Scenario: Borrar el historial desde la página de rendimiento quita las sugerencias del catálogo
- **WHEN** un podcast aparece en «Consultados a menudo» y se pulsa «Borrar historial» en `/rendimiento`
- **THEN** se anuncia «Historial borrado», el foco sigue en el botón, el historial del predictor queda vacío y el catálogo ya no muestra la sección, tampoco al recargar
