## MODIFIED Requirements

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
