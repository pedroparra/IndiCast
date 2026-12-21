# Spec Delta

## ADDED Requirements

### Requirement: Preparación de un remote antes de abrirlo
El shell SHALL poder preparar una ruta antes de abrirla: descargar su remote y pedir, atribuidos a ese remote, los datos que el remote declare para esa ruta. Declarar datos SHALL ser opcional. Una preparación que falla MUST NOT afectar a la vista actual. Un remote ya preparado SHALL mostrarse sin aviso de carga.

#### Scenario: Preparar una ruta descarga su remote y pide los datos que declara
- **WHEN** el shell prepara la ruta de un podcast
- **THEN** descarga el remote del detalle y hace prefetch de los datos que ese remote declara para ese podcast, atribuidos al remote

#### Scenario: Un remote que no declara sus datos se prepara solo con su código
- **WHEN** el shell prepara una ruta cuyo remote no declara datos
- **THEN** descarga el remote y no hace ninguna petición de datos

#### Scenario: Un remote ya preparado se muestra sin aviso de carga
- **GIVEN** un remote ya preparado
- **WHEN** se abre una de sus rutas
- **THEN** su contenido aparece en el primer render, sin el aviso de carga

#### Scenario: Una preparación que falla no afecta a la vista actual
- **WHEN** falla la descarga del remote o la de sus datos al prepararlo
- **THEN** la vista actual sigue igual y sin avisos, y abrir la ruta después la carga como siempre, con su reintento
