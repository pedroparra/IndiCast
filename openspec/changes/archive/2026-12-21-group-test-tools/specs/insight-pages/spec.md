## ADDED Requirements

### Requirement: Borrar lo guardado en el dispositivo
`/rendimiento` SHALL reunir en un bloque «Probar la app» el control de la red simulada y dos botones: «Borrar datos guardados», que vacía los datos que la app guarda para abrir sin esperar, y «Borrar historial», que vacía lo que la predicción ha aprendido. Cada botón SHALL anunciar el resultado como mensaje de estado y MUST NOT mover el foco.

#### Scenario: Borrar los datos guardados desde la página de rendimiento hace que el siguiente podcast se pida a la red
- **WHEN** se abre un podcast, se pulsa «Borrar datos guardados» en `/rendimiento` y se vuelve a abrir el mismo podcast
- **THEN** se anuncia «Datos guardados borrados», el foco sigue en el botón, el podcast enseña su esqueleto y se pide a la red

#### Scenario: Borrar el historial desde la página de rendimiento quita las sugerencias del catálogo
- **WHEN** un podcast aparece en «Consultados a menudo» y se pulsa «Borrar historial» en `/rendimiento`
- **THEN** se anuncia «Historial borrado», el foco sigue en el botón, el historial del predictor queda vacío y el catálogo ya no muestra la sección, tampoco al recargar
