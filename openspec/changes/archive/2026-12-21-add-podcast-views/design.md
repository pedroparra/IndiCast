# Design

## Context

- **El shell ya tiene**:
  - el cargador de remotes y `RemoteArea`, con aviso y «Reintentar»;
  - la cabecera con barra de carga, que sigue la descarga de remotes y las peticiones de datos;
  - el cliente de datos, compartido por `@indicast/shell-api` (`useQuery`), con `MfeScope` para atribuir cada petición.
- **Budget**: el JavaScript inicial del shell mide 76,7 KB de 80 KB. Quedan 3,3 KB para este cambio y para el cargador de Sentry de `add-error-monitoring`. Cada remote tiene 10 KB, de los que el contenedor de Module Federation ya se lleva unos 4,3 KB.
- **El design system ofrece**: `ic-search` (atajo «/» y ráfagas de teclas), `ic-sortable-table`, `ic-cover` (iniciales si la imagen no carga), `ic-relative-time` e `ic-network-status`. Sus estilos cargan en el shell, en un budget de 4 KB, del que quedan 1,8 KB.
- **iTunes** (comprobado el 2026-12-21; detalle en el `design.md` archivado de `add-data-layer`):
  - CORS abierto;
  - el lookup no trae la descripción del podcast: solo la tiene el `summary` del top 100;
  - el lookup con `limit=20` devuelve el podcast y hasta 20 episodios.
- **Portadas** (comprobado el 2026-12-21 sobre una portada de muestra): el CDN acepta cualquier tamaño y formato en el último segmento de la URL (`…/88x88bb.webp`).

| Variante | Bytes |
| --- | --- |
| PNG de 170 px (lo que da el feed) | 32.605 |
| JPEG de 170 px | 11.236 |
| WebP de 160 px | 6.472 |
| WebP de 88 px | 4.698 |
| WebP de 192 px | 7.786 |
| JPEG de 600 px (`artworkUrl600` del lookup) | 109.565 |

- **La maqueta elegida (dirección C)**:
  - catálogo en filas de 63 px con posición, portada de 44 px, título y autor;
  - detalle con portada de 72 px y tabla de episodios ordenable por fecha y duración.

## Goals / Non-Goals

**Goals:**

- Las tres vistas del enunciado como dos remotes, con navegación sin recargar y sin router de terceros.
- Ninguna petición repetida al navegar entre vistas ni entre remotes.
- Cada remote en su budget de 10 KB; el shell sube como mucho 1,2 KB. Tras los arreglos de accesibilidad subió 1.374 B, unos 150 B más: se aceptó en una segunda parada (ver «Mediciones»).
- Uso completo con teclado físico y entrada rápida, y foco gestionado al navegar.

**Non-Goals:**

- Hacer prefetch del remote o de los datos de la vista siguiente.
- Un reproductor persistente entre vistas (la maqueta lo sugiere; el enunciado pide el reproductor nativo en el detalle de episodio).

## Decisions

### D1. Dos remotes por dominio de datos: `mf-catalog` y `mf-podcast`

- **Qué**:
  - `mf-catalog` atiende `/`.
  - `mf-podcast` atiende `/podcast/{id}` y `/podcast/{id}/episode/{episodeId}`.
  - Cada remote expone un solo módulo, `./App`, que elige su subvista con `useRoute()`.
  - El shell monta el remote con `key` igual a su nombre. Al pasar del podcast al episodio, `mf-podcast` sigue montado: la barra lateral no parpadea y no se descarga nada.
- **Por qué**: el catálogo y el detalle son el caso real de dos equipos que comparten datos (el top 100). El podcast y el episodio comparten barra lateral y datos (el lookup).

| Alternativa | Por qué no |
| --- | --- |
| Un remote por vista (tres) | Duplica la barra lateral y suma otro contenedor de unos 4,3 KB; el paso de podcast a episodio desmontaría y volvería a montar todo. |
| Un único remote | Desaparece la frontera entre equipos que se quiere demostrar, y con ella la petición compartida entre remotes. |
| Un módulo expuesto por vista dentro de `mf-podcast` | El cambio de vista desmontaría la barra lateral y descargaría otro chunk. |

