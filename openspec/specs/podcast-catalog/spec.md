# podcast-catalog Specification

## Purpose

La vista principal: los 100 podcasts de música más populares según Apple, con un filtro inmediato pensado para teclado físico y entrada rápida, y una lista ligera para dispositivos modestos con conexión irregular.

## Requirements

### Requirement: Top 100 de podcasts de música
La vista principal SHALL listar los 100 podcasts de música más populares según Apple, cada uno con portada, título y autor, y SHALL enlazar cada podcast a su detalle. Los datos SHALL pedirse a través de la capa de datos con una antigüedad máxima de 24 horas. La vista SHALL decir cuándo se actualizaron sus datos.

#### Scenario: La vista principal lista los podcasts con portada, título y autor
- **WHEN** se abre la vista principal con conexión
- **THEN** se muestran los 100 podcasts, cada uno con su portada, su título y su autor, y cada uno enlaza a su detalle

#### Scenario: La vista principal dice cuándo se actualizaron sus datos
- **WHEN** se muestra la lista
- **THEN** la vista indica en texto relativo cuándo se pidieron sus datos

### Requirement: Filtro inmediato por título y autor
La vista principal SHALL tener un buscador que filtra la lista mientras se escribe, por título y por autor, sin distinguir mayúsculas, minúsculas ni tildes. El número de resultados SHALL mostrarse y anunciarse a los lectores de pantalla sin mover el foco. El filtro SHALL guardarse en la URL, de modo que volver desde un detalle lo conserve, y SHALL seguir respondiendo aunque lleguen muchas ráfagas de teclas seguidas.

#### Scenario: Filtrar muestra solo las coincidencias y su número
- **WHEN** se escribe en el buscador parte del título o del autor de varios podcasts
- **THEN** solo quedan esos podcasts y se muestra cuántos son

#### Scenario: El filtro no distingue mayúsculas ni tildes
- **WHEN** se busca «musica» y hay un podcast titulado «Música»
- **THEN** ese podcast aparece entre los resultados

#### Scenario: El número de resultados se anuncia sin mover el foco
- **WHEN** cambia el número de resultados al escribir
- **THEN** una región de estado anuncia el número nuevo y el foco sigue en el buscador

#### Scenario: Volver de un detalle conserva el filtro
- **WHEN** se filtra la lista, se abre un podcast y se vuelve atrás
- **THEN** el buscador conserva el texto y la lista sigue filtrada

#### Scenario: Una ráfaga de teclas terminada en Intro filtra la lista
- **WHEN** llega al buscador un texto en una ráfaga de teclas terminada en Enter
- **THEN** la lista queda filtrada por ese texto

#### Scenario: Muchas ráfagas de teclas seguidas no bloquean el buscador
- **WHEN** llegan al buscador veinte ráfagas de teclas seguidas en pocos segundos y después un título
- **THEN** el buscador muestra ese título, la lista queda filtrada por él y la URL lo recoge

### Requirement: Lista ligera
La lista SHALL descargar solo las portadas cercanas a la pantalla y SHALL pedir cada portada al tamaño en que se muestra, no a uno mayor.

#### Scenario: Las portadas lejos de la pantalla no se descargan al abrir la vista
- **WHEN** se abre la vista principal en la pantalla de un móvil
- **THEN** se descargan menos de la mitad de las portadas hasta que se hace scroll en la lista

#### Scenario: Cada portada se pide al tamaño en que se muestra
- **WHEN** se descarga una portada de la lista
- **THEN** la imagen pedida mide como mucho el doble del tamaño en que se muestra

### Requirement: Consultados a menudo
Con el buscador vacío, la vista principal SHALL mostrar por encima de la lista una sección «Consultados a menudo». Tendrá hasta 3 podcasts del top 100 con al menos dos visitas recientes, del más consultado al menos. SHALL aparecer a la vez que la lista, sin desplazarla. La sección SHALL tener un botón para borrar el historial del dispositivo.

#### Scenario: Con el buscador vacío se muestran los podcasts consultados a menudo
- **GIVEN** un podcast abierto dos veces y otro abierto una vez
- **WHEN** se vuelve a la vista principal con el buscador vacío
- **THEN** la sección «Consultados a menudo» aparece a la vez que la lista, con el primero y sin el segundo, y desaparece al escribir en el buscador

#### Scenario: Borrar el historial quita las sugerencias y deja el foco en el buscador
- **WHEN** se pulsa «Borrar historial»
- **THEN** la sección desaparece, el historial del predictor queda vacío, el lector de pantalla anuncia «Historial borrado» y el foco pasa al buscador, donde entra lo siguiente que se teclee

### Requirement: Esqueleto mientras carga el catálogo
Mientras cargan los datos del catálogo, la vista SHALL mostrar filas de esqueleto con la forma de las filas reales en lugar de la lista. Las filas de esqueleto SHALL quedar fuera del árbol de accesibilidad y no SHALL recibir el foco; el estado de la vista SHALL seguir diciendo que carga. Cuando llegan los datos, la lista SHALL ocupar su lugar.

#### Scenario: Mientras carga el catálogo se ven filas de esqueleto
- **WHEN** se abre el catálogo y sus datos aún no han llegado
- **THEN** se ven filas de esqueleto, ocultas al lector de pantalla y sin foco, el estado dice «Cargando podcasts…» y, al llegar los datos, la lista sustituye al esqueleto
