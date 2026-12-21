## ADDED Requirements

### Requirement: Esqueleto mientras carga el catálogo
Mientras cargan los datos del catálogo, la vista SHALL mostrar filas de esqueleto con la forma de las filas reales en lugar de la lista. Las filas de esqueleto SHALL quedar fuera del árbol de accesibilidad y no SHALL recibir el foco; el estado de la vista SHALL seguir diciendo que carga. Cuando llegan los datos, la lista SHALL ocupar su lugar.

#### Scenario: Mientras carga el catálogo se ven filas de esqueleto
- **WHEN** se abre el catálogo y sus datos aún no han llegado
- **THEN** se ven filas de esqueleto, ocultas al lector de pantalla y sin foco, el estado dice «Cargando podcasts…» y, al llegar los datos, la lista sustituye al esqueleto
