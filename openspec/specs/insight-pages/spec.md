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
`/rendimiento` SHALL mostrar, leídas del cliente de datos y sin peticiones propias, las peticiones por MFE y por origen, los prefetch de la predicción con sus aciertos, el tiempo ahorrado y los bytes sin usar, y las peticiones duplicadas con los MFEs que las lanzaron. Los datos SHALL actualizarse solos mientras la página está visible.

#### Scenario: La página de rendimiento muestra las peticiones de la sesión por MFE y por origen
- **WHEN** el cliente de datos ha resuelto peticiones de varios MFEs desde la red, la caché o uniéndose a otra en curso
- **THEN** la página muestra una fila por MFE con el número de peticiones de cada origen

#### Scenario: La página de rendimiento muestra los prefetch y sus aciertos
- **WHEN** la predicción ha hecho prefetch de varios destinos y alguna vista los ha usado
- **THEN** la página muestra los prefetch, los aciertos, el tiempo ahorrado y los bytes que ninguna vista ha usado

#### Scenario: La página de rendimiento muestra las peticiones duplicadas con los MFEs que las lanzaron
- **WHEN** la capa de datos ha avisado de una URL pedida con dos claves
- **THEN** la página muestra la URL y los MFEs que la pidieron, y sin avisos dice que no hay peticiones duplicadas

#### Scenario: Los datos de la página de rendimiento se actualizan solos mientras está visible
- **WHEN** el cliente de datos registra una petición nueva con la página abierta y visible
- **THEN** la página la refleja sin recargarse, y con la página oculta no vuelve a leer los datos

### Requirement: Peso y Web Vitals medidos en el dispositivo
`/rendimiento` SHALL mostrar el JavaScript que ha descargado el dispositivo por cada pieza y las Web Vitals de la página (LCP, CLS e INP) con su valoración. Lo que el navegador no pueda medir MUST decirse en vez de mostrarse como cero.

#### Scenario: La página de rendimiento muestra el JavaScript descargado por cada pieza
- **WHEN** el navegador ha descargado scripts del shell y de los remotes
- **THEN** la página suma los bytes transferidos de cada pieza, y si el navegador no los expone lo dice

#### Scenario: Las Web Vitals se muestran con su valoración y, sin soporte del navegador, se dice
- **WHEN** el navegador informa de LCP, CLS o INP
- **THEN** la página muestra cada valor con su valoración (bueno, mejorable o malo), y la métrica que no llega dice que no hay medida
