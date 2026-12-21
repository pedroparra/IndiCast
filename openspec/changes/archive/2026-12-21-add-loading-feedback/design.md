# Design

## Context

- **Carga actual.** El catálogo pinta un `<p role="status">` que dice «Cargando podcasts…» y, al llegar los datos, el recuento. El detalle (`Pending` en `mf-podcast`) pinta un panel con el título «Cargando el podcast» y un estado visible con el mismo texto. Con red lenta, la página queda casi vacía y luego salta.
- **Iconos.** Hay tres: un chevron SVG en línea en cada fila del catálogo, una flecha de texto generada en CSS en `.ic-back` y un cuadrado de color en `<ic-network-status>`.
- **CSS.** Es un solo archivo del design system, cargado por el shell con el primer pintado, con el budget en 4 KB gzip: mide 3.304 B (quedan 792 B). Todo lo de este cambio tiene que caber ahí. Hay una regla global de movimiento reducido en la capa `base` que reduce cualquier animación a 0,01 ms.
- **Guías.** Las de Modern Web Guidance `skeleton`, `icons` y `motion`, consultadas antes de diseñar. El objetivo es Baseline ampliamente disponible: `shape()`, `@function`, las consultas de estilo de contenedor y `@starting-style` no lo son, así que se usan sus alternativas de respaldo, que las propias guías describen.

## Goals / Non-Goals

**Goals:**

- Con red lenta, que se vea desde el primer momento dónde irá cada cosa y que nada salte al llegar los datos.
- Iconos que se entiendan sin leer, que no hagan peticiones y que no cambien lo que oye un lector de pantalla.
- Movimiento corto y que desaparece con la preferencia de movimiento reducido.

**Non-Goals:**

- El indicador de carga del audio (va con el reproductor persistente, `add-persistent-player`).
- Una librería de iconos o un componente `<ic-icon>`: llegaría con el JavaScript diferido y los iconos aparecerían tarde.

## Decisions

### D1. Esqueletos con el marcado de la vista, ocultos y sin foco

Como pide la guía `skeleton`: «Put `aria-busy="true"` on the container and scope every skeleton style to it». El contenedor del esqueleto lleva `aria-busy="true"`, `inert` y `aria-hidden="true"`: no recibe el foco ni llega al lector, que oye solo el estado de la vista.

- **Catálogo.** Mientras no hay datos ni error, una `<ol class="ic-list ic-skeleton">` con 12 filas que usan las mismas clases que las reales (`ic-row`, `ic-row__rank`, título y autor) con el contenido vacío. Cada forma lleva además `ic-bone`, y la portada y el reproductor, un modificador con su tamaño (`ic-bone--cover`, `ic-bone--player`). Doce llenan un móvil de 740 px y cuatro filas de las tres columnas de escritorio. El `<p role="status">` del catálogo no cambia: sigue diciendo «Cargando podcasts…» y luego el recuento.
- **Detalle.** `Pending` pinta, mientras carga, el mismo armazón que la vista real (en dos contenedores ocultos, la barra lateral y la tabla, con el título entre ellos): la barra lateral (bloque de portada, título de la vista y barras para autor y descripción) y, a la derecha o debajo, la tabla de episodios con su cabecera y seis filas o, en la ruta de un episodio, barras para título, fecha, reproductor y descripción. La tabla de esqueleto tiene la forma de la real: sin panel y con el `<h1>` en la fila `.ic-meta` donde luego va «Episodios (N)». El `<h1>` «Cargando el podcast» queda fuera de la parte oculta: recibe el foco al navegar, como ahora, y es lo que lee el lector. El estado «Cargando el podcast…» pasa a ser solo para el lector (`ic-visually-hidden`): en pantalla repetía el título.
- **Un solo contenedor.** `PodcastApp` pinta `.ic-podcast` una vez para la carga y para los datos: React lo conserva al llegar la respuesta, el fundido de D3 no se repite y la barra lateral que ya estaba en su sitio no parpadea.
- **Error y reintento.** La barra lateral de esqueleto solo sale en la primera carga. Si falla, desaparece y `.ic-podcast > :only-child` hace que el aviso ocupe todo el ancho. Al reintentar no vuelve: el `<h1>` es el mismo elemento y no cambia de sitio, y el esqueleto de la tabla ocupa el ancho del aviso. Si la barra volviera, el título con foco saltaría de columna dos veces (al reintentar y al fallar de nuevo).
- **Formas.** `shape()` (Baseline desde febrero de 2026) y `@function` (solo Chromium) no son ampliamente disponibles. Se usa el respaldo de la guía: bloques sólidos con `border-radius` y la altura de una línea real en `lh` (0,7 de barra con 0,15 de margen arriba y abajo, que suman 1lh), de modo que la fila de esqueleto mide lo mismo que la real.
- **Color.** La guía saca el tono de la superficie con `color-mix(in oklab, …)`, para que un fondo oscuro tenga un esqueleto oscuro. Aquí los esqueletos van siempre sobre papel blanco y no hay tema oscuro, así que se usan dos tokens que ya existen: `--ic-line` para las formas y `--ic-hover` para el brillo. Son 46 B menos en un CSS que va justo de budget. Con colores forzados, `GrayText` y `forced-color-adjust: none` solo en las formas, como indica la guía.
- **Brillo.** Un degradado de 110° en `background-image` de cada forma, con `background-attachment: fixed` para que todas brillen a la vez, en 1,8 s, como indica la guía. Solo bajo `@media (prefers-reduced-motion: no-preference)`: «MANDATORY: Apply the shimmer (gradient and animation) only under `@media (prefers-reduced-motion: no-preference)`».
- **El brillo se para solo.** La guía pide 1,8 s «linear and infinite», pero con red lenta el brillo duraría más de 5 s junto a contenido que se usa (el buscador funciona durante la carga), y la guía `motion` recuerda que entonces hace falta poder pararlo (WCAG 2.2.2): «Any moving, blinking, or scrolling content that starts automatically, lasts more than five seconds, and is shown alongside other content needs a visible control to pause, stop, or hide it». En vez de un botón para una animación decorativa, dos pasadas (3,6 s) y el tono plano. La carga la sigue diciendo el texto.
- **Alternativas**: un spinner genérico en el centro (no dice dónde irá nada y la página salta igual), o `<div>` de relleno con su propio CSS (más marcado y más CSS, y las medidas se desincronizan de las filas reales).

