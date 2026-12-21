# Design

## Context

Todas las vistas se diseñaron a 360 px. Medido en capturas a 1280 × 800 del build de producción:

- **Catálogo**: una lista de 1.248 px de ancho; cada fila tiene el texto a la izquierda y el chevrón a 1.200 px de distancia. El buscador también mide 1.216 px.
- **Márgenes**: la marca de la cabecera empieza en x = 16, la navegación en x = 20, el catálogo en x = 16 y el detalle de un podcast en x = 40, porque `.ic-podcast` suma 24 px de relleno al del área del remote.
- **`/rendimiento`**: tablas de 1.248 px y líneas de texto de unos 1.100 px. Las Web Vitals van en columnas de 8rem casi pegadas entre sí, y el `a11y-reviewer` vio valores partidos en dos líneas («376 ms ·» / «bueno»). A 360 px, la tabla de peticiones mide 436 px para 328 visibles y nada avisa de que hay más columnas.

Restricciones:

- **CSS**: el inicial del shell ocupa 2.900 B de 4 KB.
- **Móvil**: nada debe cambiar a 360 px, ni en peso ni en layout, salvo lo que se diga aquí.
- **Remotes**: no traen CSS propio; todo va en `packages/ui` (decisión del design system).

## Goals / Non-Goals

**Goals**

- Que cada vista se vea terminada de 320 a 1920 px.
- Que el móvil no pague nada: ni JavaScript ni cambios a 360 px.

**Non-Goals**

- Portadas más grandes, modo oscuro o interacciones distintas para el ratón.

## Decisions

### D1. Una columna de página de 72rem

`--ic-page: 72rem`. El `main` mide como mucho eso y se centra. La cabecera y la navegación siguen de borde a borde (su fondo es parte del diseño), pero su relleno lateral crece para alinear su contenido con la columna: `max(<relleno del móvil>, (100% - var(--ic-page)) / 2 + <relleno del móvil>)`.

- **Por qué 72rem**: a 1280 px deja 64 px de margen a cada lado y caben tres columnas de catálogo de 20rem con su separación.
- **Descartado: un contenedor envolvente en el marcado.** Pediría tocar el shell y cada vista; con relleno calculado, la cabecera y la navegación no cambian de marcado.
- **Ajuste en el móvil**: la navegación pasa de 8 a 4 px de relleno, para que el texto del primer enlace empiece donde la marca y el contenido.

### D2. Container queries en vez de media queries del viewport

El área de los remotes (`.remote-area`) declara `container-type: inline-size`, y cada vista se adapta con `@container (...)`, sin nombre. Es a propósito: una consulta sin nombre mide el contenedor más cercano, así que si mañana una vista va dentro de un panel que declara su propio contenedor, se adapta a ese panel. Con un nombre (`area`), el design system dependería de un nombre que pone el shell, y en un panel lateral seguiría midiendo el área entera.

- **Por qué**: una vista no sabe dónde la va a poner el shell. Si mañana aparece en un panel lateral, debe adaptarse a ese panel y no al viewport. Guía «form-factor-adaptation»: «Use container queries instead of viewport-width media queries for component layout, so a component adapts wherever it is placed.»
- **El detalle de podcast pasa también a container queries**: hoy usa `@media (min-width: 52rem)`. Así hay una sola forma de adaptarse.
- **Soporte**: las container queries por tamaño son Baseline ampliamente disponible desde 2023 (Chrome 105). Sin soporte, la vista se queda en una columna, como en el móvil.

### D3. Catálogo en columnas, en el orden del DOM

En un contenedor de 40rem o más, `.ic-list` pasa a `grid` con `repeat(auto-fill, minmax(20rem, 1fr))` y una separación entre columnas del color del fondo. Cada fila conserva su borde inferior, su altura y su `content-visibility: auto`. El umbral es 40rem, no los 48rem del primer borrador: a 768 px el área mide 46rem y caben dos columnas de 20rem; con 48rem, una tableta veía filas de 736 px.

