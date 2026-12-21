# Spec Delta

## Purpose

Define cómo la aplicación se compone de un shell y de remotes (microfrontends cargados en tiempo de ejecución), de forma que cada remote se pueda desplegar por separado sin romper a los demás.

## ADDED Requirements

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
Las dependencias declaradas como compartidas (como mínimo, la librería de UI y su renderizador) SHALL descargarse una única vez por carga de página, sea cual sea el número de remotes montados.

#### Scenario: Un remote no empaqueta las dependencias compartidas
- **WHEN** se genera el build de producción de un remote
- **THEN** su salida no contiene ninguna copia de las dependencias compartidas

#### Scenario: Shell y remote comparten la misma instancia de la librería de UI
- **WHEN** el shell y un remote están montados en la misma página
- **THEN** ambos usan la misma instancia de la librería de UI, de modo que el estado y el contexto del shell son visibles desde el remote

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