### D2. Router propio en el shell, sobre la History API

- **Qué**:
  - **Estado de ruta**: `{ path, search, navigation }` en un *store* mínimo leído con `useSyncExternalStore`, que escucha `popstate`.
  - **`navigate(to, { replace })`**: hace `pushState` o `replaceState` y notifica.
  - **`Link`**: es un `<a href>`. Intercepta el clic solo si es el botón principal, sin modificadores, sin `target` ni `download` y hacia el mismo origen. En cualquier otro caso deja actuar al navegador.
  - **`useRoute()`**: devuelve `params` (según la ruta casada), `query` (`URLSearchParams`) y la ruta.
  - **Tabla de rutas del shell**: `{ pattern, remote, label }`. El casado lo hace un comparador propio por segmentos (`:id`), de unas 15 líneas.
  - Una ruta sin casar muestra la vista «Página no encontrada» del propio shell.
- **Coste objetivo**: 0,6 KB gzip con `Link` y `ViewTitle` (D3).
- **Coste medido** (gzip como el budget): shell-api pasa de 481 B a 1.419 B (+938 B: *store*, `Link`, `navigate`, `useRoute`, `ViewTitle` con la restauración de D3 y `focusViewTitle`). La tabla de rutas, la vista no encontrada y la caché de remotes van en el chunk del shell. En total, el navegador descarga 1.374 B más, con los títulos del área de remote (D3): más del doble de los 0,6 KB previstos y unos 150 B por encima de la parada de 1,2 KB (ver «Mediciones»).
- **shell-api en un chunk con nombre** (`lib-shell-api`, con `splitChunks.cacheGroups`; `performance.chunkSplit` está obsoleto en Rsbuild 2 y, sin su `strategy`, plugin-react deja de crear `lib-react`): sin él, Rspack emitía dos copias idénticas, la que el shell ofrece a los remotes y la de respaldo del propio shell. El navegador solo descarga una, pero el budget contaba las dos. Es lo que Rsbuild ya hace con `lib-react`.

| Alternativa | Coste gzip (medido con el Rspack del repo, React externo) | Por qué no |
| --- | --- | --- |
| React Router 8.5.5 | 31.082 B | Casi diez veces el margen del shell. |
| wouter 3.13.0 | 2.696 B | Lo más ligero del ecosistema, pero el doble de lo que queda tras reservar sitio para Sentry, y trae casado con expresiones y anidamiento que no se usan. |
| Navigation API | 0 B | Hace la intercepción sola, pero es Baseline solo desde el 2026-01-13 (web-features 3.51.0) y el objetivo es Baseline ampliamente disponible. Una flota de dispositivos suele tener WebViews antiguas. |
| `URLPattern` para el casado | 0 B | No hace falta para tres rutas de segmentos fijos. |

- **Dónde vive**: el *store* y `Link`, `useRoute`, `navigate` y `ViewTitle` en `@indicast/shell-api`, el singleton compartido. Los remotes no empaquetan router y siempre ven la misma ruta que el shell. La tabla de rutas y la vista no encontrada, en `apps/shell`.
- **Regla de compatibilidad**: lo que añada `shell-api` debe ser aditivo. Un remote compilado contra una versión anterior sigue funcionando con un shell más nuevo, condición para desplegar cada uno por su lado.

### D3. Foco y título al navegar: `ViewTitle`

- **Qué**: `<ViewTitle>{nombre}</ViewTitle>` en `shell-api` hace tres cosas:
  - pinta el `<h1 tabIndex={-1}>` de la vista;
  - pone el título del documento como `«nombre» · IndiCast`;
  - si hay una navegación pendiente de foco, mueve el foco al título.