- **Orden**: las filas fluyen por filas, de izquierda a derecha. El orden visual es el del DOM, que es el que siguen el tabulador y el lector de pantalla. Guía «css-layout»: «Don't use `grid-auto-flow: dense` on interactive content. It packs items efficiently but reorders them visually, breaking DOM-order keyboard tab flow.»
- **Descartado: tarjetas con portada grande**, como en muchos catálogos de podcasts. Pedirían portadas de 200 px o más en vez de las de 88 px de hoy: unos 4,7 KB por portada pasarían a bastante más, y caben menos resultados en pantalla.
- **Descartado: columnas de texto (`columns`)**: ordenan de arriba abajo y luego a la derecha, así que el segundo podcast quedaría lejos del primero y el tabulador saltaría de columna en columna.
- **El buscador** no pasa de 40rem: un campo de 1.216 px no se lee como campo.

### D4. Detalle alineado con la columna

En un contenedor ancho, `.ic-podcast` mantiene la barra lateral de 18rem y la separación, pero deja de sumar 24 px de relleno: el área del remote ya lo pone. La barra lateral empieza en el mismo borde que el catálogo.

### D5. `/rendimiento` como panel de dos columnas

Los bloques se envuelven en `<div class="ic-insights">`, un grid de una columna que en un contenedor de 56rem o más pasa a dos. Las peticiones por MFE y el título ocupan el ancho entero (`grid-column: 1 / -1`). El bloque «JavaScript descargado» se divide en dos: lo descargado y los budgets de CI, que así quedan uno junto al otro.

- **Cifras bajo su cabecera**: ya se alinean a la derecha desde la revisión de `add-insight-pages`. Un escenario de este cambio lo vigila a 1280 px, donde se nota más.
- **Líneas de texto de 70 caracteres como máximo** (`max-inline-size: 70ch` en todo `.ic-prose`). También la descripción de un episodio, que en escritorio pasaba de 100 caracteres por línea (lo vio el `a11y-reviewer`).
- **Una sola columna con `minmax(0, 1fr)`**, no con el track `auto` por defecto: con `auto`, la tabla más ancha ensanchaba el track y la página tenía 132 px de scroll horizontal a 320 px (lo detectó el escenario de scroll horizontal).
- **En el panel ancho, las tablas empiezan y acaban a 16 px**, donde el título de su bloque. En el móvil siguen a 8 px: ensancharlas haría que desbordaran antes.
- **Web Vitals**: la valoración va en su propia línea, más pequeña (`.ic-rating`). Así «0,001 bueno» no se parte por cualquier sitio ni toca al valor de al lado, y en el móvil las cifras siguen en dos columnas. Sin separador oculto: el primer intento llevaba « · » en `.ic-visually-hidden`, y Chrome lo entregaba al lector como una línea suelta, porque el posicionamiento absoluto le quita los espacios. Al ser un bloque, la valoración ya se lee aparte. En cada cifra, el valor va abajo (`margin-block-start: auto`), para que un término de dos líneas no desalinee las cifras de su fila. Se descartó ensanchar las columnas a 11rem: en el móvil dejaba una sola columna y alargaba la página.
- **Aviso de scroll**: una sombra en el borde de una tabla que tiene más columnas, solo cuando las tiene. Guía «scrollability-affordance-hints»: para tablas, sombra mejor que fundido, porque «The content must stay legible right up to the edge». Se usa su técnica de fondos (`background-attachment: local` para las tapas y `scroll` para las sombras), que funciona en todos los navegadores sin JavaScript. Para que la sombra se vea, la tabla deja de tener fondo propio; la fila de cabecera conserva el suyo y ahí no se ve. La sombra es lineal, a toda la altura, y en el borde llega a 3:1 sobre el blanco (`#0b0d106e`). La guía solo exige ese contraste si la barra de desplazamiento se oculta, pero en Android la barra no se ve mientras no se desplaza, así que en reposo la sombra es el único aviso. El primer intento, radial y al 16 %, quedaba más claro que las líneas entre filas (1,33:1, medido por el `a11y-reviewer`).
  - **Descartado: consultas `scroll-state`** (solo Chrome 144 y posteriores) **o animaciones ligadas al scroll** (Baseline desde octubre de 2026). No son Baseline ampliamente disponible, y sin saber la versión de Chrome de los dispositivos habría que llevar igualmente la técnica de fondos como alternativa.
- **Descartado: un `grid-template-areas` con cada bloque nombrado.** Ata el CSS del design system al contenido de una página concreta; con dos columnas y bloques que ocupan una o dos, la página decide qué bloques van a todo el ancho.

