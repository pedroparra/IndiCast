# audio-player Specification

## Purpose

El audio de un episodio sigue sonando al cambiar de vista. La página del episodio solo tiene un botón para reproducirlo; el reproductor es una barra fija abajo, en todas las vistas, con sus controles. Los controles del sistema muestran el episodio y lo controlan.

## Requirements

### Requirement: El audio sigue al cambiar de vista
El audio de un episodio SHALL seguir sonando al navegar a cualquier otra vista de la app. Reproducir otro episodio MUST parar el anterior. Si la barra no se ha podido descargar, el audio MUST pararse al salir de la página del episodio: nunca suena sin controles.

#### Scenario: Al salir del episodio, el audio sigue y la barra lo controla
- **WHEN** se reproduce un episodio desde su página y se navega al catálogo
- **THEN** el audio sigue sonando sin cortes y la barra, que apareció al pulsar reproducir, sigue abajo con su portada, su título y su podcast

#### Scenario: Al volver al episodio que suena, su botón lo pausa
- **WHEN** suena un episodio y se pulsa su título en la barra
- **THEN** se abre su página con el audio sonando sin cortes, la barra sigue abajo y el botón de la página dice «Pausar» y lo pausa

#### Scenario: Reproducir otro episodio para el anterior
- **WHEN** suena un episodio y se reproduce otro desde su página
- **THEN** el primero se para y la barra muestra el segundo

#### Scenario: Si la barra del reproductor no se descarga, el audio se para al salir del episodio
- **WHEN** suena un episodio, la barra no se ha podido descargar y se navega al catálogo
- **THEN** el audio se para, no aparece ninguna barra y el catálogo funciona

### Requirement: Barra del reproductor
Mientras haya un episodio cargado, la app SHALL mostrar abajo, en todas las vistas, una barra de una sola fila y de menos del 12 % del alto de la ventana. SHALL tener la portada, el título del episodio enlazado a su página, el nombre del podcast, retroceder 15 s, reproducir o pausar y cerrar; donde quepan, avanzar 30 s y un control de posición. SHALL decir, también al lector de pantalla, si el audio carga o no ha cargado. MUST NOT tapar el contenido y SHALL usarse con el teclado.

#### Scenario: La barra del reproductor se usa con el teclado y no tapa el contenido
- **WHEN** suena un episodio y se recorre la vista con el tabulador hasta el final
- **THEN** el foco llega a los botones de la barra, cada uno mide al menos 44 px, pausar y reanudar funcionan con Intro y el último elemento de la vista queda por encima de la barra

#### Scenario: Mientras el audio carga, la barra lo dice
- **WHEN** se pulsa reproducir y el audio tarda en llegar
- **THEN** la barra dice «Cargando el audio…», también al lector de pantalla, y al empezar a sonar vuelve a mostrar el podcast

#### Scenario: Saltar a otro punto del episodio desde la barra
- **WHEN** en una pantalla ancha se mueve con las flechas el control de posición de la barra
- **THEN** el audio salta a ese punto y el control dice en palabras en qué minuto está y cuánto dura el episodio

#### Scenario: Cerrar la barra para el audio
- **WHEN** se pulsa «Cerrar el reproductor» en la barra
- **THEN** el audio se para, la barra desaparece y el foco no cae en `<body>`

### Requirement: Controles del sistema
Mientras suena un episodio, la app SHALL informar al sistema del título, el podcast y la portada, y SHALL responder a reproducir, pausar, retroceder y avanzar desde sus controles.

#### Scenario: El sistema muestra el episodio que suena y responde a sus controles
- **WHEN** se reproduce un episodio y el sistema pide pausar y retroceder
- **THEN** el sistema conoce su título, su podcast y su portada, el audio se pausa y retrocede 15 s
