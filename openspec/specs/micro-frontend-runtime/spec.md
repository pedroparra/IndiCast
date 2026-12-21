# micro-frontend-runtime Specification

## Purpose

Define cómo la aplicación se compone de un shell y de microfrontends (remotes) cargados en tiempo de ejecución, de forma que cada remote se pueda desplegar por separado sin romper a los demás.

## Requirements

### Requirement: Carga de remotes en tiempo de ejecución
El shell SHALL cargar cada remote en tiempo de ejecución desde una URL definida en configuración de despliegue, sin necesidad de recompilar el shell cuando esa URL cambia.

#### Scenario: El shell monta un remote disponible
- **WHEN** el usuario abre una ruta que pertenece a un remote cuya URL responde
- **THEN** el shell muestra el contenido del remote dentro de su layout, con la cabecera del shell visible

#### Scenario: Cambiar la URL de un remote no requiere recompilar el shell
- **GIVEN** un build de producción del shell ya generado
- **WHEN** se cambia la URL del remote en la configuración de despliegue
- **THEN** el mismo build del shell carga el remote desde la nueva URL

### Requirement: Dependencias compartidas una sola vez
Las dependencias declaradas como compartidas (como mínimo, la librería de UI y su renderizador) SHALL descargarse una única vez por carga de página, sea cual sea el número de remotes montados. El shell SHALL proveerlas sin el código para consumirlas y pedirlas desde su HTML a la vez que su entrada.

#### Scenario: Un remote no empaqueta las dependencias compartidas
- **WHEN** se genera el build de producción de un remote
- **THEN** su salida no contiene ninguna copia de las dependencias compartidas

#### Scenario: Shell y remote comparten la misma instancia de la librería de UI
- **WHEN** el shell y un remote están montados en la misma página
- **THEN** ambos usan la misma instancia de la librería de UI, de modo que el estado y el contexto del shell son visibles desde el remote

#### Scenario: El shell provee las dependencias compartidas sin el código para consumirlas
- **WHEN** se genera el build de producción del shell
- **THEN** su entrada registra en el share scope la librería de UI, su renderizador y el contrato del shell, no incluye el código que elige versiones, y su HTML pide la librería de UI y el contrato del shell a la vez que la entrada

### Requirement: Aislamiento de fallos entre remotes
Si un remote no se puede descargar o lanza un error al renderizar, el shell SHALL seguir funcionando y mostrar, solo en el área de ese remote, un aviso con la opción de reintentar.

#### Scenario: Un remote que no responde muestra un aviso
- **WHEN** la URL de un remote no responde o devuelve un error
- **THEN** el shell muestra su cabecera y, en el área del remote, un aviso con un botón «Reintentar»

#### Scenario: Un error al renderizar un remote no tumba el shell
- **WHEN** un remote lanza una excepción mientras se renderiza
- **THEN** solo el área de ese remote muestra el aviso y el resto del shell sigue respondiendo

#### Scenario: Reintentar vuelve a cargar el remote sin recargar la página
- **GIVEN** un remote que falló y que ya vuelve a estar disponible
- **WHEN** el usuario pulsa «Reintentar»
- **THEN** el remote se muestra sin recargar la página completa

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

### Requirement: Esqueleto mientras se descarga el catálogo
Mientras el shell descarga el remote del catálogo, el área de la ruta `/` SHALL pintar el mismo armazón que el catálogo muestra mientras espera sus datos, con el esqueleto oculto al lector de pantalla y fuera del orden de tabulación. Al llegar el remote, el título y las filas MUST NOT cambiar de sitio.

#### Scenario: Mientras se descarga el remote del catálogo se ve su esqueleto
- **WHEN** se abre `/` y el código del catálogo tarda en llegar
- **THEN** el área muestra el título «Top 100 de podcasts de música», el estado «Cargando podcasts…» y filas de esqueleto ocultas al lector y sin foco

#### Scenario: Al llegar el remote del catálogo, su esqueleto no cambia de sitio
- **WHEN** llega el código del catálogo mientras sus datos aún no han llegado
- **THEN** el título y la primera fila de esqueleto están en la misma posición que en el esqueleto del shell, a 360 y a 1280 px
