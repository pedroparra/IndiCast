# Spec Delta

## MODIFIED Requirements

### Requirement: Budget de tamaño por app
Cada app SHALL declarar un tamaño máximo comprimido (gzip) para su JavaScript inicial, y cualquier cambio que lo supere MUST rechazarse. El budget SHALL medir solo los archivos que genera el build actual.

#### Scenario: Un cambio que supera el budget se rechaza
- **WHEN** el JavaScript inicial de una app supera su budget en un build de producción
- **THEN** el pipeline falla e indica la app, el tamaño medido y el límite

#### Scenario: Un cambio dentro del budget informa del margen
- **WHEN** todas las apps quedan dentro de su budget
- **THEN** el pipeline pasa e informa del tamaño de cada app y del margen restante

#### Scenario: Los restos de builds anteriores no cuentan en el budget
- **WHEN** el directorio de salida de una app contiene archivos de un build anterior que el build actual no ha generado
- **THEN** el budget los ignora y mide solo los archivos del build actual

### Requirement: Budgets iniciales
El JavaScript inicial del shell, incluidas las dependencias compartidas y excluido el que se descarga después del primer render, SHALL NOT superar 80 KB gzip, y el código propio de cada remote SHALL NOT superar 10 KB gzip.

#### Scenario: El shell cabe en su budget inicial
- **WHEN** se genera el build de producción del shell
- **THEN** su JavaScript inicial ocupa 80 KB gzip o menos

#### Scenario: Cada remote cabe en su budget
- **WHEN** se genera el build de producción de un remote
- **THEN** su JavaScript propio, sin dependencias compartidas, ocupa 10 KB gzip o menos

## ADDED Requirements

### Requirement: Budgets de carga diferida y de estilos
El JavaScript que el shell descarga después del primer render SHALL tener un budget propio por pieza, y los estilos iniciales del shell SHALL tener el suyo: el design system SHALL NOT superar 5 KB gzip y los estilos iniciales 4 KB gzip. Una pieza diferida sin budget MUST bloquear el cambio.

#### Scenario: El design system cabe en su budget
- **WHEN** se genera el build de producción del shell
- **THEN** el código de los componentes del design system ocupa 5 KB gzip o menos y no cuenta en el budget inicial

#### Scenario: Los estilos iniciales caben en su budget
- **WHEN** se genera el build de producción del shell
- **THEN** su CSS inicial ocupa 4 KB gzip o menos

#### Scenario: Un chunk diferido sin budget propio bloquea el cambio
- **WHEN** el build de una app contiene un chunk diferido que no cuenta ningún budget
- **THEN** la comprobación de budgets falla y nombra ese archivo
