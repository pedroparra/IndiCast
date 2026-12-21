# Design

## Context

- El router de `@indicast/shell-api` (add-podcast-views, D2 y D3) es un store mínimo sobre la History API. Al salir de una entrada con `navigate`, guarda en su `history.state` el scroll y el `href` del enlace por el que se salió. Con Atrás (`popstate`), `ViewTitle` restaura esa posición y devuelve el foco a ese enlace. Ese es el comportamiento que piden las specs para volver, y ya está probado.
- La History API no deja leer el estado de otras entradas: desde B no se sabe qué hay en la entrada anterior.
- El filtro del catálogo (`?q=`) y el orden de la tabla (`?sort=`) viven en la URL y se actualizan con `replace`, que conserva el `history.state` de la entrada.
- `shell-api` va en el JavaScript inicial del shell, al que le quedan 409 B de margen. `mf-podcast` ya tiene un `BackLink` (un `Link` con aspecto de botón) solo en los estados «no encontrado».

## Goals / Non-Goals

**Goals:**

- Volver deja la vista anterior exactamente como estaba, reutilizando la restauración que ya hace el router con Atrás.
- Nunca sacar a la persona de la app al pulsar «Volver».
- Coste en el shell inicial por debajo de 100 B gzip.

**Non-Goals:**

- Saber «volver» a vistas que no son el destino del enlace: si se llegó al episodio desde `/rendimiento`, «Volver al podcast» lleva al podcast, no a `/rendimiento`.
- Cambiar el Atrás del navegador ni la pestaña «Catálogo».

## Decisions

### D1. Volver por el historial si la entrada anterior es el destino; si no, navegar a él

Es el patrón de la guía `stack-drill-down` de Modern Web Guidance: «Going back is usually just history.back(), but there's an important edge case: when the user lands directly on a deep-linked URL, there is no in-app history entry behind it». En ese caso la guía obliga a sintetizar la entrada del destino en vez de salir de la app.

- Si la entrada anterior tiene la ruta del destino: `history.back()`. Recupera la URL completa (`?q=`, `?sort=`), y el `popstate` hace que el router restaure el scroll y el foco como con el Atrás del navegador.
- Si no: `navigate(destino)` con `push`. La entrada de la que se partió queda detrás y el Atrás del navegador vuelve a ella.

**Alternativas:**

| Alternativa | Por qué no |
| --- | --- |
| Navegar siempre al destino (`push`) | Pierde el filtro y el orden (el destino no lleva `?q=` ni `?sort=`), no restaura el scroll ni el foco, y el Atrás del navegador vuelve otra vez al episodio. |
| `history.back()` siempre | Si se entró por la URL directa, saca a la persona de la app. Si se llegó desde otra vista (por ejemplo `/rendimiento`), «Volver al podcast» no llevaría al podcast. |
| Navigation API (`navigation.entries()`) para mirar la entrada anterior | Baseline solo desde enero de 2026; el objetivo es Baseline ampliamente disponible (mismo motivo que en add-podcast-views, D2). |

### D2. Cada entrada guarda de qué ruta se venía

Al hacer `push`, `navigate` escribe en el `history.state` de la entrada nueva la ruta (sin parámetros) de la que se sale. Al salir de ella más adelante, el objeto que guarda el scroll y el enlace se fusiona con ese campo en vez de sustituirlo. Un enlace para volver compara ese campo con la ruta de su destino, sin parámetros: el destino es `/podcast/123`, y la entrada anterior puede ser `/podcast/123?sort=duration`.

- Viaja con la entrada: sobrevive a una recarga, a ir atrás y adelante y a los `replace` del filtro y del orden, que conservan el estado.
- **Alternativas**: una pila propia en memoria (se pierde al recargar y se desincroniza con el Atrás y el Adelante del navegador), o en `sessionStorage` con un índice por entrada (más código para lo mismo).

### D3. Una prop `back` en `Link`, no un componente nuevo

`<Link to={destino} back>` reutiliza lo que ya hace `Link`: es un `<a href>`, solo intercepta el clic principal sin modificadores y al mismo origen, y avisa de la intención a la predicción. Solo cambia qué hace al interceptar: `history.back()` o `navigate`.

