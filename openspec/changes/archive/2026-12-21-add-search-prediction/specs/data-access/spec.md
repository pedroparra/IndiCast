# Spec Delta

## ADDED Requirements

### Requirement: Prefetch sin competir con las vistas
La capa de datos SHALL permitir hacer prefetch de un recurso para una vista que aún no está abierta. El prefetch SHALL pedirse con prioridad baja salvo que sea urgente. MUST NOT reintentarse, ni pedir un recurso fresco en caché, ni duplicar una petición en curso. SHALL quedar marcado en el registro con sus bytes. Su fallo MUST NOT verse salvo que una vista ya espere ese recurso: entonces la vista SHALL hacer su petición normal.

#### Scenario: Un prefetch se pide con prioridad baja y queda marcado en el registro
- **WHEN** se hace prefetch de un recurso que no está en caché
- **THEN** la petición sale con prioridad baja, y el registro la marca como prefetch atribuido a su microfrontend, con sus bytes

#### Scenario: Un recurso fresco en caché no se vuelve a pedir al hacer prefetch
- **WHEN** se hace prefetch de un recurso guardado hace menos de su antigüedad máxima, o uno que ya se está pidiendo
- **THEN** no se hace ninguna petición nueva

#### Scenario: Un prefetch fallido no reintenta ni muestra error
- **WHEN** un prefetch falla y ninguna vista espera ese recurso
- **THEN** no se reintenta y el estado del recurso no muestra ningún error

#### Scenario: Si un prefetch falla mientras una vista lo espera, la vista hace su petición normal
- **WHEN** una vista se une a un prefetch en curso y el prefetch falla
- **THEN** la capa de datos lanza la petición normal, con sus reintentos, y la vista muestra sus datos o su error como siempre

### Requirement: Métricas de prefetch
La capa de datos SHALL contar en cada sesión los prefetch de red y cuántos usó después una vista (aciertos). También SHALL contar el tiempo de espera que ahorraron, sus bytes y los bytes de los que aún no se han usado. SHALL exponer estas métricas para la depuración remota.

#### Scenario: Las métricas de prefetch cuentan aciertos, tiempo ahorrado y bytes sin usar
- **GIVEN** dos recursos con prefetch
- **WHEN** una vista usa uno de ellos, desde la caché o uniéndose a su petición en curso
- **THEN** las métricas cuentan 2 prefetch y 1 acierto, el tiempo ahorrado, y los bytes del otro como bytes sin usar, y las mismas cifras se leen en el diagnóstico global

## MODIFIED Requirements

### Requirement: Indicador de carga
Mientras haya peticiones de red que una vista espera, la cabecera SHALL mostrar el indicador de carga. Las respuestas servidas desde la caché y los prefetch que ninguna vista espera MUST NOT activarlo.

#### Scenario: La cabecera indica que hay datos cargando
- **WHEN** hay una petición de red en curso
- **THEN** la cabecera muestra el indicador de carga, que desaparece al terminar la petición y no aparece para datos servidos desde la caché

#### Scenario: Un prefetch no enciende el indicador de carga hasta que una vista lo espera
- **WHEN** hay un prefetch en curso
- **THEN** la cabecera no muestra el indicador, y lo muestra desde que una vista se une a esa petición hasta que termina
