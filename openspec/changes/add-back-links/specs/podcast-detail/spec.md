## ADDED Requirements

### Requirement: Volver desde el detalle
El detalle de podcast SHALL mostrar, antes de su contenido, un enlace «Volver al catálogo», y el detalle de episodio, un enlace «Volver al podcast». Los dos SHALL ser enlaces para volver: si la persona llegó desde su destino, este aparece tal como lo dejó (el filtro del catálogo, el orden de la tabla, la posición y el foco en el elemento que abrió). Cada uno SHALL tener un objetivo táctil de al menos 44 px y foco visible, y su flecha SHALL ser decorativa, sin llegar al lector de pantalla.

#### Scenario: Desde un episodio se vuelve al podcast con la tabla como estaba
- **WHEN** se ordena la tabla de episodios por duración, se abre un episodio con el teclado y se activa «Volver al podcast»
- **THEN** el detalle del podcast muestra la tabla ordenada por duración, sin aviso de carga, y el foco está en el enlace de ese episodio

#### Scenario: Desde un podcast se vuelve al catálogo con su filtro
- **WHEN** se filtra el catálogo, se abre un podcast de los resultados y se activa «Volver al catálogo»
- **THEN** el catálogo muestra el mismo filtro y los mismos resultados, y el foco está en el enlace del podcast que se abrió
