# Spec Delta

## Purpose

Define cómo la aplicación pide, comparte, cachea y atribuye los datos de red, para que ningún recurso se pida más veces de las necesarias, que los datos sigan disponibles con mala conexión y que cada petición pueda rastrearse hasta el microfrontend que la lanzó.

## ADDED Requirements

### Requirement: Una sola petición por recurso en curso
Las peticiones de un mismo recurso que coinciden en el tiempo SHALL compartir una única petición de red, vengan del mismo microfrontend o de varios.

#### Scenario: Dos microfrontends que piden el mismo recurso a la vez generan una sola petición
- **WHEN** dos microfrontends piden el mismo recurso mientras la primera petición sigue en curso
- **THEN** sale una sola petición de red y ambos reciben los mismos datos

#### Scenario: Montar dos veces un componente no duplica la petición
- **WHEN** un componente que pide un recurso se monta dos veces seguidas, como hace el modo estricto de React en desarrollo
- **THEN** sale una sola petición de red

### Requirement: Caché persistente con antigüedad máxima
Cada recurso SHALL guardarse en el dispositivo con la fecha en que se obtuvo y una antigüedad máxima declarada por quien lo pide. Un recurso dentro de su antigüedad máxima MUST servirse sin red, también tras recargar la página.

#### Scenario: Un recurso pedido hace menos de su antigüedad máxima se sirve sin red
- **WHEN** se pide un recurso que se obtuvo hace menos de su antigüedad máxima, aunque sea en una carga anterior de la página
- **THEN** se sirve desde el dispositivo sin ninguna petición de red

#### Scenario: Mientras se refresca un recurso caducado, se muestran los datos guardados
- **WHEN** se pide un recurso guardado que superó su antigüedad máxima
- **THEN** se muestran de inmediato los datos guardados con su antigüedad, se pide de nuevo a la red y se sustituyen al llegar la respuesta

#### Scenario: Si el almacenamiento se llena, se descartan los recursos más antiguos
- **WHEN** guardar un recurso nuevo supera el espacio disponible en el dispositivo
- **THEN** se descartan los recursos guardados más antiguos hasta que cabe, sin que falle la petición

### Requirement: Datos disponibles sin conexión
Si la red no está disponible o la petición falla, la capa de datos SHALL ofrecer los últimos datos guardados, marcados como desactualizados y con su antigüedad. Sin datos guardados, SHALL informar del error de forma comprensible.

#### Scenario: Sin conexión se muestran los últimos datos guardados
- **WHEN** se pide un recurso caducado sin conexión, o la petición falla
- **THEN** se ofrecen los últimos datos guardados marcados como desactualizados, y no se intenta la red mientras el navegador esté sin conexión

#### Scenario: Al recuperar la conexión o volver a la app se refrescan los recursos caducados en uso
- **WHEN** el navegador recupera la conexión, o la app vuelve a ser visible, y hay en pantalla recursos caducados
- **THEN** se vuelven a pedir esos recursos, y solo esos

#### Scenario: Sin datos guardados ni conexión, el error se explica
- **WHEN** se pide un recurso que nunca se ha guardado y la petición falla
- **THEN** el estado del recurso indica el error con un mensaje en español, y se puede reintentar

### Requirement: Reintentos con espera creciente y aleatoria
Los fallos transitorios (de red, por tiempo agotado, 5xx o 429) SHALL reintentarse un número limitado de veces con una espera que crece en cada intento e incluye un componente aleatorio. Los errores del cliente (4xx salvo 429) MUST NOT reintentarse.

#### Scenario: Un fallo transitorio se reintenta con espera creciente y aleatoria
- **WHEN** una petición falla con un error 503 y el reintento tiene éxito
- **THEN** los datos llegan tras reintentar, y la espera de cada reintento es mayor que la anterior y varía entre peticiones

#### Scenario: Un error del cliente no se reintenta
- **WHEN** una petición falla con un error 404
- **THEN** no se reintenta y el error llega a quien pidió el recurso

### Requirement: Revalidación sin volver a descargar
Si el servidor identificó la versión de un recurso, al refrescarlo la capa de datos SHALL preguntar si ha cambiado y, si no, conservar los datos guardados renovando su fecha.

#### Scenario: Un recurso sin cambios se revalida sin volver a descargarlo
- **WHEN** se refresca un recurso que el servidor entregó con `ETag` y el servidor responde que no ha cambiado
- **THEN** se conservan los datos guardados con la fecha renovada, sin descargarlos de nuevo

### Requirement: Atribución de cada petición
Cada petición SHALL quedar registrada con el microfrontend que la lanzó, el recurso, su resultado (red, caché, compartida, datos guardados o error) y su duración, sin que el microfrontend tenga que declararlo. La capa de datos SHALL señalar los indicios de peticiones duplicadas.

#### Scenario: Cada petición queda atribuida al microfrontend que la lanzó
- **WHEN** dos microfrontends piden recursos
- **THEN** el registro de peticiones indica para cada una el microfrontend, el recurso, el resultado y la duración, y las estadísticas cuentan las peticiones evitadas por microfrontend

#### Scenario: La misma URL pedida con claves distintas se señala
- **WHEN** dos peticiones con claves distintas van a la misma URL
- **THEN** se registra un aviso que nombra la URL, las dos claves y sus microfrontends

#### Scenario: El registro de peticiones no crece sin límite
- **WHEN** se registran más peticiones que el máximo del registro
- **THEN** se conservan solo las más recientes, y las estadísticas siguen contando todas

#### Scenario: Una petición hecha fuera de la capa de datos se señala
- **WHEN** el navegador hace una petición de datos que no ha pasado por la capa de datos
- **THEN** se registra como petición sin atribuir, con su URL

### Requirement: Atribución hacia el backend
Las peticiones a los orígenes configurados como propios SHALL llevar el microfrontend que las lanza y un identificador único de petición. A los demás orígenes MUST NOT enviarse esas cabeceras.

#### Scenario: Las peticiones a un backend propio llevan el microfrontend y un identificador
- **WHEN** un microfrontend pide un recurso a un origen configurado como propio
- **THEN** la petición lleva la cabecera del microfrontend y un identificador de petición distinto en cada una, y una petición a otro origen no lleva ninguna de las dos

### Requirement: Un único cliente de datos
El shell SHALL crear un único cliente de datos y compartirlo con todos los microfrontends. Los microfrontends MUST NOT crear el suyo: el lint MUST rechazar que un remote importe el código de la capa de datos.

#### Scenario: Un remote que importa el código de la capa de datos se rechaza
- **WHEN** el código de un remote importa algo que no sea un tipo de la capa de datos
- **THEN** el lint falla y explica que los datos se piden a través del shell

### Requirement: Indicador de carga
Mientras haya peticiones de red en curso, la cabecera SHALL mostrar el indicador de carga. Las respuestas servidas desde la caché MUST NOT activarlo.

#### Scenario: La cabecera indica que hay datos cargando
- **WHEN** hay una petición de red en curso
- **THEN** la cabecera muestra el indicador de carga, que desaparece al terminar la petición y no aparece para datos servidos desde la caché
