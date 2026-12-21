# delivery-pipeline Specification

## Purpose

Define qué comprobaciones automáticas tiene que superar cualquier cambio, lo escriba una persona o una IA, antes de integrarse, y cómo se mantiene la trazabilidad entre los escenarios de las specs y los tests.

## Requirements

### Requirement: Comprobaciones obligatorias en CI
Cada pull request y cada push a la rama principal SHALL ejecutar lint, comprobación de tipos, tests, build de producción, budgets de tamaño y validación estricta de specs, y cualquier fallo MUST bloquear el cambio.

#### Scenario: Un error de tipos bloquea el cambio
- **WHEN** un cambio introduce un error de tipos
- **THEN** CI falla en el paso de comprobación de tipos

#### Scenario: Una spec mal formada bloquea el cambio
- **WHEN** una spec o un cambio contiene un escenario sin paso WHEN y THEN
- **THEN** CI falla en el paso de validación de specs

### Requirement: Trazabilidad entre escenarios y tests
Cada escenario de las specs principales MUST tener al menos un test o un paso de CI que lleve su título exacto. La misma comprobación SHALL poder ejecutarse sobre un cambio concreto antes de archivarlo.

#### Scenario: Un escenario sin test bloquea el cambio
- **WHEN** una spec principal contiene un escenario cuyo título no aparece en ningún test ni paso de CI
- **THEN** CI falla y lista el escenario y la spec a la que pertenece

#### Scenario: Un paso de CI anotado cubre un escenario
- **WHEN** un paso del workflow de CI está anotado con el título exacto de un escenario
- **THEN** ese escenario cuenta como cubierto

#### Scenario: Comprobar la cobertura de un cambio antes de archivarlo
- **WHEN** se ejecuta la comprobación indicando un cambio activo
- **THEN** informa de los escenarios de ese cambio que aún no tienen test

### Requirement: Peticiones de red solo desde la capa de datos
El lint SHALL rechazar cualquier llamada de red directa fuera del paquete de la capa de datos, para que todas las peticiones pasen por el punto que las deduplica y las atribuye.

#### Scenario: Una llamada de red directa fuera de la capa de datos se rechaza
- **WHEN** un archivo fuera del paquete de la capa de datos usa `fetch` o `XMLHttpRequest`
- **THEN** el lint falla e indica que la petición debe hacerse a través de la capa de datos

### Requirement: Sin código ni dependencias sin usar
El pipeline SHALL fallar cuando haya dependencias declaradas que nada importa, exports que nadie usa o archivos huérfanos.

#### Scenario: Una dependencia sin usar bloquea el cambio
- **WHEN** un `package.json` declara una dependencia que ningún archivo importa
- **THEN** CI falla y nombra la dependencia y el paquete
