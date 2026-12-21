# client-routing Specification

## Purpose

Navegación del shell sin recargar la página: qué remote atiende cada ruta, cómo se comportan los enlaces y el historial del navegador, y qué pasa con el foco y el título al cambiar de vista.

## Requirements

### Requirement: Rutas sin recargar la página
El shell SHALL atender las rutas `/`, `/podcast/{podcastId}` y `/podcast/{podcastId}/episode/{episodeId}` sin `#` en la URL. Un enlace interno SHALL cambiar de vista sin recargar la página. Los botones de atrás y adelante del navegador SHALL cambiar de vista. Abrir cualquiera de esas URLs directamente SHALL mostrar su vista, tanto en desarrollo como en producción.

#### Scenario: Un enlace interno cambia de vista sin recargar la página
- **WHEN** se pulsa un enlace a otra ruta de la app
- **THEN** se muestra la nueva vista, la URL cambia y la página no se recarga

#### Scenario: Un enlace pulsado con una tecla modificadora no se intercepta
- **WHEN** se pulsa un enlace interno con Ctrl, Meta, Mayúsculas o el botón central
- **THEN** el shell no cambia de vista y deja actuar al navegador

#### Scenario: Atrás y adelante del navegador cambian de vista
- **WHEN** tras navegar a un detalle se pulsa atrás y después adelante
- **THEN** se muestra la vista anterior y después de nuevo el detalle, sin recargar la página

#### Scenario: Abrir directamente la URL de un episodio muestra su detalle
- **WHEN** se abre en una pestaña nueva la URL de un episodio
- **THEN** se muestra el detalle de ese episodio

### Requirement: Cada ruta, a su remote
Cada ruta SHALL corresponder a un remote. Navegar entre dos rutas del mismo remote SHALL NOT volver a descargarlo. Una ruta que no existe SHALL mostrar una vista «Página no encontrada» con un enlace a la vista principal, sin cargar ningún remote.

#### Scenario: Navegar entre dos vistas del mismo remote no lo descarga de nuevo
- **WHEN** se navega del detalle de un podcast al de uno de sus episodios
- **THEN** el remote del detalle no se vuelve a descargar

#### Scenario: Una ruta desconocida muestra una página no encontrada
- **WHEN** se abre una URL que no corresponde a ninguna ruta
- **THEN** se muestra «Página no encontrada» con un enlace a la vista principal y no se descarga ningún remote

### Requirement: Foco y título al navegar
Al cambiar de vista, el foco del teclado SHALL pasar al título principal de la nueva vista y el título del documento SHALL nombrarla. Con teclado físico, la persona sigue donde está el contenido nuevo y un lector de pantalla anuncia la vista. Al volver atrás, la vista SHALL aparecer en la posición en que se dejó y el foco SHALL volver al enlace por el que se salió, si sigue en ella.

#### Scenario: Al navegar, el foco pasa al título de la nueva vista
- **WHEN** se activa con el teclado un enlace a otra vista
- **THEN** cuando la vista termina de cargar, el foco está en su título principal

#### Scenario: El título del documento nombra la vista
- **WHEN** se muestra el detalle de un podcast
- **THEN** el título del documento empieza por el nombre del podcast y termina en «IndiCast»

#### Scenario: Volver atrás devuelve el foco al enlace que se abrió
- **WHEN** se abre con el teclado un podcast desde la mitad de la lista y se vuelve atrás
- **THEN** la lista aparece en la misma posición, sin aviso de carga, y el foco está en el enlace de ese podcast
