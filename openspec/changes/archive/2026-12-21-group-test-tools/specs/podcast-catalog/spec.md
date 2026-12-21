## REMOVED Requirements

### Requirement: Consultados a menudo
**Reason**: El botón «Borrar historial» pasa a `/rendimiento`, junto a las demás herramientas para probar la app (`insight-pages`, «Borrar lo guardado en el dispositivo»). Un MODIFIED no puede quitar un escenario, así que el requisito se sustituye por «Sugerencias de lo consultado a menudo», igual pero sin el botón.
**Migration**: El escenario «Borrar el historial quita las sugerencias y deja el foco en el buscador» pasa a «Borrar el historial desde la página de rendimiento quita las sugerencias del catálogo».

## ADDED Requirements

### Requirement: Sugerencias de lo consultado a menudo
Con el buscador vacío, la vista principal SHALL mostrar por encima de la lista una sección «Consultados a menudo». Tendrá hasta 3 podcasts del top 100 con al menos dos visitas recientes, del más consultado al menos. SHALL aparecer a la vez que la lista, sin desplazarla.

#### Scenario: Con el buscador vacío se muestran los podcasts consultados a menudo
- **GIVEN** un podcast abierto dos veces y otro abierto una vez
- **WHEN** se vuelve a la vista principal con el buscador vacío
- **THEN** la sección «Consultados a menudo» aparece a la vez que la lista, con el primero y sin el segundo, y desaparece al escribir en el buscador
