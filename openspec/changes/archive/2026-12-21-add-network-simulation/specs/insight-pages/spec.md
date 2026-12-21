## ADDED Requirements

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
