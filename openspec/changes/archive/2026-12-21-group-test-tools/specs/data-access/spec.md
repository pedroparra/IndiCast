## ADDED Requirements

### Requirement: Borrar los datos guardados
El cliente de datos SHALL poder borrar todo lo que guarda, en memoria y en el almacenamiento del dispositivo, sin tocar las claves que no son suyas. Lo que se consulte después SHALL salir a la red; el registro de peticiones MUST NOT borrarse.

#### Scenario: Borrar los datos guardados obliga a pedirlos de nuevo
- **WHEN** se borran los datos guardados después de consultar un podcast, y se vuelve a consultar
- **THEN** el almacenamiento del dispositivo no conserva ninguna entrada del cliente, otras claves siguen ahí y la nueva consulta sale a la red