### D2. Iconos como máscaras CSS con datos embebidos

Guía `icons`: «Use a mask for a single-color icon» y «Prefer embedding for a handful of core icons». Cada icono es un SVG de 24 × 24 en una URL `data:`, asignado a la propiedad `--ic-icon`: volver, buscar, reintentar y sin conexión. Reproducir y cerrar llegarán con el reproductor, que es quien los usa. Un pseudoelemento `::before` lo pinta con `background: currentColor` y `mask`, así que toma el color del texto y lo sigue en `:hover` o en la cabecera oscura. Sin una capa de tokens intermedia: nadie más usa esas URL, y repetirlas en propiedades aparte solo sumaría bytes.

- **Cómo se pide un icono.** Con la clase del componente: «Volver» (`.ic-back`), la lupa del buscador (`.ic-field`) y la señal tachada de `ic-network-status[offline]`. «Reintentar» es un `.ic-button` como otros, así que lleva `data-icon="retry"` en el marcado. Las dos vías comparten la misma regla, y cada icono tiene una sola. El pseudoelemento es `inline-block`, así que también se ve fuera de un contenedor flexible.
- **Sin consultas de estilo.** La guía detecta el icono con `@container style(--icon-start)`, Baseline solo desde mayo de 2026. Su respaldo son ganchos de clase o de atributo, que es lo que se usa, sin `@property`: el pseudoelemento solo existe donde la regla casa, así que no hace falta que la propiedad no se herede.
- **Accesibilidad.** El pseudoelemento no tiene texto (`content: ''`), así que no entra en el nombre accesible: «Reintentar» se sigue llamando «Reintentar». `forced-color-adjust: none` evita que el modo de colores forzados sustituya el fondo por Canvas y el icono desaparezca. Pero entonces el pseudoelemento tampoco hereda el color forzado: `currentColor` vale el color del autor, y la lupa salía casi negra sobre negro (1,08:1) en esquema oscuro. Con colores forzados, el icono se pinta con `CanvasText`, que contrasta con el fondo del sistema en los dos esquemas. En modo normal, los iconos usan el color del texto, que ya cumple AA, así que superan el 3:1 que pide la guía.
- **Trazos propios**, sin librería de iconos: flechas, lupa, flecha circular, señal tachada, triángulo de reproducir y aspa. Así no hay licencias que arrastrar.
- La flecha de texto de `.ic-back` se sustituye por el icono, que ya no necesita el texto alternativo vacío ni su respaldo.
- **Alternativas:**

