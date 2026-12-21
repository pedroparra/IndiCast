## MODIFIED Requirements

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