- Es aditivo. Un remote compilado antes no la usa. Un remote nuevo con un shell antiguo pasaría `back` al `<a>`: React avisa en consola por un atributo booleano desconocido y el enlace navega con `push`, sin romper nada. Por eso, como con todo cambio de `shell-api`, se despliega antes el shell.
- **Alternativas**: un componente `BackLink` exportado desde `shell-api` (repite la lógica de intercepción y cuesta más bytes en el shell inicial), o resolverlo en el remote leyendo `history.state` (ataría el remote a un detalle interno del router).

### D4. Un enlace discreto encima de la vista

- «Volver al catálogo» en el detalle de podcast y «Volver al podcast» en el de episodio, antes de la barra lateral: es lo primero que se ve en una pantalla de 360 px y en escritorio queda alineado con la columna.
- Enlace de texto (`.ic-back`), no botón: no compite con «Reintentar» ni con el reproductor. Mide al menos 44 px de alto y tiene el foco visible del design system.
- La flecha la genera el CSS con texto alternativo vacío, para que el lector no la anuncie. La sintaxis `content: "←" / ""` es Baseline solo desde julio de 2024, así que, como indica la guía `accessible-generated-content`, la precede un `content: "←"` simple. Un navegador sin soporte dibuja la flecha igual y, como mucho, la anuncia.
- El enlace sale de la ruta, no de los datos: está también mientras carga el detalle y si la carga falla. Con mala conexión es la salida que conserva el filtro (la pestaña «Catálogo» navega a `/` sin él), y la vista no salta 52 px cuando llegan los datos.
- El `BackLink` de los estados «no encontrado» conserva su aspecto de botón y pasa a usar `back`. En «Episodio no encontrado» hay entonces dos «Volver al podcast», el de encima y el del mensaje: mismo nombre y mismo destino, así que el lector los identifica igual (WCAG 3.2.4), y el del mensaje es la acción natural de ese aviso. En «Podcast no encontrado» no hay enlace de encima (no hay podcast), y el del mensaje pasa de «Volver al inicio» a «Volver al catálogo»: mismo destino, mismo nombre.
- El enlace de la barra lateral del episodio (portada, título y autor) deja de llamarse «Volver a …» y se llama como el podcast: con «Volver al podcast» justo antes, dos «Volver» seguidos confundirían en la lista de enlaces del lector. También lleva `back`: va al mismo sitio y es el primero que encuentra el teclado desde el título, así que debe restaurar lo mismo.
- **Alternativas**: nombrar el destino («Volver a PRISMATIC»), descartado porque los títulos largos ocupan varias líneas a 360 px y el nombre ya está justo debajo, en la barra lateral; un botón con aspecto de botón, que pesa visualmente lo mismo que las acciones de la vista; migas de pan, fuera de alcance (ocupan más alto en móvil).

### D5. El foco no se mueve al enlace

Al navegar, el foco sigue yendo al título de la vista (client-routing, «Foco y título al navegar»). El enlace queda antes del título en el orden del documento. En el detalle de podcast, el título está en la barra lateral y se llega al enlace con un Mayús+Tab. En el de episodio hacen falta dos: el primero lleva al enlace de la barra lateral, que también vuelve por el historial (D4).

## Risks / Trade-offs

- [El shell va justo de budget: 409 B] → La lógica cabe en unas pocas líneas dentro de `Link` y `navigate`. Se mide con `pnpm size` antes de dar la tarea por hecha. Si no cupiera, la decisión se reabre con la cifra.
- [Entradas creadas antes de este cambio, sin la ruta de procedencia] → El enlace navega con `push`: es el comportamiento del caso sin historial y no rompe nada.
- [Remote nuevo con shell antiguo] → Ver D3: degrada a un enlace normal. Se despliega antes el shell.

## Mediciones

`pnpm size` tras el cambio, con los arreglos de la revisión de accesibilidad, en gzip, frente al último build de `main`:

| Budget | Antes | Después | Diferencia |
| --- | ---: | ---: | ---: |
| shell (inicial) | 81 511 B | 81 558 B | +47 B (quedan 362 B) |
| shell · CSS | 3 260 B | 3 304 B | +44 B |
| mf-podcast | 8 573 B | 8 614 B | +41 B |

El minificador conserva las dos declaraciones de `content` (la de respaldo y la del texto alternativo), como ya pasaba con la flecha de ordenar de la tabla.

## Migration Plan

Sin migración: no hay datos guardados nuevos. Para volver atrás basta con revertir el cambio; las entradas del historial con el campo nuevo se ignoran.
