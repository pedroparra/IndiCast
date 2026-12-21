## ADDED Requirements

### Requirement: Enlaces para volver
Un enlace para volver SHALL ser un enlace normal a su destino, que se puede abrir en otra pestaña con una tecla modificadora. Al activarlo, si la vista anterior de la app tiene la ruta de su destino, SHALL volver a ella por el historial, tal como se dejó. Si no, SHALL navegar a su destino sin salir de la app.

#### Scenario: Un enlace para volver regresa por el historial si la vista anterior es su destino
- **WHEN** se navega de una vista A con parámetros de búsqueda a una vista B y se activa en B un enlace para volver cuyo destino es la ruta de A
- **THEN** la URL vuelve a ser la de A con sus parámetros, el historial no tiene una entrada nueva y el foco está en el enlace por el que se salió de A

#### Scenario: Un enlace para volver sin historial previo lleva a su destino sin salir de la app
- **WHEN** se abre una vista directamente por su URL y se activa un enlace para volver
- **THEN** se muestra la vista de destino sin recargar la página y, con el Atrás del navegador, se vuelve a la vista por la que se entró