- **Cuándo hay foco pendiente**: lo marca cada navegación del usuario (un `Link`, `navigate` o `popstate`) y lo consume el primer `ViewTitle` que se monta o cambia de texto. La carga inicial no mueve el foco: un lector de pantalla empieza por arriba.
- **Volver atrás** (añadido tras la revisión de accesibilidad, que lo bloqueó):
  - **Problema**: se confiaba en la restauración del navegador. Pero el shell volvía a montar el remote con un `lazy` nuevo, que suspendía aunque el código ya estuviera descargado. El navegador restauraba sobre una página corta con «Cargando Catálogo…», y el foco iba al `<h1>`. Con teclado, la persona volvía a recorrer la lista de 100 desde arriba.
  - **Al salir por un `Link`**, el router guarda en la entrada actual del historial (`history.state`) la posición y el `href` del enlace pulsado. Los `replace` conservan ese estado.
  - **Al volver**, `ViewTitle` restaura la posición antes de pintar (`useLayoutEffect`, con `history.scrollRestoration = 'manual'`) y lleva el foco, con `preventScroll`, al enlace de la vista que tiene ese `href`. Si ya no está, al título.
  - **Sin aviso de carga**: el shell guarda un `lazy` por remote para toda la sesión, de modo que la vista vuelve a pintarse en el mismo render. Un «Reintentar» crea uno nuevo.
  - **Hueco reservado exacto**: las filas aún sin pintar reservaban 1 px más que las pintadas (el borde). Cada fila que se pintaba encogía, y la vuelta quedaba 27 px desplazada. Lo detectó el E2E; ahora reservan lo mismo.
  - En una navegación nueva, la página sube arriba y el foco va al título.
- **Traspaso del foco**: si un título con el foco desaparece (el «Cargando el podcast» que da paso al nombre del podcast), el siguiente título de la misma ruta lo recibe. Sin esto, el foco caía en `<body>`.
- **`focusViewTitle()`**: lleva el foco al título montado. Lo usan los avisos con «Reintentar»: si desaparecen con el foco dentro (el reintento salió bien), el foco va al título y no cae en `<body>`. Mientras se reintenta, el botón sigue en su sitio, con `aria-disabled`, y el foco no se mueve. Es una exportación nueva: aditiva (D2).
- **Remote que no llega**: mientras se descarga, y si falla, el área del shell pinta su propio `ViewTitle` con el nombre del área. El documento la nombra y el foco de la navegación tiene dónde ir; cuando el remote pinta su título, el traspaso le pasa el foco. Lo señaló la segunda revisión: con el remote caído no había `h1`, el foco caía en `<body>` y el título del documento era el de la vista anterior.
- **Alternativa descartada**: un anuncio en una región `aria-live` del shell sin mover el foco. Con teclado físico, la persona seguiría tabulando desde el enlace que pulsó, que ya no existe.

### D4. Módulo de dominio `@indicast/podcasts`, versionado y empaquetado en cada remote

- **Qué**:
  - `topPodcasts`: clave `itunes:top:v1`, 24 h. Normaliza a `{ id, rank, name, author, summary, cover }`.
  - `podcastDetail(id)`: clave `itunes:podcast:v1:{id}`, 24 h. Normaliza a `{ podcast: { id, name, author, cover } | null, episodes: [{ id, title, date, durationMs, description, audioUrl }] }`.
  - Utilidades de formato: fecha con `Intl.DateTimeFormat('es-ES')`, duración `h:mm:ss`, búsqueda sin tildes y URL de portada (D6).
- **Validación**: guardas a mano en la normalización. Una entrada mal formada se descarta, sin tirar la lista entera; una respuesta sin la estructura esperada lanza, y la capa de datos la convierte en error de formato. valibot 1.6.0 con un esquema mínimo del feed mide 1.376 B gzip (medido con el mismo arnés): dentro de un remote de 10 KB, más del triple que las guardas.
- **Empaquetado en cada remote, a propósito** (el `bundle-reviewer` de `add-data-layer` lo señaló):
  - Son unos 0,6 KB, que cada remote paga dentro de sus 10 KB.
  - Compartirlo como singleton de Module Federation obligaría al shell a proveerlo: el dominio pasaría a desplegarse con el shell y su peso iría al budget del shell.
  - La deduplicación no depende de compartir el código, sino la clave.
