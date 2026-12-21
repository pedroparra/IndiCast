# podcast-detail Specification

## Purpose

El detalle de podcast y el de episodio: barra lateral común, lista de episodios, descripción en HTML saneado, reproductor nativo y datos compartidos con el catálogo para que ninguna navegación repita una petición.

## Requirements

### Requirement: Detalle de podcast
El detalle de un podcast SHALL mostrar una barra lateral con portada, título, autor y descripción, y una sección principal con el número de episodios y una tabla de episodios con título, fecha de publicación y duración. Cada episodio SHALL enlazar a su detalle. La tabla SHALL poder ordenarse por fecha y por duración. La vista SHALL decir cuándo se actualizaron sus datos.

#### Scenario: El detalle muestra la barra lateral y los episodios con fecha y duración
- **WHEN** se abre el detalle de un podcast del top 100
- **THEN** se muestran su portada, título, autor y descripción, el número de episodios y cada episodio con título, fecha y duración, enlazado a su detalle

#### Scenario: Un podcast fuera del top 100 se muestra sin descripción
- **WHEN** se abre el detalle de un podcast que existe pero no está en el top 100
- **THEN** se muestran su portada, título, autor y episodios, sin descripción y sin error

#### Scenario: Un podcast que no existe se explica
- **WHEN** se abre el detalle de un identificador de podcast que no existe
- **THEN** se muestra un mensaje que lo explica, con un enlace a la vista principal

### Requirement: Tabla de episodios estable y legible
El orden elegido en la tabla SHALL conservarse al volver de un episodio, y unos datos nuevos con los mismos episodios SHALL NOT deshacerlo ni mover el foco. Los títulos de los episodios SHALL leerse completos también en una pantalla de 360 px de ancho.

#### Scenario: Volver de un episodio conserva el orden de la tabla
- **WHEN** se ordena la tabla, se abre un episodio con el teclado y se vuelve atrás
- **THEN** la tabla sigue ordenada igual y el foco está, a la vista, en el enlace del episodio abierto

#### Scenario: Datos nuevos iguales no deshacen el orden de la tabla
- **WHEN** la tabla está ordenada y llegan datos nuevos con los mismos episodios
- **THEN** la tabla sigue siendo la misma, con su orden y su foco

#### Scenario: Los títulos de los episodios se leen completos en una pantalla estrecha
- **WHEN** se abre el detalle de un podcast en una pantalla de 360 px de ancho
- **THEN** ningún título de episodio queda cortado: los largos ocupan varias líneas y la página no hace scroll horizontal

### Requirement: Detalle de episodio
El detalle de un episodio SHALL mostrar la misma barra lateral, cuya portada, título y autor enlazan al detalle del podcast, y una sección principal con el título del episodio, un reproductor de audio nativo y su descripción. El reproductor SHALL NOT descargar audio hasta que se pulse reproducir. Si el audio no se puede cargar, la vista SHALL decirlo junto al reproductor, en un aviso que se anuncie, y SHALL ofrecer un enlace para abrir el audio en otra pestaña.

#### Scenario: La barra lateral del episodio enlaza al detalle del podcast
- **WHEN** se pulsa el título del podcast en la barra lateral de un episodio
- **THEN** se navega al detalle de ese podcast

#### Scenario: El reproductor no descarga audio hasta que se pulsa reproducir
- **WHEN** se abre el detalle de un episodio
- **THEN** se muestra un reproductor de audio nativo con controles y no se descarga audio

#### Scenario: Un episodio que no existe se explica
- **WHEN** se abre el detalle de un episodio que no está entre los episodios del podcast
- **THEN** se muestra un mensaje que lo explica, con un enlace al detalle del podcast

#### Scenario: Si el audio no se puede cargar, se dice y se ofrece abrirlo en otra pestaña
- **WHEN** se pulsa reproducir y el navegador no puede cargar el audio (bloqueado, sin red o con un formato que no admite)
- **THEN** junto al reproductor aparece un aviso que se anuncia y que dice que no se ha podido cargar, con un enlace a la URL del audio que se abre en otra pestaña, y al pasar a otro episodio el aviso desaparece

