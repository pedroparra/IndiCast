# Spec Delta

## ADDED Requirements

### Requirement: Consultados a menudo
Con el buscador vacío, la vista principal SHALL mostrar por encima de la lista una sección «Consultados a menudo». Tendrá hasta 3 podcasts del top 100 con al menos dos visitas recientes, del más consultado al menos. SHALL aparecer a la vez que la lista, sin desplazarla. La sección SHALL tener un botón para borrar el historial del dispositivo.

#### Scenario: Con el buscador vacío se muestran los podcasts consultados a menudo
- **GIVEN** un podcast abierto dos veces y otro abierto una vez
- **WHEN** se vuelve a la vista principal con el buscador vacío
- **THEN** la sección «Consultados a menudo» aparece a la vez que la lista, con el primero y sin el segundo, y desaparece al escribir en el buscador

#### Scenario: Borrar el historial quita las sugerencias y deja el foco en el buscador
- **WHEN** se pulsa «Borrar historial»
- **THEN** la sección desaparece, el historial del predictor queda vacío, el lector de pantalla anuncia «Historial borrado» y el foco pasa al buscador, donde entra lo siguiente que se teclee