| Alternativa | Por qué no |
| --- | --- |
| Glifos Unicode, como la `←` que había | Casi no cuestan, pero cada fuente del sistema los dibuja distinto, algunos salen como emoji y no hay glifo para «sin conexión». |
| Un archivo SVG por icono | Una petición por icono. Además, «Sin conexión» y «Reintentar» aparecen justo cuando la red falla, y su archivo podría no llegar. |
| SVG en línea en el JSX | Sigue el color con `stroke="currentColor"`, pero «Reintentar» iría repetido en dos remotes y la señal de sin conexión tendría que vivir en el chunk diferido del design system, que llega después del primer pintado. |
| Componente `<ic-icon>` | Llega con el JavaScript diferido del design system: los iconos aparecerían tarde. |

### D3. Un fundido de 150 ms al aparecer y transiciones cortas

La guía `motion`: animaciones cortas y «Always respect reduced motion preferences». `.ic-list` y `.ic-podcast` entran con `@keyframes` de opacidad en 150 ms. Como `.ic-list` es un elemento nuevo cada vez que llegan los datos, y `.ic-podcast` cada vez que se entra en un podcast, la animación corre una vez al insertarse; no hace falta `@starting-style` (Baseline desde agosto de 2024). La opacidad no mueve nada, así que no afecta a la posición que restaura el router al volver. Las filas del catálogo cambian de fondo al pasar el puntero en 120 ms.

Con movimiento reducido no hay fundido: la animación se declara dentro del mismo `@media (prefers-reduced-motion: no-preference)` que el brillo, como pide la guía («apply the animation only where needed rather than declaring it broadly and canceling it with `animation: none`»), en vez de fiarlo a la regla global que ya existía y lleva animaciones y transiciones a 0,01 ms. Esa regla global, que la guía desaconseja («DO NOT globally apply `animation-duration: 0.01ms;`»), es anterior a este cambio y queda fuera de su alcance.

### D4. Dentro del budget de CSS de 4 KB

El margen era de 792 B. Para que todo quepa sin subir el budget: solo entran los iconos que se usan, cada icono tiene una sola vía (sin alias por atributo), los tonos salen de tokens existentes (D1) y no hay estilos nuevos para la demo. El reproductor añadirá su barra e iconos; si entonces no cabe, ese cambio decidirá el budget con su propia medición.

## Mediciones

Build de producción del estado final, gzip, con `pnpm size` (`reports/size.json`):

| Pieza | Antes | Después | Diferencia | Budget |
| --- | --- | --- | --- | --- |
| CSS inicial del shell | 3.304 B | 4.045 B | +741 B | 4 KB (margen 51 B) |
| `mf-catalog` | 6.820 B | 6.927 B | +107 B | 10 KB |
| `mf-podcast` | 8.614 B | 8.893 B | +279 B | 10 KB |
| JavaScript inicial del shell | 81.558 B | 81.558 B | sin cambio | 80 KB |

Incluye lo que añadió la revisión de accesibilidad: el color de los iconos con colores forzados, el brillo que se para, el fundido solo sin movimiento reducido, la cabecera de la tabla de esqueleto y el contenedor único del detalle. Al CSS le quedan 51 B. El siguiente cambio que añada estilos tendrá que compensarlos o justificar un budget mayor con su propia medición.

**El brillo con la CPU frenada.** Esqueleto del catálogo a 360 px, Chromium de escritorio con la CPU frenada 6× (protocolo de DevTools), 3 s de `requestAnimationFrame`:

| | Fotograma, mediana | Percentil 95 | Fotogramas de más de 50 ms | Tiempo del hilo principal |
| --- | --- | --- | --- | --- |
| Con brillo | 16,7 ms | 16,8 ms | 0 | 230 ms |
| Movimiento reducido (sin brillo) | 16,7 ms | 16,8 ms | 0 | 21 ms |

El brillo repinta en cada fotograma, pero mantiene los 60 fps y ocupa en torno al 8 % del hilo principal mientras dura. Ahora, además, se para a los 3,6 s. Medido antes de limitarlo a dos pasadas; no se ha medido en un dispositivo Android real.

## Risks / Trade-offs

- [Los esqueletos se desincronizan de las filas reales si cambian sus estilos] → Usan las mismas clases que las filas reales: la altura y el relleno salen de las mismas reglas.
- [Una red rápida enseña el esqueleto un instante] → Con datos en caché (lo habitual tras la primera visita) no se pinta: la vista sale con los datos directamente.

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio.
