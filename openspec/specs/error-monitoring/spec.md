# error-monitoring Specification

## Purpose

Define cómo la app recoge los errores desde el arranque y los envía al servicio de monitorización: atribuidos al microfrontend que los causó, con lo necesario para reconstruir qué pasó, sin datos personales, sin cargar el arranque y sin que muchos dispositivos que fallan a la vez desborden la red ni el servicio.

## Requirements

### Requirement: Errores recogidos desde el arranque

La app SHALL recoger los errores desde antes del primer render: los errores globales, las promesas rechazadas sin gestionar, los errores de renderizado que llegan a la raíz y los de cada remote. El código que los envía SHALL descargarse solo cuando haya algo que enviar, y los errores de antes SHALL enviarse en cuanto llegue. Sin un destino configurado en despliegue, la app SHALL NOT descargar ese código ni enviar nada.

#### Scenario: Un error de antes de que llegue el código de envío se envía al llegar

- **WHEN** ocurre un error antes de que el código de envío se haya descargado
- **THEN** el error queda guardado y se envía, con su contexto, en cuanto ese código llega

#### Scenario: Sin errores no se descarga el código de monitorización

- **WHEN** una persona usa la app sin que ocurra ningún error, con un destino configurado
- **THEN** la app no descarga el código de monitorización ni envía nada

#### Scenario: Sin destino configurado no se envía nada

- **WHEN** ocurre un error y la configuración de despliegue no tiene destino de monitorización
- **THEN** no se descarga el código de monitorización ni sale ninguna petición

#### Scenario: Un chunk diferido que no llega se envía como aviso

- **WHEN** no se puede descargar una pieza que la app carga después del primer render
- **THEN** se envía un aviso que nombra la pieza y la app sigue funcionando sin ella

### Requirement: Atribución al microfrontend

Cada evento SHALL llevar el microfrontend al que se atribuye, con el mismo nombre que usa la atribución de peticiones:

- el remote que falló, cuando se sabe;
- en un error global, el remote que sirve el marco más reciente de la pila que sea de un remote;
- si no es ninguno, el shell.

#### Scenario: Un remote que falla se envía con su nombre

- **WHEN** el código de un remote falla al cargarse o al renderizarse
- **THEN** su área muestra el aviso de siempre y el evento enviado lleva el nombre de ese remote

#### Scenario: Un error global se atribuye al remote que sirve su código

- **WHEN** salta un error sin capturar con marcos de la pila en archivos servidos por un remote, aunque el más reciente sea del shell
- **THEN** el evento lleva el nombre de ese remote; si ningún marco es de un remote, lleva el del shell

### Requirement: Contexto para reconstruir el error

Cada evento SHALL llevar como migas las últimas navegaciones y las últimas peticiones de la capa de datos, con su microfrontend, origen, estado y duración. Ningún evento SHALL llevar datos personales ni la búsqueda de una URL.

#### Scenario: Un evento lleva las navegaciones y peticiones previas, sin búsquedas

- **WHEN** se envía un evento después de navegar con una búsqueda y de que la capa de datos haya hecho peticiones
- **THEN** el evento lleva esas navegaciones y peticiones como migas, ninguna URL del evento lleva la búsqueda y no lleva datos de la persona

### Requirement: Envío acotado

La app SHALL enviar como mucho 10 eventos por carga de página, SHALL NOT repetir el mismo error seguido y SHALL aplicar el muestreo configurado. Sin conexión, los errores SHALL esperar a que vuelva antes de descargar el código de envío. Las peticiones de envío SHALL NOT contar como peticiones fuera de la capa de datos.

#### Scenario: Una avalancha de errores envía como mucho 10 eventos

- **WHEN** ocurren 50 errores distintos en la misma carga de página
- **THEN** se envían 10 eventos y el resto se descarta

#### Scenario: Sin conexión, los errores esperan a que vuelva

- **WHEN** ocurre un error sin conexión
- **THEN** no se descarga nada hasta que vuelve la conexión, y entonces se envía el error

#### Scenario: Los envíos de la monitorización no cuentan como peticiones fuera de la capa de datos

- **WHEN** la monitorización envía un evento
- **THEN** la capa de datos no registra esa petición como petición sin atribuir ni avisa de ella

### Requirement: Avisos de la capa de datos

Cada aviso de la capa de datos SHALL enviarse como aviso de monitorización. Los avisos son peticiones duplicadas y peticiones que salen fuera de ella. Un duplicado SHALL llevar los microfrontends que lo lanzaron.

#### Scenario: Una petición duplicada se envía como aviso con los MFEs que la lanzaron

- **WHEN** la capa de datos detecta la misma URL pedida con dos claves desde dos microfrontends
- **THEN** se envía un aviso con la URL y los dos microfrontends

### Requirement: Solo el shell inicializa la monitorización

El código de monitorización SHALL vivir solo en el shell. Ningún remote SHALL empaquetar su propia copia.

#### Scenario: Ningún remote empaqueta el SDK de monitorización

- **WHEN** se genera el build de producción de un remote
- **THEN** su salida no contiene ninguna copia del SDK de monitorización