### D6. Tipografía que crece con el viewport

- `.ic-view-title`: `clamp(1.375rem, 1rem + 1vw, 1.75rem)`, de 22 px en el móvil a 28 px en escritorio. Guía «responsive-design»: combinar unidades de viewport y de fuente en `clamp()` y «keep the maximum no more than 2.5 times the minimum», para que el zoom del navegador siga pudiendo duplicar el texto.
- `h1, h2 { text-wrap: balance }`: los títulos largos no dejan una palabra sola en la última línea. Sin soporte, se ignora.

### D7. Coste y parada

| Pieza | Budget | Parada |
| --- | --- | --- |
| CSS inicial del shell | 4 KB | 3,5 KB (unos 600 B más) |
| `mf-insights` | 10 KB | — |
| Shell inicial (JavaScript) | sin cambios | cualquier crecimiento |

Si el CSS pasa de 3,5 KB, se para y se revisa qué reglas sobran.

### D8. Cómo se prueba

Los layouts solo se pueden comprobar con un navegador que los calcule. Un E2E nuevo, `e2e/desktop-layout.spec.ts`, abre cada vista a varios anchos con un perfil de escritorio y mide las cajas: bordes de la columna, filas del catálogo, bloques de rendimiento, alineación de las cifras y `scrollWidth` frente al ancho del viewport. Los tests de móvil (Pixel 7) no cambian.

## Risks / Trade-offs

- **`container-type: inline-size` aplica contención de tamaño en línea al área del remote**: su ancho ya no depende de su contenido. Es lo que se quiere (lo marca el `main`), pero un hijo más ancho desbordaría en vez de ensanchar el área. El E2E de scroll horizontal lo vigila.
- **Tres columnas de filas de 64 px** dan una pantalla densa. Es intencionado (más resultados a la vista), y cada fila sigue midiendo 64 px de alto: los objetivos táctiles no cambian.
- **El orden por filas** lleva el foco de izquierda a derecha y luego a la fila siguiente. Es el orden de lectura esperado, pero distinto del de una columna larga.
- **Las tablas de `/rendimiento` siguen en el orden de tabulación aunque no desborden.** En escritorio ninguna desborda, así que son tres pulsaciones de Tab que no hacen scroll (tienen nombre y foco visible). Dar `tabIndex` solo a las que desbordan pide un `ResizeObserver` en el remote; quitarlo sin más deja sin teclado la tabla de peticiones en un móvil con Chrome anterior al 130, que hace enfocables los contenedores que desbordan, y no sabemos qué versión llevan los dispositivos. Se mantiene.
- **Con un zoom del 400 %, la cabecera fija ocupa 56 de los 200 px de alto.** Ya pasaba antes de este cambio y queda fuera de su alcance: una cabecera que deja de ser fija en pantallas bajas cambia también el móvil en horizontal.

## Mediciones

Build de producción del 2026-12-21, gzip con `pnpm size`:

| Pieza | Antes | Después | Budget |
| --- | --- | --- | --- |
| CSS inicial del shell | 2.912 B | 3.250 B (+338 B) | 4 KB; parada en 3,5 KB |
| Shell inicial (JavaScript) | 81.519 B | 81.518 B | 81.920 B |
| `mf-insights` | 7.917 B | 7.994 B (+77 B: el contenedor, el bloque de budgets, la línea de la valoración y el singular del resumen) | 10 KB |

Capturas a 1280 × 800 y 360 × 740 de las cuatro vistas, con iTunes simulado:

- **Catálogo a 1280 px**: tres columnas de filas, de la 01 a la 03 en la primera fila; el buscador mide 640 px; la marca, el primer enlace de la navegación y el panel empiezan en el borde de la columna (x = 64 a 80).
- **Detalle**: la barra lateral empieza en el mismo borde que el catálogo (antes, 24 px más adentro).
- **`/rendimiento` a 1280 px**: las peticiones a todo el ancho; predicción y duplicados, JavaScript y budgets, y Web Vitals y lo hecho, en parejas de la misma altura.
- **A 360 px**: igual que antes salvo el título del catálogo, que ahora se parte en dos líneas equilibradas, y la navegación, 4 px más a la izquierda.
