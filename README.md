# IndiCast

La prueba técnica «Podcaster»: el top 100 de podcasts de iTunes, el detalle de cada podcast y de cada episodio, y una caché de 24 h. El mismo código sirve en una pantalla de 360 px y en escritorio.

**En producción: <https://indicast-delta.vercel.app>.** El shell y cada remote están publicados por separado en Vercel, cada uno en su URL ([cómo se publica](#publicarlo-en-vercel)).

Qué hace la app:

- **[Catálogo](#vistas)**: el top 100 con un filtro inmediato por título y autor, que no distingue mayúsculas ni tildes y se guarda en la URL.
- **[Detalle de podcast y de episodio](#vistas)**: la tabla de episodios, ordenable por fecha y duración, y cada episodio con su botón «Reproducir» y su descripción saneada.
- **[Un reproductor que no se corta](#vistas)**: el episodio sigue sonando mientras se busca otro, con una barra abajo en todas las vistas y los controles del sistema (pantalla de bloqueo, auriculares).
- **[Con mala conexión o sin ella](#capa-de-datos)**: lo descargado se guarda 24 h en el dispositivo, se muestra sin red con un aviso y se refresca al volver la conexión.
- **[Predicción de búsquedas](#predicción-de-búsquedas)**: la app aprende en el dispositivo qué se consulta y prepara el detalle probable antes de que se abra, sin multiplicar la carga del backend.
- **[Monitorización de errores](#monitorización-de-errores)**: Sentry solo se descarga cuando hay un error que enviar, y cada evento dice qué microfrontend falló.
- **[Página de rendimiento](#página-de-rendimiento)**: en la propia app y sin jerga, si va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción, medido en el dispositivo. Las cifras exactas, en un desplegable.

Cómo está construida:

- **[Microfrontends que no se rompen entre sí](#diez-cosas-que-probar)**: un shell carga los remotes en tiempo de ejecución, y si un remote cae no arrastra a los demás.
- **[El peso del bundle como restricción](#comandos)**: budgets gzip que CI hace cumplir en cada cambio, no una optimización para después.

El enunciado de partida está en [`docs/enunciado.md`](docs/enunciado.md); qué hace cada archivo, en [`docs/archivos.md`](docs/archivos.md); cómo se ha usado la IA, en [`docs/IA.md`](docs/IA.md); y las reglas para personas y agentes, en [`AGENTS.md`](AGENTS.md).

## Capturas

El mismo código en escritorio y en el móvil: cada vista se adapta al ancho que recibe. Tomadas el 21 de diciembre de 2026 del build de producción (`pnpm preview`), con datos reales de iTunes, a 1280 × 800 y a 360 × 740.

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/escritorio-catalogo.webp" alt="Catálogo en escritorio: el buscador y los podcasts en tres columnas, numerados del 01 en adelante, con portada, título y autor."></td>
    <td width="50%"><img src="docs/capturas/escritorio-podcast.webp" alt="Detalle de un podcast en escritorio: el enlace «Volver al catálogo» arriba, barra lateral con portada y descripción, y la tabla de episodios con fecha y duración."></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/escritorio-episodio.webp" alt="Detalle de un episodio en escritorio: el enlace «Volver al podcast» arriba, título, fecha y duración, el botón «Pausar» y la descripción; abajo, la barra del reproductor con la portada, el título, el control de posición y sus botones."></td>
    <td><img src="docs/capturas/escritorio-rendimiento.webp" alt="Página de rendimiento en escritorio: cuatro respuestas de dos en dos, cada una con una cifra grande (¿Va rápida?, ¿Cuánto pesa?, ¿Cuánto usa internet? y ¿Acierta la predicción?), el bloque «Probar la app» con la red de la pestaña (Normal, Lenta y Sin conexión) y los botones «Borrar datos guardados» y «Borrar historial», la lista «Qué hace la app para ir rápida» y el desplegable «Detalle técnico», cerrado."></td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%"><img src="docs/capturas/movil-catalogo.webp" alt="Catálogo en el móvil, en una sola columna."></td>
    <td width="25%"><img src="docs/capturas/movil-podcast.webp" alt="Detalle de un podcast en el móvil: el enlace «Volver al catálogo», la cabecera del podcast y la tabla de episodios debajo."></td>
    <td width="25%"><img src="docs/capturas/movil-episodio.webp" alt="Detalle de un episodio en el móvil: el enlace «Volver al podcast», la cabecera del podcast, el título y el botón «Pausar»; abajo, la barra del reproductor con la portada, el título y sus botones."></td>
    <td width="25%"><img src="docs/capturas/movil-rendimiento.webp" alt="Página de rendimiento en el móvil: las respuestas una debajo de otra, con su cifra grande y una frase que la explica."></td>
  </tr>
</table>

## Estado

Cambios aplicados:

- [`add-foundation`](openspec/changes/archive/2026-12-21-add-foundation/): la base del monorepo y un _walking skeleton_ con un shell y un remote de prueba (`mf-hello`). Comparten React como singleton, el shell muestra un aviso con «Reintentar» si el remote falla, y CI vigila tipos, tests, specs, budgets y duplicados.
- [`add-design-system`](openspec/changes/archive/2026-12-21-add-design-system/): cinco Web Components sin librería (2,6 KB gzip, cargados después del primer render), tokens de la dirección visual «Utilitario» (alto contraste), una demo sin framework y la cabecera del shell. Pensado para teclado físico y ráfagas de teclas.
- [`add-data-layer`](openspec/changes/archive/2026-12-21-add-data-layer/): la capa de datos propia, sin dependencias, que comparten todos los MFEs (+3,3 KB gzip en el shell). Deduplica, guarda en el dispositivo, funciona sin conexión, reintenta sin crear avalanchas y atribuye cada petición a su MFE ([detalle](#capa-de-datos)).
- [`add-podcast-views`](openspec/changes/archive/2026-12-21-add-podcast-views/): las tres vistas del enunciado en dos remotes, `mf-catalog` (6,4 KB gzip) y `mf-podcast` (8,2 KB), con un router propio (el shell crece 1,3 KB). El catálogo y el detalle comparten una sola petición del top 100 aunque sean remotes distintos ([detalle](#vistas)). Retira `mf-hello`.
- [`add-search-prediction`](openspec/changes/archive/2026-12-21-add-search-prediction/): la predicción de búsquedas. Aprende en el dispositivo, prepara el remote y los datos del destino probable y sugiere los podcasts consultados a menudo. El shell inicial crece 1,4 KB y el resto llega después del primer render (1,5 KB) ([detalle](#predicción-de-búsquedas)).
- [`add-error-monitoring`](openspec/changes/archive/2026-12-21-add-error-monitoring/): la monitorización de errores con Sentry. Recoge los errores desde el arranque, atribuye cada uno a su MFE y descarga el SDK (18,7 KB) solo cuando hay algo que enviar. El shell inicial crece 565 B ([detalle](#monitorización-de-errores)).

- [`add-insight-pages`](openspec/changes/archive/2026-12-21-add-insight-pages/): la página `/rendimiento` en un remote nuevo, `mf-insights` (7,7 KB gzip). Muestra las peticiones de la sesión, la predicción, el JavaScript descargado y las Web Vitals. El shell crece 141 B ([detalle](#página-de-rendimiento)).

- [`add-desktop-layout`](openspec/changes/archive/2026-12-21-add-desktop-layout/): el diseño en pantallas anchas. Una columna de página centrada, el catálogo en columnas en el orden del teclado, el detalle alineado y `/rendimiento` como panel de dos columnas. Cada vista se adapta al ancho de su contenedor, no al del viewport. Casi todo CSS: +338 B, y la vista de 360 px queda como estaba ([detalle](#vistas)).

- [`add-back-links`](openspec/changes/archive/2026-12-21-add-back-links/): «Volver al catálogo» y «Volver al podcast» encima de los detalles. Vuelven por el historial si la vista anterior es su destino (con el filtro, el orden y el foco como estaban) y, si se entró por un enlace directo, llevan al destino sin salir de la app.

- [`add-loading-feedback`](openspec/changes/archive/2026-12-21-add-loading-feedback/): esqueletos mientras cargan el catálogo y el detalle, con las clases de la vista real para que nada salte, cuatro iconos SVG embebidos en el CSS (volver, buscar, reintentar y sin conexión) y un fundido breve al aparecer las vistas. Sin movimiento con la preferencia de movimiento reducido. El CSS del shell sigue en su budget de 4 KB.

- [`simplify-performance-page`](openspec/changes/archive/2026-12-21-simplify-performance-page/): `/rendimiento` para quien no es técnico. Cuatro preguntas respondidas con una cifra y una frase, lo que hace la app para ir rápida en lenguaje llano y las tablas de siempre en un desplegable «Detalle técnico».

- [`add-audio-fallback`](openspec/changes/archive/2026-12-21-add-audio-fallback/): si el audio de un episodio no carga (un bloqueador de anuncios, la red), la vista lo dice junto al reproductor y ofrece abrirlo en otra pestaña, en vez de dejar un botón gris que no responde. +150 B en `mf-podcast`.

- [`add-persistent-player`](openspec/changes/archive/2026-12-21-add-persistent-player/): el audio sigue sonando al cambiar de vista. La página del episodio solo tiene un botón «Reproducir», y el reproductor es una barra de una fila abajo, en todas las vistas. Los controles del sistema muestran el episodio. El shell inicial crece 672 B; la barra y sus estilos van en un chunk diferido de 2,7 KB que se descarga la primera vez que suena algo ([detalle](#vistas)).

Cómo se aprueba cada cambio está explicado en [`docs/IA.md`](docs/IA.md#cómo-se-trabaja).

## Predicción de búsquedas

Quien usa la app suele volver a lo mismo: los mismos podcasts y las mismas búsquedas. IndiCast aprende eso en el dispositivo y prepara el destino probable (el código del remote y sus datos) antes de que se abra. Cuando se abre, se pinta desde la caché: sin aviso de carga y sin esperar a la red.

Con una ráfaga de teclas terminada en Intro que deja un único podcast, medido contra iTunes, el prefetch tardó 367 ms en llegar y la vista no los esperó. Las métricas de esa sesión lo cuentan: `{ requests: 1, hits: 1, savedMs: 366, bytes: 7816, unusedBytes: 0 }`.

**Qué aprende.** Para cada destino, un peso que suma 1 por visita y se reduce a la mitad cada semana (frecencia con decaimiento exponencial). Lo de todos los días pesa más que lo de una vez, y lo de hace meses se olvida. Aprende también qué búsqueda llevó a qué destino. Son unas pocas líneas de aritmética, sin modelo de aprendizaje automático ni dependencias, y caben en 50 destinos y 100 búsquedas.

**Cuándo prepara**, de la señal más fiable a la menos:

| Señal                         | Cuándo                      | Qué prepara                                                                                                                              |
| ----------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Pulsar un enlace              | al tocarlo, antes de soltar | ese destino: la petición sale menos de 1 ms después de `pointerdown`                                                                     |
| Foco del teclado en un enlace | tras 300 ms sin moverse     | ese destino (el foco que solo pasa no prepara nada)                                                                                      |
| Búsqueda                      | tras 400 ms sin cambios     | el primer resultado, si su probabilidad estimada llega al 60 %. Un resultado único es siempre el 100 %, como al pegar un nombre completo |
| Buscador vacío                | tras 1–5 s al azar          | hasta dos destinos del historial con al menos el 30 % del peso cada uno                                                                  |

La probabilidad usa suavizado aditivo: una visita entre 30 resultados da un 27 % y no se prepara; dos búsquedas iguales que acabaron en el mismo destino dan un 74 % y sí.

**Límites**, porque muchos usuarios a la vez comparten el mismo backend:

- Nada sin conexión, con la app oculta o lo que sigue fresco en la caché. Prioridad baja (`fetch(…, { priority: 'low' })`) y sin reintentos.
- Como mucho 8 prefetch especulativos seguidos, de una en una, y una más por minuto. Es un límite de ritmo y no un total, porque la app puede pasar horas abierta.
- Un toque en pantalla cuenta como especulativo, porque hacer scroll por la lista también empieza tocando una fila. Lo que se pulsa con ratón o lápiz no cuenta: la vista lo pediría igual.
- Con ahorro de datos o red 2G, solo lo que se pulsa con ratón o lápiz.
- Lo del historial espera de 1 a 5 s al azar: si muchos usuarios abren la app a la vez, sus prefetch no llegan juntos al backend.
- Cambiar la búsqueda, navegar u ocultar la app cancela lo que no ha empezado.

**Lo que se ve.** Con el buscador vacío, el catálogo muestra «Consultados a menudo» (hasta tres podcasts con al menos dos visitas recientes) en el mismo render que la lista, para que esta no salte. El historial se borra en `/rendimiento`, en «Probar la app».

**Privacidad.** Todo se queda en el dispositivo (`localStorage`), caduca tras unos 30 días sin uso y se poda al arrancar, porque un dispositivo puede ser compartido. No sale nada a ningún servidor.

**Cuánto pesa.** El shell inicial crece 1.426 B gzip: leer el historial, las sugerencias y el contrato entre MFEs. Escuchar las navegaciones, aprender, puntuar y decidir llega después del primer render en `lazy-predict` (1.536 B, con budget propio de 3 KB). El diseño se fijó una parada de 1,2 KB y saltó. Se movió el aprendizaje al chunk diferido y se justificó el resto ([D11](openspec/changes/archive/2026-12-21-add-search-prediction/design.md)).

**Medirlo.** En la consola, por depuración remota:

```js
__INDICAST_DATA__.prefetch(); // { requests, hits, savedMs, bytes, unusedBytes }
__INDICAST_DATA__.records().filter((r) => r.prefetch); // cada prefetch, con su MFE, bytes y duración
```

**Lo que cambió al medir.** En la primera versión, un toque no contaba en el budget. Cinco pulsaciones sin soltar dejaron 49 KB sin usar, y en una lista táctil eso es cada scroll. Desde entonces, un toque cuenta como especulativo.

Diseño completo, alternativas descartadas y mediciones: [`design.md`](openspec/changes/archive/2026-12-21-add-search-prediction/design.md).

## Monitorización de errores

Un error en un dispositivo solo se ve en ese dispositivo, salvo que llegue a alguna parte. La app lo envía a Sentry, sin pagarlo en el arranque.

**Qué se recoge, desde antes del primer render:**

- los errores sin capturar y las promesas rechazadas sin gestionar;
- el error de cada remote que cae en su área: no carga o falla al renderizar;
- las piezas diferidas que no llegan (`lazy-predict`, `lazy-ui`);
- los avisos de la capa de datos: peticiones duplicadas, con los dos MFEs que las lanzaron, y peticiones que se saltan la capa.

**Cuándo se descarga el SDK.** Solo cuando hay algo que enviar, y solo con conexión:

|                                                                                                                                                                         | gzip     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Lo que añade al shell inicial: la cola de errores y su conexión                                                                                                         | 565 B    |
| `lazy-monitoring`: el cliente mínimo de `@sentry/browser` 11.28.0, sin su código de depuración ni de trazas (marcas de compilación del SDK), con budget propio de 20 KB | 19.167 B |
| `Sentry.init()` con las integraciones por defecto, medido y descartado                                                                                                  | 30.294 B |

Una sesión sin errores no descarga nada. Si el error ocurre sin conexión, espera a que vuelva.

**Cada evento dice qué MFE falló** (etiqueta `mfe`, con los nombres del registro de peticiones):

- el remote que falló, cuando se sabe;
- en un error global, el remote que sirve el marco más reciente de la pila que sea de un remote (un remote que usa mal un componente compartido falla dentro de React, que sirve el shell);
- si no, `shell`.

**Migas para reconstruir lo que pasó**: las 10 últimas navegaciones y las 20 últimas peticiones de la capa de datos, con su MFE, origen, estado y duración.

**Límites, pensados para muchos dispositivos que fallan a la vez cuando cae un servicio:**

- como mucho 10 eventos por carga de página;
- el mismo error seguido cuenta una vez;
- muestreo configurable;
- el SDK respeta los límites que pide Sentry (`429`, `Retry-After`, `X-Sentry-Rate-Limits`).

**Privacidad:**

- Sin usuario, cookies, cabeceras, cuerpos ni parámetros de búsqueda (`dataCollection` del SDK).
- Ninguna URL lleva la búsqueda: lo que se escribe en un buscador puede ser privado.
- Sentry guarda la IP del envío salvo que el proyecto lo desactive. Es el ajuste «Prevent Storing of IP Addresses» de Sentry, no del cliente.

**Configuración en despliegue**: `/monitoring.config.js`, generado por entorno como `/remotes.config.js`, sin recompilar el shell.

```js
window.__INDICAST_MONITORING__ = {
  dsn: 'https://<clave>@<org>.ingest.sentry.io/<proyecto>', // vacío: no se descarga ni se envía nada
  environment: 'produccion',
  release: '1.4.2',
  sampleRate: 1,
};
```

El del repo lleva `dsn: ''`: en local no sale nada. Para verlo con tu proyecto de Sentry:

1. Pon su DSN en `apps/shell/dist/monitoring.config.js`, tras `pnpm build`.
2. Arranca `pnpm preview`.
3. Detén el remote del detalle (puerto 3002) y abre un podcast.

Los E2E lo prueban sin cuenta: sirven otro `monitoring.config.js` con un DSN de `sentry.invalid` e interceptan los envíos.

**Fuera de alcance**: subir los _source maps_ (necesita un token de la organización; el diseño explica cómo), trazas, Session Replay y el transporte sin conexión con IndexedDB. Diseño completo: [`design.md`](openspec/changes/archive/2026-12-21-add-error-monitoring/design.md).

## Página de rendimiento

`/rendimiento` muestra cómo va la app en este dispositivo, sin herramientas de desarrollo y sin jerga. La sirve su propio remote, `mf-insights` (puerto 3004): se despliega por su lado y, si cae, el catálogo sigue. El shell solo paga la ruta y la navegación (+141 B).

Arriba, cuatro preguntas, cada una con una cifra grande y una frase que la explica:

- **¿Va rápida?** Cuánto tardó en verse el contenido principal, si se movió al cargar y cuánto tarda en responder a un toque.
- **¿Cuánto pesa?** El código descargado en esta visita, comprimido, y el límite que no puede pasar para arrancar.
- **¿Cuánto usa internet?** Cuántas peticiones se sirvieron sin salir a la red, porque ya estaban guardadas o porque otra parte de la app las estaba pidiendo.
- **¿Acierta la predicción?** De lo que preparó en segundo plano, cuánto abriste después, y cuánto tiempo te ahorró.

Después, «Probar la app». Primero, la red: tres opciones, «Normal», «Lenta (3 segundos más por petición)» y «Sin conexión», que simulan la red de esta pestaña al momento. La simulación frena o corta las peticiones de datos y los remotes que aún no se habían cargado; las portadas y el audio los pide el navegador por su cuenta y no se frenan. Su código va en un chunk aparte (`lazy-network`, 0,5 KB) que solo se descarga al abrir esta página o si la pestaña ya tenía un modo guardado. Debajo, «Borrar datos guardados» vacía lo que la app guarda 24 h para abrir sin esperar, así que la siguiente visita es como la primera, y «Borrar historial» vacía lo que ha aprendido la predicción.

Sigue «Qué hace la app para ir rápida», en lenguaje llano. Al final, «Las cifras exactas»: un desplegable nativo (`<details>`), cerrado al entrar, con lo que mira un desarrollador:

- **Peticiones de la sesión**, por MFE y por origen: red, caché, compartida con otra en curso, guardada, error y fuera de la capa, con una leyenda de cada origen.
- **Predicción**: prefetch, aciertos, tiempo ahorrado y bytes descargados sin usar.
- **JavaScript descargado** por cada pieza (Resource Timing), junto a los budgets que CI hace cumplir, inyectados desde `.size-limit.json` en el build. Los remotes envían `Timing-Allow-Origin` para que el navegador dé su tamaño. Sin esa cabecera, la página lo dice en vez de mostrar un cero.
- **Web Vitals de la carga** (LCP, CLS e INP) con su valoración. Las mide `web-vitals` 6.2.3 en un chunk aparte (3,0 KB) que solo se descarga al abrir la página. Calcular el INP a mano es lo que la guía de Chrome desaconseja.
- **Peticiones duplicadas**, solo si la capa de datos ha avisado de alguna: cada URL pedida con dos claves y los MFEs que la pidieron.

Leer los datos no hace peticiones: la página consulta el cliente de datos cada 2 segundos, y solo mientras está a la vista.

## Requisitos

- **Node 24** (ver `.nvmrc`).
- **pnpm 11.4.0**: `corepack enable` lo activa con la versión fijada en `package.json`.

## Probarlo en local

```sh
pnpm install --frozen-lockfile   # instala dependencias y los hooks de git
```

### Desarrollo (sin minificar)

```sh
pnpm dev
```

Abre <http://localhost:3000>. El shell (puerto 3000) carga cada remote desde su propio servidor: el catálogo, `mf-catalog`, del 3001; el detalle, `mf-podcast`, del 3002; y la página de rendimiento, `mf-insights`, del 3004. Los datos vienen de iTunes, que acepta peticiones desde el navegador (CORS abierto), así que no hay proxy. Los cambios en el shell se recargan solos. Los de un remote requieren recargar la página: un remote no tiene página propia y su HMR está desactivado a propósito (ver `apps/mf-catalog/rsbuild.config.ts`).

### Producción (minificado)

```sh
pnpm preview   # compila el shell y los remotes y sirve los builds en los mismos puertos
```

Para abrirla desde un móvil en la misma red, sírvela abierta a la red local con `pnpm preview -- --host 0.0.0.0` y abre la dirección «Network» que muestra el shell (por ejemplo, `http://192.168.1.25:3000`). El shell pide cada remote al mismo equipo desde el que se abrió (`apps/shell/public/remotes.config.js`).

### Publicarlo en Vercel

```sh
pnpm deploy:vercel   # compila y publica los tres remotes y, después, el shell
```

Necesita la CLI de Vercel con la sesión iniciada (`vercel login`). Cada pieza va a su propio proyecto y su URL, como en local cada una en su puerto: `indicast-catalog.vercel.app`, `indicast-podcast.vercel.app`, `indicast-insights.vercel.app` y el shell, en <https://indicast-delta.vercel.app>. El script (`scripts/deploy-vercel.ts`) publica primero los remotes y genera para el shell un `remotes.config.js` con sus URLs de producción. Así, publicar de nuevo un remote, o volver a una versión anterior desde Vercel, no obliga a tocar el shell.

### Diez cosas que probar

1. **Un remote caído no tumba el shell.** Arranca solo el shell (`pnpm --filter @indicast/shell dev`): verás la cabecera y, en el área del remote, el aviso con «Reintentar». Arranca el catálogo en otra terminal (`pnpm --filter @indicast/mf-catalog dev`) y pulsa «Reintentar»: aparece sin recargar la página.
2. **Cambiar la URL de un remote no requiere recompilar el shell.** Con `pnpm preview` en marcha, edita `apps/shell/dist/remotes.config.js` (por ejemplo, para apuntar a otro puerto) y recarga. En un despliegue, ese archivo se genera por entorno; así se puede volver atrás un remote sin tocar el shell.
3. **React es uno solo.** Los remotes leen los datos con el cliente del shell, y el filtro y la navegación funcionan: con dos copias de React, los hooks fallarían.
4. **Los componentes no dependen de React.** `pnpm --filter @indicast/ui dev` abre en <http://localhost:3009> la demo del design system en HTML puro: pulsa «/» para ir al buscador, teclea muy rápido un código terminado en Intro para ver cómo se distingue una ráfaga de teclas de la escritura manual, ordena la tabla y desconecta la red (DevTools → Network → Offline) para ver el aviso y las portadas con iniciales.
5. **Lo que se salta la capa de datos se ve.** Con `pnpm preview` abierto, ejecuta en la consola de DevTools `await fetch('/remotes.config.js?prueba')` y después `__INDICAST_DATA__.records()`: la petición aparece como `unattributed`, a nombre de «sin atribuir», porque no pasó por la capa.
6. **Dos remotes, una petición.** Abre directamente un podcast (por ejemplo <http://localhost:3000/podcast/1535809341>) y pulsa «IndiCast» para ir al catálogo. `__INDICAST_DATA__.records()` muestra el top 100 pedido a la red una sola vez, a nombre de `mf-podcast`, y servido desde la caché al catálogo. Cada remote trae su propia copia de la consulta: lo que los une es la clave.
7. **La predicción.** Con `pnpm preview`, escribe en el buscador el nombre completo de un podcast (o pégalo) y espera medio segundo. `__INDICAST_DATA__.records().filter((r) => r.prefetch)` muestra su detalle ya pedido, con prioridad baja. Ábrelo: aparece sin «Cargando», y `__INDICAST_DATA__.prefetch().hits` vale 1. Abre un podcast dos veces y vuelve al inicio: aparece en «Consultados a menudo».
8. **La página de rendimiento.** Recorre el catálogo y un par de podcasts y pulsa «Rendimiento»: arriba verás si va rápida, cuánto pesa, cuánto ha usado internet y si ha acertado la predicción. Abre «Detalle técnico» para ver las peticiones de cada MFE, el JavaScript que ha descargado cada pieza y las Web Vitals de la carga.
9. **Una red lenta o caída, sin herramientas.** En `/rendimiento`, «Probar la app»: elige «Lenta» y abre un podcast que no hayas visto (cada petición espera 3 s, así que se ven los esqueletos y la barra de carga), o «Sin conexión» y vuelve al catálogo (sale de lo guardado) o abre un podcast nuevo (aviso con «Reintentar»). La cabecera dice «(simulada)» en todas las vistas. Dura lo que la pestaña, también al recargar; para volver, «Normal». Con «Borrar datos guardados» puedes repetir una primera visita.
10. **Escritorio y móvil con el mismo código.** Abre el catálogo en una ventana ancha y estréchala poco a poco: pasa de tres columnas a dos y a una sin recargar, y con el tabulador el foco recorre los podcasts en el orden en que se leen. En `/rendimiento`, con «Detalle técnico» abierto, a 360 px la tabla de peticiones muestra una sombra en el borde por el que tiene más columnas.

## Vistas

Tres rutas sin `#`, cada una a su remote: `/` (catálogo, `mf-catalog`), `/podcast/{id}` y `/podcast/{id}/episode/{id}` (detalle, `mf-podcast`). Una cuarta, `/rendimiento`, va a `mf-insights` ([detalle](#página-de-rendimiento)). El router es propio, sobre la History API, y vive en `@indicast/shell-api`: suma 0,9 KB (1,3 KB en el shell con la tabla de rutas) frente a los 30,4 KB de React Router o los 2,6 KB de wouter, y los remotes no empaquetan ninguno.

- **Catálogo.** Los 100 podcasts con portada, título y autor, y un filtro inmediato por título y autor que no distingue mayúsculas ni tildes y anuncia el número de resultados sin mover el foco. El filtro vive en la URL: al volver de un detalle sigue ahí. Una ráfaga de teclas terminada en Intro (un dispositivo que teclea un código de golpe) también filtra, y veinte seguidas no lo bloquean: la URL se actualiza al dejar de escribir, porque Chromium ignora la History API tras unas 200 llamadas en 10 s. Pulsa «/» para ir al buscador.
- **Detalle de podcast.** Barra lateral con portada, título, autor y descripción, y la tabla de episodios con fecha y duración, ordenable. El orden va en la URL: al volver de un episodio, la tabla sigue ordenada.
- **Detalle de episodio.** La misma barra lateral, que enlaza al podcast, la descripción y un botón «Reproducir», que pasa a «Pausar» si ese episodio es el que suena. No se descarga audio hasta pulsarlo.
- **Reproductor.** Al pulsar «Reproducir» aparece abajo una barra de 64 px, menos del 12 % de la pantalla. Se queda en todas las vistas, y el audio sigue sonando al buscar otro episodio u otro podcast: el `<audio>` es del shell, no de la vista, así que no se desmonta con ella. Tiene el título, que lleva a su episodio, el podcast, retroceder 15 s, reproducir o pausar, avanzar 30 s y cerrar. Donde cabe, también la portada y un control de posición nativo (`<input type="range">`) que dice el punto en palabras («12 minutos y 3 segundos de 1 hora»). Reproducir otro episodio para el anterior. La pantalla de bloqueo, las notificaciones y los auriculares muestran el episodio y lo controlan (Media Session API). Mientras el audio carga, la barra lo dice, también al lector de pantalla. En el móvil caben la portada, retroceder, reproducir y cerrar; avanzar, desde 480 px. La barra llega en un chunk aparte (2,7 KB con sus estilos) la primera vez que suena algo; si no llega, el audio se para al salir del episodio, para que nunca suene sin controles.
- **Volver.** Cada detalle empieza con un enlace para volver: «Volver al catálogo» en el podcast y «Volver al podcast» en el episodio. Si se llegó desde allí, vuelve por el historial y la vista aparece como se dejó: el filtro, el orden, el scroll y el foco en lo que se abrió. Si se entró por la URL, lleva al destino sin salir de la app, y el Atrás del navegador devuelve a donde se entró. Está también mientras carga el detalle o si no se puede cargar. Sigue siendo un enlace: con Ctrl o ⌘ se abre en otra pestaña. Cuesta 47 B en el shell.

En escritorio, el contenido ocupa una columna centrada de 72rem como máximo, y la cabecera y la navegación se alinean con ella. Cada vista se adapta al ancho de su área con container queries, no al del viewport: si mañana una vista aparece en un panel lateral, se adapta a ese panel.

- **Catálogo**: a partir de 40rem de área, las filas se reparten en columnas de 20rem como mínimo (tres a 1280 px), por filas y en el orden del DOM, que es el del tabulador y el del lector de pantalla. Las portadas no crecen: no se descarga ni un byte más.
- **Detalle**: la barra lateral y la tabla, alineadas con el borde de la columna.
- **`/rendimiento`**: las cuatro respuestas de dos en dos; lo demás, a todo el ancho. Las tablas del detalle que no caben muestran una sombra en el borde por el que hay más columnas.
- **Ningún scroll horizontal** de 320 a 1920 px: un E2E abre las cuatro vistas a 320, 768, 1280 y 1920 px y lo comprueba.

Lo que se ha hecho para que pesen poco en un móvil modesto:

- **Portadas a su tamaño.** El feed da un PNG de 170 px (32,6 KB en una muestra). Se pide un WebP al doble del tamaño en pantalla: 88 px para la lista (4,7 KB) y 144 px para la barra lateral. Las filas lejos de la pantalla ni descargan su portada (`loading="lazy"` desde la novena) ni se pintan (`content-visibility: auto`). En el móvil emulado se descargan 38 de las 100.
- **Saneado sin coste donde se puede.** La descripción del episodio llega en HTML de terceros. Donde existe la Sanitizer API (`setHTML`), se usa. Donde no, DOMPurify (11,9 KB) se descarga en un chunk aparte, solo entonces. En los dispositivos con WebView antigua ese será el caso habitual: el primer episodio que se abre la descarga una vez, y quien no abre ninguno no la paga. Ningún script, manejador de eventos, estilo ni enlace `javascript:` llega a la página.
- **Ninguna petición de más.** Abrir un episodio desde su podcast no hace ninguna petición: los datos ya están. El detalle y el catálogo comparten el top 100.
- **Teclado físico.** Al navegar, el foco pasa al título de la vista nueva y el título del documento la nombra. Al volver atrás, la lista aparece donde estaba y el foco vuelve al podcast que se abrió: no hay que recorrerla otra vez.

Límites conocidos:

- **El contenido es de terceros.** Títulos y descripciones llegan de iTunes, casi siempre en inglés, sin marca de idioma: un lector de pantalla los lee con la voz en español.
- **Sin transcripciones.** El audio no tiene texto alternativo; iTunes no lo ofrece.
- **Revalidación con episodios nuevos.** Si llegan episodios nuevos mientras se mira la tabla, se vuelve a pintar ordenada, pero el foco, si estaba en ella, se pierde. Pasa como mucho una vez al día por podcast.
- **Solo los 20 episodios más recientes.** Es lo que devuelve el lookup de iTunes, y el número que se muestra es el de episodios recibidos.

## Capa de datos

`packages/data` es el único sitio desde el que se hacen peticiones (una regla de lint prohíbe `fetch` en el resto). El shell crea un cliente y lo comparte con todos los MFEs. Un MFE pide datos con `useQuery(consulta)` de `@indicast/shell-api`; la consulta (clave, URL, antigüedad máxima y cómo normalizar la respuesta) vive en un módulo que comparten los MFEs que la usan.

- **Una sola petición.** Dos MFEs que piden lo mismo a la vez comparten la petición en curso.
- **Lo guardado, al instante.** Lo guardado en el dispositivo se muestra enseguida, también sin conexión. Si ha caducado, se refresca en segundo plano. Al recuperar la conexión o volver a la app, se refresca lo caducado que esté en pantalla.
- **Sin avalanchas.** Los fallos transitorios se reintentan con una espera exponencial y aleatoria: muchos dispositivos que recuperan la conexión a la vez no golpean el backend a la vez. Se respeta `Retry-After`.
- **Cada petición tiene dueño.** Queda registrada con el MFE que la lanzó, de dónde salió (red, caché, petición compartida…), su estado, su duración y sus intentos. Lo que sale por fuera de la capa se registra como «sin atribuir».

Para ver el registro en un móvil Android, conéctalo por USB con la depuración activada, abre `chrome://inspect` en el ordenador, inspecciona la pestaña de IndiCast y escribe en la consola:

```js
__INDICAST_DATA__.stats(); // peticiones por MFE: red, caché, compartidas, sin atribuir…
__INDICAST_DATA__.records(); // las 200 últimas, con MFE, clave, URL, estado, duración e intentos
__INDICAST_DATA__.warnings(); // la misma URL pedida con claves distintas
```

A los orígenes que el shell declara como propios (por defecto, el suyo), cada petición lleva además las cabeceras `X-IndiCast-MFE` y `X-Request-Id`, para cruzar el registro del dispositivo con los logs del servidor. A terceros como iTunes no se envían: obligarían a una petición CORS previa.

## Comandos

| Comando                             | Qué hace                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Shell y remotes en modo desarrollo.                                                                                                                                                                                                                                                                                             |
| `pnpm build`                        | Build de producción de todas las apps (Turborepo, con caché).                                                                                                                                                                                                                                                                   |
| `pnpm preview`                      | Compila y sirve los builds de producción.                                                                                                                                                                                                                                                                                       |
| `pnpm deploy:vercel`                | Compila y publica en Vercel los remotes y el shell, cada uno en su proyecto ([detalle](#publicarlo-en-vercel)).                                                                                                                                                                                                                 |
| `pnpm --filter @indicast/ui dev`    | Demo del design system sin framework, en <http://localhost:3009>.                                                                                                                                                                                                                                                               |
| `pnpm lint`                         | ESLint con reglas _type-aware_ y de arquitectura: sin `fetch` fuera de `packages/data` y sin librerías vetadas.                                                                                                                                                                                                                 |
| `pnpm format` / `pnpm format:check` | Prettier.                                                                                                                                                                                                                                                                                                                       |
| `pnpm typecheck`                    | TypeScript estricto en todos los paquetes.                                                                                                                                                                                                                                                                                      |
| `pnpm test`                         | Tests unitarios con Vitest.                                                                                                                                                                                                                                                                                                     |
| `pnpm e2e`                          | Compila y lanza los E2E de Playwright contra la previsualización de producción, en un Android emulado y con iTunes simulado. La primera vez: `pnpm exec playwright install chromium`.                                                                                                                                           |
| `pnpm size`                         | Compila y comprueba los budgets gzip: JS inicial del shell ≤ 80 KB, cada remote ≤ 10 KB, design system (diferido) ≤ 5 KB, saneador diferido ≤ 14 KB y CSS del shell ≤ 4 KB. Solo mide el build actual (manifiesto de Rsbuild) y falla si un chunk diferido no tiene budget. Muestra tamaño y margen y deja `reports/size.json`. |
| `pnpm check:shared`                 | Comprueba que ningún remote compilado empaqueta React, ReactDOM, `shell-api` ni el design system.                                                                                                                                                                                                                               |
| `pnpm knip`                         | Dependencias, exports y archivos sin usar.                                                                                                                                                                                                                                                                                      |
| `pnpm spec:validate`                | `openspec validate --all --strict`.                                                                                                                                                                                                                                                                                             |
| `pnpm spec:coverage`                | Escenarios de las specs principales sin test. Con `--change <nombre>`, los de un cambio activo.                                                                                                                                                                                                                                 |
| `BUNDLE_REPORT=1 pnpm build`        | Además del build, el informe de Rsdoctor en `apps/*/dist/rsdoctor-report.html`.                                                                                                                                                                                                                                                 |

El build falla si un paquete entra dos veces en el bundle (`packages/config/duplicate-packages.js`).

## Hooks de git

lefthook se instala con `pnpm install`:

- **pre-commit**: ESLint `--fix` y Prettier sobre los archivos del commit. Si queda un error, el commit se rechaza. Por ejemplo, un `fetch('/api')` en `apps/shell` lo para la regla de la capa de datos.
- **pre-push**: `pnpm typecheck` y `pnpm test`.

## Cómo se trabaja: OpenSpec

Nada se implementa sin un cambio aprobado (ver [`AGENTS.md`](AGENTS.md)):

1. `/openspec-propose <nombre>` crea la propuesta, las specs, el diseño y las tareas en `openspec/changes/<nombre>/`.
2. Una persona la revisa y la aprueba.
3. `/openspec-apply-change` la implementa tarea a tarea, con el test que falla escrito primero.
4. `/openspec-archive-change` incorpora las specs a `openspec/specs/`.

Cada escenario de las specs tiene un test o un paso de CI con su mismo título; `pnpm spec:coverage` lo comprueba.

**Telemetría**: los scripts del repo ya ejecutan OpenSpec con `OPENSPEC_TELEMETRY=0`. Si usas la CLI directamente, exporta esa variable. CI la desactiva sola.

## Claude Code

La configuración del agente está versionada:

- `.claude/settings.json`: un hook que pasa ESLint y Prettier por cada archivo que el agente edita, y una lista de scripts permitidos.
- `.claude/agents/`: subagentes revisores de peso del bundle (`bundle-reviewer`) y de accesibilidad (`a11y-reviewer`).
- `.claude/skills/`: los skills de OpenSpec.

## Estructura

Qué hace cada archivo, carpeta a carpeta, está en [`docs/archivos.md`](docs/archivos.md). A grandes rasgos:

```
apps/shell          host: layout, cargador de remotes y avisos de fallo
apps/mf-catalog     remote del catálogo: top 100 y filtro
apps/mf-podcast     remote del detalle: podcast, episodio y descripción saneada
apps/mf-insights    remote de la página de rendimiento: peticiones, JavaScript y Web Vitals
packages/config     tsconfig, ESLint, compartidos de MF y plugins de build
packages/shell-api  contrato entre el shell y los MFEs: contexto, useQuery y router
packages/data       capa de datos: deduplicación, caché, reintentos y atribución
packages/podcasts   consultas de iTunes, formatos y datos de prueba que comparten los remotes
packages/ui         design system: Web Components sin librería, estilos y demo sin framework
scripts/            trazabilidad, budgets y remotes sin compartidos
e2e/                E2E de Playwright, con iTunes simulado
openspec/           specs y cambios
docs/               enunciado, qué hace cada archivo, uso de la IA y capturas
```
