# performance-budget Specification

## Purpose

Garantiza que el peso que descarga un móvil está acotado y se vigila en cada cambio, para que el rendimiento no se degrade sin que nadie lo haya decidido de forma explícita.

## Requirements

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

### Requirement: Budgets de carga diferida y de estilos
El JavaScript que una app descarga después del primer render SHALL tener un budget propio por pieza en gzip, y los estilos iniciales del shell SHALL tener el suyo. Ninguna pieza SHALL superar su budget, que fija cada escenario, y una pieza diferida sin budget MUST bloquear el cambio.

#### Scenario: El design system cabe en su budget
- **WHEN** se genera el build de producción del shell
- **THEN** el código de los componentes del design system ocupa 5 KB gzip o menos y no cuenta en el budget inicial

#### Scenario: Los estilos iniciales caben en su budget
- **WHEN** se genera el build de producción del shell
- **THEN** su CSS inicial ocupa 4 KB gzip o menos

#### Scenario: Un chunk diferido sin budget propio bloquea el cambio
- **WHEN** el build de una app contiene un chunk diferido que no cuenta ningún budget
- **THEN** la comprobación de budgets falla y nombra ese archivo

#### Scenario: El saneador diferido cabe en su budget y no cuenta en el del remote
- **WHEN** se genera el build de producción del remote del detalle
- **THEN** el saneador de HTML para navegadores sin saneado nativo ocupa 14 KB gzip o menos y no cuenta en los 10 KB del remote

#### Scenario: El preparador de la predicción cabe en su budget y no cuenta en el inicial del shell
- **WHEN** se genera el build de producción del shell
- **THEN** el preparador de la predicción ocupa 3 KB gzip o menos en un chunk diferido que no cuenta en los 80 KB iniciales del shell

#### Scenario: El SDK de monitorización cabe en su budget y no cuenta en el inicial del shell
- **WHEN** se genera el build de producción del shell
- **THEN** el código que envía los errores ocupa 20 KB gzip o menos en un chunk diferido que no cuenta en los 80 KB iniciales del shell

#### Scenario: La medición de Web Vitals cabe en su budget y no cuenta en el del remote
- **WHEN** se genera el build de producción de `mf-insights`
- **THEN** la medición de Web Vitals ocupa 4 KB gzip o menos en un chunk diferido que no cuenta en los 10 KB del remote

#### Scenario: La simulación de red cabe en su budget y no cuenta en el inicial del shell
- **WHEN** se genera el build de producción del shell
- **THEN** el código que simula una red lenta o sin conexión ocupa 1 KB gzip o menos en un chunk diferido que no cuenta en los 80 KB iniciales del shell

#### Scenario: La barra del reproductor cabe en su budget y no cuenta en el inicial del shell
- **WHEN** se genera el build de producción del shell
- **THEN** la barra del reproductor y los controles del sistema, con sus estilos, ocupan 3 KB gzip o menos en un chunk diferido que no cuenta en los 80 KB iniciales del shell ni en sus 4 KB de CSS

### Requirement: Librerías vetadas por peso
El código MUST NOT importar librerías de la lista de vetadas: librerías pesadas para las que existe una alternativa nativa o mucho más ligera.

#### Scenario: Importar una librería vetada se rechaza
- **WHEN** un archivo importa una librería de la lista de vetadas
- **THEN** el lint falla, nombra la librería e indica la alternativa recomendada

### Requirement: Sin paquetes duplicados en el bundle
Un build de producción MUST NOT incluir dos copias, de la misma o de distinta versión, de un mismo paquete.

#### Scenario: Un paquete duplicado en el bundle se rechaza
- **WHEN** el build de una app incluye dos copias de un mismo paquete
- **THEN** el pipeline falla e indica el paquete y las versiones encontradas

### Requirement: Informe de composición del bundle
Cada build de producción en CI SHALL generar un informe de la composición del bundle de cada app, disponible para su descarga.

#### Scenario: Cada build de CI publica el informe de bundle
- **WHEN** termina un build de producción en CI
- **THEN** existe un artefacto descargable con el informe de módulos y tamaños de cada app
