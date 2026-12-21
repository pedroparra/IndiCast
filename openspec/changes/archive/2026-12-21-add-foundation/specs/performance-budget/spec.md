# Spec Delta

## Purpose

Garantiza que el peso que descarga un móvil está acotado y se vigila en cada cambio, para que el rendimiento no se degrade sin que nadie lo haya decidido de forma explícita.

## ADDED Requirements

### Requirement: Budget de tamaño por app
Cada app SHALL declarar un tamaño máximo comprimido (gzip) para su JavaScript inicial, y cualquier cambio que lo supere MUST rechazarse.

#### Scenario: Un cambio que supera el budget se rechaza
- **WHEN** el JavaScript inicial de una app supera su budget en un build de producción
- **THEN** el pipeline falla e indica la app, el tamaño medido y el límite

#### Scenario: Un cambio dentro del budget informa del margen
- **WHEN** todas las apps quedan dentro de su budget
- **THEN** el pipeline pasa e informa del tamaño de cada app y del margen restante

### Requirement: Budgets iniciales
El JavaScript inicial del shell, incluidas las dependencias compartidas, SHALL NOT superar 80 KB gzip, y el código propio de cada remote SHALL NOT superar 10 KB gzip.

#### Scenario: El shell cabe en su budget inicial
- **WHEN** se genera el build de producción del shell
- **THEN** su JavaScript inicial ocupa 80 KB gzip o menos

#### Scenario: Cada remote cabe en su budget
- **WHEN** se genera el build de producción de un remote
- **THEN** su JavaScript propio, sin dependencias compartidas, ocupa 10 KB gzip o menos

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