### Requirement: Descripción en HTML saneado
La descripción de un episodio SHALL interpretar su HTML de formato (párrafos, saltos de línea, énfasis, listas y enlaces). Ningún script, manejador de eventos, estilo ni enlace `javascript:` de la descripción SHALL llegar a la página. Una descripción en texto plano SHALL conservar sus saltos de línea.

#### Scenario: La descripción interpreta su HTML de formato
- **WHEN** la descripción contiene párrafos, negritas, listas y enlaces
- **THEN** se muestran con ese formato y los enlaces se abren fuera de la app

#### Scenario: Un script o un manejador de eventos de la descripción no llega a la página
- **WHEN** la descripción contiene un `<script>`, un atributo `onerror` o un atributo `style`
- **THEN** ninguno aparece en la página y no se ejecuta nada

#### Scenario: Un enlace javascript: de la descripción no llega a la página
- **WHEN** la descripción contiene un enlace con `href="javascript:…"`
- **THEN** el enlace no conserva ese destino

#### Scenario: Una descripción en texto plano conserva sus saltos de línea
- **WHEN** la descripción es texto sin etiquetas con varias líneas
- **THEN** cada línea se muestra en su propia línea

### Requirement: Datos compartidos entre vistas y remotes
Las vistas SHALL pedir sus datos a la capa de datos con claves versionadas por forma de los datos, de modo que el catálogo y el detalle compartan las mismas peticiones. Abrir un episodio desde el detalle de su podcast SHALL NOT generar peticiones de datos.

#### Scenario: Abrir un episodio desde su podcast no genera peticiones
- **WHEN** desde el detalle de un podcast se abre uno de sus episodios
- **THEN** no se hace ninguna petición de datos

#### Scenario: El catálogo y el detalle comparten la petición del top 100
- **WHEN** se abre directamente el detalle de un podcast y después se navega a la vista principal
- **THEN** el top 100 se ha pedido una sola vez y el registro lo atribuye al remote del detalle

### Requirement: Volver desde el detalle
El detalle de podcast SHALL mostrar, antes de su contenido, un enlace «Volver al catálogo», y el detalle de episodio, un enlace «Volver al podcast». Los dos SHALL ser enlaces para volver: si la persona llegó desde su destino, este aparece tal como lo dejó (el filtro del catálogo, el orden de la tabla, la posición y el foco en el elemento que abrió). Cada uno SHALL tener un objetivo táctil de al menos 44 px y foco visible, y su flecha SHALL ser decorativa, sin llegar al lector de pantalla.

#### Scenario: Desde un episodio se vuelve al podcast con la tabla como estaba
- **WHEN** se ordena la tabla de episodios por duración, se abre un episodio con el teclado y se activa «Volver al podcast»
- **THEN** el detalle del podcast muestra la tabla ordenada por duración, sin aviso de carga, y el foco está en el enlace de ese episodio

#### Scenario: Desde un podcast se vuelve al catálogo con su filtro
- **WHEN** se filtra el catálogo, se abre un podcast de los resultados y se activa «Volver al catálogo»
- **THEN** el catálogo muestra el mismo filtro y los mismos resultados, y el foco está en el enlace del podcast que se abrió

### Requirement: Esqueleto mientras carga el detalle
Mientras cargan los datos de un podcast, su detalle SHALL mostrar en su sitio el esqueleto de la barra lateral y de la tabla de episodios, o del episodio si la ruta es la de un episodio. El título de la vista SHALL decir que carga y SHALL ser lo único de esa parte que llega al lector de pantalla; el esqueleto no SHALL recibir el foco.

#### Scenario: Mientras carga el detalle se ve su esqueleto
- **WHEN** se abre el detalle de un podcast y sus datos aún no han llegado
- **THEN** se ven la barra lateral y la tabla en esqueleto, ocultas al lector de pantalla y sin foco, el título dice «Cargando el podcast» y, al llegar los datos, el detalle real sustituye al esqueleto