- **Versión en la clave**: si `mf-catalog` despliega una normalización nueva (`v2`) mientras `mf-podcast` sigue en `v1`, cada uno lee su forma y ninguno se rompe. Se pierde la petición compartida solo durante el despliegue escalonado.

### D5. Filtro del catálogo en la URL y anunciado

- **Qué**:
  - **El campo manda**: el texto vive en el estado del componente y filtra en cada pulsación. A la URL (`?q=`, con `navigate(…, { replace: true })`, que no llena el historial) llega 400 ms después de la última pulsación, y al momento si se abre un podcast, para que volver lo recupere. Si la URL cambia por fuera (atrás, adelante), el campo la sigue.
  - **Por qué no en cada pulsación** (lo señaló la revisión de accesibilidad): Chromium acepta unas 200 llamadas a la History API cada 10 s e ignora el resto. Al ignorarlas, el campo, que leía de la URL, se congelaba: con códigos de 13 dígitos tecleados de una vez, bastan 15. Un E2E con la protección activada lo reproduce: antes del arreglo, el campo se quedaba en «84000» mientras se escribía otra cosa. Playwright la desactiva por defecto (`--disable-ipc-flooding-protection`), y por eso no lo detectaba ningún test.
  - **Comparación**: minúsculas, NFD y sin marcas diacríticas (`\p{M}`), precalculado por podcast; contra título y autor.
  - El campo va dentro de `ic-search`: una ráfaga de teclas escribe en el campo y dispara `input`, igual que el teclado.
  - El número de resultados va en un `<p role="status">`, nunca `aria-live` sobre la lista (guía `dynamic-sort` de modern-web-guidance). Es la misma región que dice «Cargando podcasts…», para que el lector anuncie el cambio.
  - **Vacío**: «Sin resultados. Revisa el texto o borra el filtro.», texto de la maqueta, con un botón «Borrar filtro» que devuelve el foco al buscador. Sin lista vacía.
- **Sin `useDeferredValue`**: filtrar 100 elementos es inmediato. Se reconsideraría con miles de elementos.

### D6. Portadas a su tamaño, perezosas y con alternativa

- **Qué**: `coverUrl(url, px)` sustituye el último segmento `{w}x{h}bb.{ext}` por `{px}x{px}bb.webp`. Si la URL no sigue ese patrón, la devuelve intacta.
- **Tamaños**: fila de 44 px, se pide 88; barra lateral de 72 px, se pide 144. Siempre el doble, para pantallas de densidad 2.
- **En el HTML**:
  - Dentro de `ic-cover`: si la imagen no carga, quedan las iniciales.
  - `width`/`height` siempre, para no mover el diseño.
  - Lista: `loading="lazy"` a partir de la novena fila y ningún `fetchpriority`, porque las portadas de 44 px no son candidatas a LCP.
  - Barra lateral: `fetchpriority="high"`, porque es la imagen grande de la vista (guía `optimize-image-priority`).
  - Filas con `content-visibility: auto` y `contain-intrinsic-size: auto 63px`, siempre emparejados (guía `defer-rendering-heavy-content`). Es mejora progresiva: Baseline desde 2025-09-15, ignorada donde no existe.
- **Riesgo**: el patrón del CDN no está documentado. Ver Riesgos.

### D7. Descripción del episodio: `setHTML` nativo y DOMPurify diferido donde falte

- **Texto plano**: si la descripción no contiene etiquetas (`/<[a-z][\s\S]*>/i`), se pinta como texto de React en un párrafo con `white-space: pre-line`. Sin HTML y sin saneado.
- **Con HTML**, la misma lista blanca en los dos caminos:
  - **Elementos**: `p`, `br`, `div`, `span`, `b`, `strong`, `i`, `em`, `u`, `ul`, `ol`, `li`, `a` y `blockquote`. `div` y `span` se permiten, sin atributos, para no perder el texto que envuelven: DOMPurify no tiene equivalente a `replaceWithChildrenElements` (guía `sanitize-untrusted-html`).
  - **Atributos**: solo `href`.
  - **Si existe `Element.prototype.setHTML`** (Sanitizer API), se usa con esa configuración.
  - **Si no**, `import(/* webpackChunkName: "lazy-purify" */ 'dompurify')` con:
    - `ALLOWED_TAGS` y `ALLOWED_ATTR` iguales a la lista blanca, más `#text`;
    - `ALLOW_ARIA_ATTR: false`, `ALLOW_DATA_ATTR: false` y `KEEP_CONTENT: false`, para igualar el comportamiento nativo;
    - `RETURN_DOM_FRAGMENT: true`, para insertar nodos con `replaceChildren` sin volver a parsear una cadena (evita mXSS).
  - **Después, en los dos caminos**: cada `a` conserva su `href` solo si es `http:`, `https:` o `mailto:`, y lleva `target="_blank"` y `rel="noopener noreferrer"`.
