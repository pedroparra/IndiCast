## ADDED Requirements

### Requirement: Esqueleto mientras carga el detalle
Mientras cargan los datos de un podcast, su detalle SHALL mostrar en su sitio el esqueleto de la barra lateral y de la tabla de episodios, o del episodio si la ruta es la de un episodio. El título de la vista SHALL decir que carga y SHALL ser lo único de esa parte que llega al lector de pantalla; el esqueleto no SHALL recibir el foco.

#### Scenario: Mientras carga el detalle se ve su esqueleto
- **WHEN** se abre el detalle de un podcast y sus datos aún no han llegado
- **THEN** se ven la barra lateral y la tabla en esqueleto, ocultas al lector de pantalla y sin foco, el título dice «Cargando el podcast» y, al llegar los datos, el detalle real sustituye al esqueleto
