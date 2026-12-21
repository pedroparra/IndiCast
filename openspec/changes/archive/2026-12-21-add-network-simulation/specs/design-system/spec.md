## MODIFIED Requirements

### Requirement: Alternativas sin conexión
Los componentes que dependen de la red SHALL seguir mostrando información útil cuando esta falla, y el estado de la conexión SHALL anunciarse, también cuando la red es simulada.

#### Scenario: Una portada que no carga muestra las iniciales
- **WHEN** la imagen de una portada no se puede cargar
- **THEN** se oculta la imagen rota y se muestran las iniciales del título sobre un color derivado del propio título

#### Scenario: El indicador de conexión cambia al perder la red
- **WHEN** el navegador pierde la conexión y después la recupera
- **THEN** el indicador muestra «Sin conexión» y luego «En línea», expuesto como mensaje de estado

#### Scenario: El indicador de conexión dice cuándo la red es simulada
- **WHEN** el indicador recibe que la red se simula lenta y después sin conexión
- **THEN** muestra «Red lenta (simulada)» y luego «Sin conexión (simulada)», con el icono de sin conexión solo en el segundo, expuesto como mensaje de estado