- **Coste**: DOMPurify 3.5.1 ocupa 11,9 KB gzip en el chunk `lazy-purify` del build (en la propuesta se midió 3.5.2: 12.858 B). Va en un chunk diferido del remote con budget propio de 14 KB (delta de `performance-budget`), y solo lo descarga un navegador sin Sanitizer API.
- **Versión: 3.5.1, no 3.5.2.** La 3.5.2 se publicó el 2026-12-20, dentro de la antigüedad mínima que exige pnpm 11 a una versión nueva, y la instalación dejó una excepción en `pnpm-workspace.yaml`. Se quita la excepción en vez de saltarse la protección contra versiones comprometidas recién publicadas: las correcciones de seguridad de 3.5.2 (`SAFE_FOR_TEMPLATES`, `<selectedcontent>` y el nombre de la política de Trusted Types) no tocan esta configuración. El rango `^3.5.1` deja entrar 3.5.2 cuando cumpla la antigüedad.
- **En la flota real, DOMPurify será lo habitual.** Las WebViews antiguas por las que D2 descarta la Navigation API tampoco tendrán `setHTML`. En ellas, el primer detalle de episodio descarga el remote y además `lazy-purify` (11,9 KB), una sola vez y en cascada tras los datos. La carga diferida evita que lo pague quien no abre un episodio y que lo paguen los navegadores que sí tienen Sanitizer API.
- **Alternativa descartada**: un saneador propio que reconstruye nodos desde una lista blanca, de unos 0,4 KB. Ahorraría 12 KB a los navegadores sin Sanitizer API, pero el saneado es seguridad, y la guía es explícita: «load a library like **DOMPurify** only when native support is missing».
- **Disponibilidad**: la guía da la Sanitizer API en Chrome 146 y Firefox 148; web-features 3.51.0 la da en Chrome 159 y Firefox 158. **Comprobado**: el Chromium de Playwright (161.0.8219.4) tiene `Element.prototype.setHTML`. Los tests unitarios (jsdom, sin `setHTML`) ejercitan el camino de DOMPurify, también sin conexión. El E2E ejercita el nativo y comprueba que entonces `lazy-purify` no se descarga.

### D8. Episodios, reproductor y antigüedad

- **Episodios**: en `ic-sortable-table`, con columnas Título, Fecha y Duración. Fecha y Duración se ordenan por su valor (`data-type="date"` con ISO y `data-type="number"` con milisegundos en `data-value`). Arrancan en el orden de iTunes, del más reciente al más antiguo, sin `aria-sort` hasta que se ordena. Como la tabla mueve las filas por su cuenta, React la vuelve a montar (`key`) cuando cambian los episodios, no cada vez que llegan datos: una revalidación con los mismos episodios conserva el orden elegido y el foco.
  - **El orden, en la URL** (`?sort=duration-desc`, con `replace`): la tabla avisa con `ic-sort` y el remote lo guarda. Al volver de un episodio, React pinta las filas ya ordenadas y con su `aria-sort`, antes de que `ViewTitle` restaure la posición y el foco (D3). Ordenarlas después movería filas: sin `moveBefore`, que las WebViews antiguas no tienen, la fila con el foco lo perdería. Lo detectó la segunda revisión: al volver, la tabla salía sin ordenar y el foco quedaba fuera de la pantalla.
  - **Duración desconocida, al final** en los dos sentidos, en el remote y en `ic-sortable-table`; la celda no lleva `data-value`.
  - **Límite conocido**: si una revalidación trae un episodio nuevo, la tabla se vuelve a montar ya ordenada, pero el foco, si estaba en ella, cae en `<body>`. Pasa como mucho una vez al día por podcast. Los títulos se parten en varias líneas: en 360 px, cortados con «…», no se distinguían dos episodios de la misma serie. La duración se formatea a mano como `h:mm:ss`: `Intl.DurationFormat` es Baseline solo desde 2025-03-04.
- **Reproductor**: `<audio controls preload="none" src>`.
  - `preload="none"` garantiza que no se descarga nada hasta reproducir.
  - Va antes de la descripción, a mano sin hacer scroll.
  - Sin `loading="lazy"`: es de disponibilidad limitada (Chrome 150) y el reproductor está arriba de la vista (guía `lazy-load-video-and-audio`).
- **Antigüedad**:
  - Cada vista pinta «Actualizado» con `ic-relative-time` a partir del `updatedAt` del `QueryState`.
  - Si `stale` y hay error de conexión, un `ic-alert` dice que se muestran datos guardados y ofrece «Reintentar». Va en una región `aria-live="polite"` que existe desde el principio: una región que aparece con el aviso dentro no se anuncia. Mientras reintenta dice «Reintentando…», y si vuelve a fallar el texto cambia otra vez y se anuncia.
  - Las tres vistas lo hacen, también la del episodio.
  - Sin datos y con error, el mensaje de la capa de datos y «Reintentar» (`refresh`). Al reintentar vuelve el estado de carga, y un nuevo fallo es un aviso `role="alert"` nuevo.

### D9. Desarrollo, previsualización y E2E

- **Fallback de historial**: Rsbuild sirve `index.html` a las rutas sin archivo (`server.htmlFallback`, por defecto `'index'`); se comprueba con el E2E de enlace directo sobre `preview`. Los recursos del shell van con prefijo absoluto (`/`), que es el valor por defecto de Rsbuild: una URL profunda no rompe las rutas de los scripts.
- **Puertos**: `mf-catalog` en 3001 y `mf-podcast` en 3002. El E2E de «Cambiar la URL de un remote…» usa una segunda copia de `mf-catalog` en el 3003.
- **E2E con iTunes simulado**:
  - `e2e/fixtures/itunes.ts` genera un feed de 100 entradas y los lookups de forma determinista, con casos como «Música» o un podcast fuera del top 100. No hay JSON grande en el repo.
  - Las portadas se responden con una imagen mínima y el audio se intercepta para contar si se pide.
  - CI nunca llama a iTunes.
- **Comprobación manual con iTunes real**: durante la implementación, contra `preview`, con un script de Playwright en el scratchpad.

## Risks / Trade-offs

- **[El patrón de tamaño del CDN de portadas no está documentado]** → Comprobado sobre una portada real. Si una URL no lo sigue, se usa la original. Si el CDN deja de aceptarlo, la imagen falla y `ic-cover` muestra las iniciales. Un test fija el patrón.
- **[Saneado distinto según el navegador]** → La misma lista blanca en los dos caminos y el mismo posproceso de enlaces. Los vectores de ataque se prueban en el camino de DOMPurify (unitario) y en el nativo si el Chromium de E2E lo tiene.
- **[Un remote antiguo con un `shell-api` nuevo]** → Cambios solo aditivos en `shell-api` (D2). Si un día hay que romper, se versiona el módulo compartido.
- **[Mover el foco en cada navegación puede desorientar]** → Solo en navegaciones del usuario, nunca en la carga inicial. Al volver atrás, el foco vuelve al enlace por el que se salió, con la página donde estaba (D3).
- **[El lookup solo trae 20 episodios]** → El número que se muestra es el de episodios recibidos. Es lo que pide el enunciado y queda dicho en el README.
- **[El shell se queda sin margen para Sentry]** → **Parada explícita**: si el shell sube más de 1,2 KB, se para y se revisa qué sale del inicial antes de seguir.
- **[El CSS de las vistas lo paga todo el mundo]** → Los estilos de la barra lateral, la prosa y el reproductor van en el design system y suman 288 B al CSS inicial, aunque nunca se abra un detalle. Caben en el margen de 1,5 KB. Si las vistas crecen, cada remote llevará los suyos.
- **[Un remote pasa de 10 KB]** → **Parada explícita**: si un remote supera su budget, se para y se revisa antes de subir el límite.

## Mediciones

Builds de producción del 2026-12-21, con `pnpm size` (gzip de size-limit; 1 KB = 1024 B).

| Pieza | Antes | Después | Budget |
| --- | --- | --- | --- |
| Shell, JS inicial | 76,7 KB (76,2 KB descargados) | 77,5 KB (lo mismo que se descarga) | 80 KB |
| Shell, CSS | 2,2 KB | 2,6 KB | 4 KB |
| `mf-catalog` (contenedor 4,3 KB + vista 2,2 KB) | — | 6,4 KB | 10 KB |
| `mf-podcast` (contenedor 4,3 KB + vistas 3,9 KB) | — | 8,2 KB | 10 KB |
| `mf-podcast` · `lazy-purify` | — | 11,9 KB | 14 KB |

**La parada del shell se disparó.** La primera medición dio 78,4 KB, +1.808 B según el budget, por encima del tope de 1,2 KB. Se paró a revisar. El budget contaba dos veces shell-api, que había pasado de 481 B a 1.192 B: el navegador descarga una copia y nunca la otra (D2). Con shell-api en un chunk con nombre, el budget mide lo mismo que se descarga, y el crecimiento real es de 1.076 B, por debajo del tope. Margen para Sentry: 2,8 KB.

**Y se volvió a disparar con los arreglos de accesibilidad.** La restauración del foco y la posición (D3), el traspaso del foco, `focusViewTitle` y la caché de remotes llevaron el shell a 79.458 B: +1.445 B sobre lo que se descargaba antes del cambio. Se paró a revisar:

- **Recortado**: `history.state` solo lo escribe este router, así que sobraba validarlo y mezclarlo con estados ajenos. −98 B, hasta 79.360 B (+1.347 B).
- **Revisado y descartado**: el resto del chunk del shell (capa de datos, área de remote, cabecera) se necesita al arrancar. Diferir la vista no encontrada ahorraría unos 50 B a cambio de una petición más.
- **Decisión**: aceptar unos 120 B por encima del tope. Son los tres hallazgos de gravedad alta de la revisión, que la bloqueaban: sin ellos, la vuelta atrás obliga a recorrer otra vez la lista con el teclado. Margen para Sentry: 2,5 KB, para un cargador diferido (`add-error-monitoring`).

Los remotes crecen 135 B (`mf-catalog`) y 228 B (`mf-podcast`), dentro de su budget.

**Segunda revisión de accesibilidad.** Los títulos del área de remote suman 27 B al shell: 79.387 B, +1.374 B sobre lo que se descargaba antes del cambio, unos 150 B por encima del tope. Se acepta con el mismo argumento: con una red inestable, que un remote no llegue es lo normal. Margen para Sentry: 2,5 KB. El orden de la tabla en la URL y los reintentos suben `mf-podcast` a 8.398 B (+544 B) y `mf-catalog` a 6.588 B (+138 B); el CSS, a 2.618 B.

**iTunes real** (comprobación manual, tarea 5.5): las tres vistas se pintan con datos reales, con CORS abierto (`access-control-allow-origin: *` en el top y en el lookup). Del catálogo al episodio hay dos peticiones de datos: el top 100, una vez, y el lookup. El detalle encuentra el top 100 en caché. Se descargan 38 de las 100 portadas, todas en WebP a su tamaño, y ningún audio.

## Migration Plan

- Se retira `apps/mf-hello`: su remote, su budget, su entrada en `remotes.config.js`, sus servidores de Playwright y sus menciones en el README y en los E2E pasan a los remotes nuevos.
- No hay datos que migrar: las claves de caché son nuevas.
- Volver atrás un remote es editar `remotes.config.js` (ya cubierto por «Cambiar la URL de un remote no requiere recompilar el shell»).
