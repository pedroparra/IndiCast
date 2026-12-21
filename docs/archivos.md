# Qué hace cada archivo

Guía de los archivos del repositorio, agrupados por carpeta. Dentro de cada app o paquete, las rutas son relativas a su carpeta. Los tests están junto al código que prueban y se describen en una línea. De `pnpm-lock.yaml`, `docs/capturas/`, `openspec/changes/archive/`, `.agents/skills/` y `.claude/skills/` basta una línea por carpeta.

## Recorrido de una petición

Al pulsar un podcast del catálogo (`apps/mf-catalog/src/App.tsx`), el `Link` de `packages/shell-api/src/router.ts` avisa primero de la intención a la predicción del shell (`apps/shell/src/predict/prediction.ts`, que la pasa a `preparer.ts`): esta puede descargar ya el remote de destino y hacer prefetch de los datos que declara su `queries`. Con el clic, `navigate` hace `history.pushState` y avisa a quien usa `useRoute`. `RoutedArea` (`apps/shell/src/routes.tsx`) casa `/podcast/:podcastId` y monta `RemoteArea` (`apps/shell/src/remotes/RemoteArea.tsx`), que, si aún no lo tiene, carga `mf_podcast` con `apps/shell/src/remotes/loader.ts` (inyecta su `remoteEntry.js` y le da el React y el `shell-api` del shell) y lo envuelve en `MfeScope` con el nombre `mf-podcast`. El detalle (`apps/mf-podcast/src/App.tsx`) llama a `useQuery(podcastDetail(id))`, una consulta de `packages/podcasts/src/queries.ts`. `useQuery` (`packages/shell-api/src/data.ts`) toma de `DataContext` el único cliente de datos, creado en `apps/shell/src/bootstrap.tsx` con `apps/shell/src/data.ts`, se suscribe a la clave con `useSyncExternalStore` y llama a `ensure(query, 'mf-podcast')`. En `packages/data/src/client.ts`, `ensure` se une a la petición en curso con esa clave si la hay (por ejemplo, el prefetch), sirve los datos frescos de memoria o de `localStorage` (así llega el top 100, que ya pidió el catálogo) o hace el `fetch` a iTunes con timeout y reintentos, y enciende la barra de carga de la cabecera (`apps/shell/src/loading.ts`). A la vuelta, el `select` de la consulta normaliza el JSON, el cliente lo guarda en `localStorage`, registra la petición con su MFE, su origen, su estado y su duración, y avisa a los suscriptores: `useSyncExternalStore` vuelve a pintar el detalle y `ViewTitle` lleva el foco a su título.

## apps/shell

El host: la única página HTML. Monta la cabecera, la navegación y el área de cada ruta, carga los remotes en tiempo de ejecución y crea, una sola vez para todos, el cliente de datos (`@indicast/data`), la predicción de búsquedas y la monitorización de errores. Por Module Federation ofrece como singleton React, React DOM y `@indicast/shell-api` (`packages/config/mf-shared.js`); el design system (`@indicast/ui`) no se comparte por Module Federation: el shell carga sus estilos y registra sus componentes para todos.

- `package.json` — dependencias del shell (React 19, `@sentry/browser` y los paquetes del monorepo) y scripts `dev`, `build`, `preview` y `typecheck`.
- `rsbuild.config.ts` — build con Rsbuild en el puerto 3000: provee a los remotes las dependencias compartidas con `ProvideSharedPlugin` (`hostProvides`), sin el código para consumirlas, pone `shell-api` en su propio chunk (`lib-shell-api`) y el SDK de Sentry en `lazy-monitoring`, desactiva con `define` la depuración y las trazas de Sentry y genera `manifest.json` para los budgets.
- `tsconfig.json` — extiende la base del monorepo y añade los tipos de Rsbuild y los tipos JSX de `@indicast/ui/react`.
- `index.html` — plantilla: el `#root` y, antes del bundle, los scripts `remotes.config.js` y `monitoring.config.js`.
- `public/remotes.config.js` — define `window.__INDICAST_REMOTES__`: nombre de cada remote → URL de su `remoteEntry.js` (en local, puertos 3001, 3002 y 3004 del mismo equipo que sirve el shell, así que también se abre desde otro dispositivo de la red). En un despliegue se genera por entorno, sin recompilar el shell.
- `public/monitoring.config.js` — define `window.__INDICAST_MONITORING__` (DSN, entorno, versión y muestreo). Con el DSN vacío, como en local, no se descarga ni se envía nada.
- `src/index.ts` — punto de entrada: importa `./bootstrap` directamente. Como el shell provee lo compartido sin consumirlo, no hay nada que negociar antes de evaluar React, y el HTML pide React, `shell-api` y la entrada a la vez.
- `src/bootstrap.tsx` — arranque: importa los estilos, crea la monitorización y le conecta los errores de los remotes, crea el cliente de datos, la predicción y el reproductor (con su barra en `lazy-player`) y pinta `<App>`. Después del primer render descarga `lazy-predict` (el preparador) y `lazy-ui` (registra los componentes); si uno no llega, lo avisa y la app sigue sin él.
- `src/App.tsx` — componente raíz: da a toda la app `ShellContext`, `DataContext`, `PredictionContext` y `PlayerContext` y pinta `Header` y `RoutedArea` dentro de `<main>`; después de `<main>`, la barra del reproductor desde que suena un episodio. En `ShellContext` va también `network`, que descarga la red simulada para el control de `/rendimiento`. Exporta `loadApp`, que pide el módulo `./App` de un remote pasando por la red simulada, salvo el de `/rendimiento`: con la pestaña «sin conexión» tiene que poder abrirse para volver a «Normal».
- `src/Header.tsx` — cabecera fija con la marca (enlace al inicio), `<ic-network-status>` (con el modo de la red simulada, si lo hay) y la barra de carga mientras haya trabajo pendiente; debajo, la navegación «Catálogo» / «Rendimiento», con `aria-current` en la sección actual.
- `src/routes.tsx` — tabla de rutas (`/`, `/podcast/:podcastId`, `/podcast/:podcastId/episode/:episodeId` y `/rendimiento`), cada una con su remote, el nombre del MFE para el registro de peticiones, el rótulo de su área y, en `/`, el armazón que se ve mientras llega el catálogo (su título, el hueco del buscador, «Cargando podcasts…» y doce filas de esqueleto, con las mismas clases que el catálogo para que nada cambie de sitio). `matchRoute` casa la URL, `preparedRoute` dice qué rutas puede preparar la predicción (solo el detalle del podcast) y `RoutedArea` monta el área o la página «Página no encontrada».
- `src/data.ts` — `createShellData`: crea el cliente de datos conectado a la barra de carga (`onNetworkStart`) y a la red simulada (`through` e `isOnline`).
- `src/network.ts` — la red simulada en el arranque: lee el modo guardado en `sessionStorage` (`indicast:red`), avisa a la cabecera de cada cambio y solo descarga `simulation.ts` si hay un modo guardado o se abre el control. Da al cliente de datos `through` (sin simulación, la petición sale al momento) e `isOnline` (falso en «Sin conexión»).
- `src/simulation.ts` — la red simulada en sí, en el chunk `lazy-network`: en «Lenta», lo que sale a la red espera 3 s y respeta la cancelación; en «Sin conexión», falla como sin red. Guarda el modo en la pestaña y, al salir de «Sin conexión», emite `online` para que la capa de datos refresque lo que hay en pantalla.
- `src/player/player.ts` — `createPlayer`: el reproductor sobre un único `<audio>` sin controles. `play` carga el episodio (solo entonces se descarga audio) o reanuda el que suena, de modo que suena uno cada vez; guarda qué URL no ha cargado, para el aviso, y `close` lo para y deja de descargarlo. Al salir de la página del episodio (`visit`), lo para si la barra no ha llegado: nunca suena sin controles.
- `src/player/index.ts` — `createShellPlayer`: crea el `<audio>` fuera de React, para que siga sonando al cambiar de vista, y descarga la barra (`lazy-player`) la primera vez que suena un episodio. Si no llega, lo avisa a la monitorización.
- `src/player/bar.tsx` — en `lazy-player`: la barra de una fila (título enlazado a su página, podcast, retroceder 15 s, reproducir o pausar, avanzar 30 s y cerrar; donde cabe, la portada y un control de posición nativo con el punto dicho en palabras) y `connect`, que da a Media Session el episodio y su portada y atiende los controles del sistema. Aplica sus estilos con una hoja construible.
- `src/player/bar.css` — los estilos de la barra, dentro de su chunk: fija abajo, 64 px, la portada desde 480 px y el control de posición desde 768 px de ancho (container queries), y el hueco que reserva abajo en `<main>`.
- `src/loading.ts` — contador de esperas en curso (`beginLoading`, `useIsLoading`, `useLoadingWhileMounted`) que enciende la barra de carga; lo alimentan las peticiones del cliente de datos y los remotes que se están descargando.
- `src/global.d.ts` — tipos de `window.__INDICAST_REMOTES__` y `window.__INDICAST_MONITORING__`.
- `src/styles.css` — estilos propios del shell: `<main>` como columna centrada y el área de cada remote como contenedor para las container queries de las vistas.
- `src/remotes/loader.ts` — `loadRemote`: inyecta el `<script>` del `remoteEntry.js`, inicializa el share scope y pide el módulo expuesto. Reutiliza el contenedor ya iniciado y, si la descarga falla, el siguiente intento añade `?retry=n` para no recibir lo que haya en caché. Define `RemoteModule`, con el `queries` opcional que usa la predicción.
- `src/remotes/sharing.ts` — `initSharing`: envuelve `__webpack_init_sharing__` y `__webpack_share_scopes__`, las variables que Rspack sustituye al compilar, para poder simularlas en los tests.
- `src/remotes/RemoteArea.tsx` — el área de un remote: `Suspense` con el armazón de la ruta o, si no tiene, «Cargando…», un error boundary que muestra «No se ha podido cargar…» con «Reintentar» sin afectar al resto del shell y `MfeScope` con el nombre del MFE. Guarda un `lazy` por remote para toda la sesión, `prepareRemote` deja un remote listo para pintarse sin aviso de carga y `reportRemoteErrors` pasa los fallos a la monitorización.
- `src/monitoring/monitor.ts` — `createMonitor`: la cola de errores del chunk inicial. Solo con DSN escucha `error` y `unhandledrejection` y guarda las 10 últimas navegaciones; descarta el mismo error repetido, acepta como mucho 10 eventos por carga de página, espera a tener conexión y, con el primer evento, descarga `sender.ts`. También convierte los avisos de la capa de datos en avisos de monitorización.
- `src/monitoring/sender.ts` — `start`: llega en el chunk `lazy-monitoring` y envía a Sentry con su cliente mínimo (`BrowserClient`), sin datos personales, sin parámetros de búsqueda y sin informes de eventos descartados. Atribuye cada evento a su MFE (el que conoce el origen del error o, si no, el remote que sirve el código de la pila), añade la ruta y migas con las navegaciones y las peticiones de la capa de datos, y excluye sus propios envíos de la vigilancia de peticiones.
- `src/predict/model.ts` — modelo del predictor por frecencia: cada visita suma 1 y el peso se reduce a la mitad cada semana. Lee el historial guardado y calcula los destinos frecuentes (al menos dos visitas recientes). Va en el chunk inicial porque las sugerencias salen en el primer render.
- `src/predict/learn.ts` — aprender y podar (en `lazy-predict`): suma una visita al destino y a la asociación búsqueda → destino, limita el historial a 50 destinos y 100 asociaciones, olvida lo que lleva unos 30 días sin visitas y lo serializa.
- `src/predict/rank.ts` — `shares`: probabilidad estimada de cada candidato con la búsqueda actual, que combina la frecuencia, las asociaciones con búsquedas parecidas (por prefijo) y un suavizado aditivo.
- `src/predict/schedule.ts` — `background`: ejecuta una tarea con `scheduler.postTask` y prioridad `background` o, si no existe, con `setTimeout(…, 0)`, respetando la cancelación.
- `src/predict/prediction.ts` — `createPrediction`: el objeto de `PredictionContext`. Lee el historial de `localStorage` al arrancar, da los destinos frecuentes, borra el historial y reenvía la intención y las búsquedas al preparador cuando llega (`attach`).
- `src/predict/preparer.ts` — `createPreparer` (en `lazy-predict`): decide qué preparar y cuándo (al pulsar un enlace; tras 300 ms con el foco en él; tras 400 ms de pausa en una búsqueda con un destino claramente probable; con el buscador vacío, los destinos del historial tras 1–5 s aleatorios, para que muchos usuarios que abren la app a la vez no pidan a la vez) y lo prepara: descarga el remote y hace prefetch de los datos que declara. Sin conexión, con la app oculta, con ahorro de datos o 2G, o sin budget de prefetch (8 seguidos, que se recuperan a uno por minuto), solo prepara lo que se pulsa. Aprende de cada navegación y cancela lo pendiente.
- `src/App.test.tsx` — la predicción llega a toda la app: los enlaces del propio shell también avisan de la intención; la red simulada pasa por el cliente de datos, por los remotes nuevos y por lo que se da a los MFEs.
- `src/network.test.ts` — sin un modo guardado, las peticiones salen al momento y la simulación no se descarga; con «Sin conexión» guardado, se descarga al arrancar y el modo se ve antes de que llegue.
- `src/simulation.test.ts` — la espera de 3 s con temporizadores falsos y su cancelación, el rechazo sin conexión, `isOnline`, la persistencia en la pestaña y el evento `online` al volver.
- `src/player/player.test.ts` — no descarga audio hasta reproducir, reanudar el mismo episodio sin cargarlo de nuevo, cambiar de episodio, el audio que no carga y su reintento, salir de la página con y sin barra, y cerrar.
- `src/player/index.test.ts` — el `<audio>` sin controles ni descarga hasta reproducir, la barra que se descarga una vez y conecta los controles del sistema, y el audio que se para al salir si la barra no llega.
- `src/player/bar.test.tsx` — la barra con su portada, su enlace y sus botones, reproducir y pausar, retroceder y avanzar sin salirse, el control de posición y su texto, cerrar con el foco en el título, el error y Media Session.
- `src/Header.test.tsx` — la barra de carga aparece mientras hay datos cargando, el indicador de conexión dice el modo de la red simulada y la navegación marca la página actual.
- `src/routes.test.tsx` — cada ruta casa con su remote y sus parámetros, solo se prepara el detalle del podcast, una ruta desconocida no carga ningún remote y las peticiones de cada remote llevan su nombre.
- `src/remotes/RemoteArea.test.tsx` — un remote que falla al descargarse o al pintarse queda en su área, se informa con su nombre y se puede reintentar; uno ya preparado o ya cargado se pinta sin aviso de carga; título y foco mientras carga.
- `src/remotes/loader.test.ts` — carga del módulo expuesto, reutilización del contenedor, reintento tras un fallo y errores claros si el remote no está configurado o no registra su contenedor.
- `src/monitoring/monitor.test.ts` — la cola: errores anteriores a la llegada del código de envío, nada sin DSN, máximo de 10 eventos, deduplicación, espera sin conexión, avisos de peticiones duplicadas y migas de navegación.
- `src/monitoring/sender.test.ts` — atribución de cada evento a su remote, exclusión de los envíos propios de la vigilancia de peticiones, migas sin búsquedas y sin informes de eventos descartados.
- `src/predict/model.test.ts` — decaimiento, caducidad, límite del historial, destinos frecuentes y lectura y escritura del historial.
- `src/predict/rank.test.ts` — cuotas: un único candidato al 100 %, el suavizado y las asociaciones por prefijo.
- `src/predict/schedule.test.ts` — `scheduler.postTask` con prioridad `background` y el respaldo con `setTimeout`, ambos cancelables.
- `src/predict/prediction.test.ts` — aprender tras una navegación, sugerencias, borrar el historial, un almacenamiento que falla y el reenvío al preparador.
- `src/predict/preparer.test.ts` — cada señal (pulsar, foco, búsqueda e historial), los límites (sin conexión, ahorro de datos, budget, espera aleatoria y cancelación) y la preparación del remote y de sus datos.

## apps/mf-catalog

El remote de la vista principal (`/`): el top 100 de podcasts de música con un filtro inmediato. Expone `./App` con Module Federation 1.0 desde el puerto 3001 y no empaqueta React ni `shell-api`: los recibe del shell (`remoteShared`, con `import: false`). Pide los datos con `useQuery` de `@indicast/shell-api`, empaqueta su propia copia de `@indicast/podcasts` y de `@indicast/ui` solo usa las etiquetas (`<ic-search>`, `<ic-cover>`, `<ic-relative-time>`), que registra el shell.

- `package.json` — dependencias de runtime: React, `@indicast/podcasts` y `@indicast/shell-api`; `@indicast/data` y `@indicast/ui` solo para tipos y tests.
- `rsbuild.config.ts` — contenedor `mf_catalog` con `remoteEntry.js` y `./App` expuesto. Sin HTML propio y sin HMR (su cliente aplazaría el arranque del contenedor), con `assetPrefix: 'auto'` para que sus chunks se pidan a su propio servidor y con la cabecera `Timing-Allow-Origin` para que `/rendimiento` pueda medir lo descargado.
- `tsconfig.json` — base del monorepo más los tipos JSX de `@indicast/ui/react`.
- `src/index.ts` — entrada vacía: el remote no tiene página propia.
- `src/App.tsx` — la vista: cada podcast con su posición, portada en WebP a 88 px (diferida a partir de la novena fila), título y autor, y un buscador que filtra al instante sin distinguir mayúsculas ni tildes. El filtro pasa a la URL (`?q=`) 400 ms después de la última tecla y con `replace`, para no agotar el límite de la History API con una ráfaga de teclas. Mientras llegan los datos, doce filas de esqueleto con las clases de las reales, ocultas al lector y sin foco. Anuncia el número de resultados, muestra la antigüedad de los datos y los avisos de datos guardados o de error con «Reintentar», y, con el buscador vacío, la sección «Consultados a menudo» (el historial se borra en `/rendimiento`). Informa al predictor de la búsqueda y de los destinos visibles.
- `src/App.test.tsx` — lista, filtro, URL, anuncio de resultados, estados de carga y de error, título de la vista e integración con la predicción.

## apps/mf-podcast

El remote del detalle de podcast y de episodio (`/podcast/:podcastId` y `/podcast/:podcastId/episode/:episodeId`), en el puerto 3002. Un solo módulo atiende las dos rutas, así que al pasar del podcast al episodio sigue montado. Como el catálogo, recibe React y `shell-api` del shell y empaqueta su copia de `@indicast/podcasts`; además exporta `queries`, para que el shell prepare la ruta antes de abrirla. Su única dependencia de terceros, DOMPurify, va en un chunk diferido que solo descargan los navegadores sin Sanitizer API.

- `package.json` — React, `@indicast/podcasts`, `@indicast/shell-api` y `dompurify`; `@indicast/data` y `@indicast/ui` solo para tipos y tests.
- `rsbuild.config.ts` — contenedor `mf_podcast`, con la misma configuración que el catálogo.
- `tsconfig.json` — igual que en el catálogo.
- `src/index.ts` — entrada vacía.
- `src/App.tsx` — `PodcastApp`: pide el detalle (`podcastDetail`) y el top 100, de donde sale la descripción del podcast. Pinta arriba el enlace para volver («Volver al catálogo» o «Volver al podcast»), la barra lateral (portada a 144 px, título, autor y descripción; en el episodio, todo ello enlaza al podcast) y, según la ruta, la tabla de episodios ordenable por fecha y duración, con el orden guardado en `?sort=`, o el episodio: fecha, duración, el botón «Reproducir» (el reproductor es la barra del shell; sin ella, un `<audio>` nativo sin preload) con aviso y enlace si el audio no carga, y la descripción. Mientras carga, el esqueleto de la barra lateral y de la tabla, o del episodio, con el título de la vista fuera de lo oculto. También los estados de error, datos guardados y «no encontrado».
- `src/sanitize.ts` — `hasMarkup` y `sanitizeInto`: sanea la descripción HTML con `setHTML` (Sanitizer API) o, si no existe, con DOMPurify en el chunk `lazy-purify`, con la misma lista de etiquetas permitidas y solo el atributo `href`. Quita el destino de los enlaces que no son `http(s)` ni `mailto`, abre los demás en otra pestaña y lo dice al lector de pantalla. Si DOMPurify no se puede descargar, pinta solo el texto.
- `src/App.test.tsx` — barra lateral, tabla, episodio, el botón de reproducir (y el `<audio>` nativo sin el shell) y su aviso, descripciones, «no encontrado», carga y error, orden en la URL, duración desconocida, antigüedad de los datos y `queries`.
- `src/sanitize.test.ts` — el HTML de formato se conserva y no pasan scripts, manejadores de eventos ni enlaces `javascript:`; distingue texto plano de HTML y no pinta una descripción que ya ha cambiado.
- `src/sanitize-offline.test.ts` — si DOMPurify no se puede descargar, se muestra el texto sin formato.

## apps/mf-insights

El remote de la página `/rendimiento`, en el puerto 3004. Enseña datos de esta sesión en este dispositivo sin hacer peticiones propias: los lee del cliente de datos del shell (por `DataContext`), de Resource Timing y de `web-vitals`, que va en el chunk diferido `lazy-vitals`. Recibe React y `shell-api` del shell, como los demás remotes.

- `package.json` — React, `@indicast/shell-api` y `web-vitals`.
- `rsbuild.config.ts` — contenedor `mf_insights`, como los demás; además inyecta los budgets con `budgetsDefine`.
- `budgets.define.ts` — lee `.size-limit.json` y lo convierte en la constante `__BUDGETS__` (pares nombre–límite) para el build y para Vitest.
- `turbo.json` — añade `.size-limit.json` a las entradas del build, para que Turborepo recompile el remote si cambian los budgets.
- `tsconfig.json` — base más los tipos JSX de `@indicast/ui/react`; incluye `budgets.define.ts`.
- `src/index.ts` — entrada vacía.
- `src/App.tsx` — el módulo expuesto: pinta `Performance`.
- `src/global.d.ts` — tipo de `window.__INDICAST_REMOTES__`, que la página usa para saber de qué remote es cada script.
- `src/performance/Performance.tsx` — la página, para quien no es técnico. Empieza con cuatro preguntas respondidas con una cifra grande y una frase: «¿Va rápida?», «¿Cuánto pesa?», «¿Cuánto usa internet?» y «¿Acierta la predicción?». Después, «Probar la app»: tres radios nativos (Normal, Lenta y Sin conexión) que cambian la red simulada de la pestaña al momento, y los botones «Borrar datos guardados» y «Borrar historial», que dicen lo que han hecho sin mover el foco. Sigue con «Qué hace la app para ir rápida», en lenguaje llano. Al final, «Las cifras exactas»: un desplegable nativo con las tablas de peticiones por MFE y por origen, la predicción, el JavaScript por pieza, los presupuestos de CI, las Web Vitals y, solo si los hay, los avisos de peticiones duplicadas. Se vuelve a pintar cada 2 s mientras está a la vista, sin cerrar el desplegable.
- `src/performance/scripts.ts` — `scriptPieces`: agrupa las entradas de Resource Timing de los `.js` por pieza (el shell, cada remote y cada chunk `lazy-*`) con número de archivos, bytes comprimidos, bytes por la red y archivos cuyo tamaño no da el navegador por falta de `Timing-Allow-Origin`.
- `src/performance/vitals.ts` — `watchVitals`: empieza una sola vez a observar LCP, CLS e INP con `web-vitals` y reparte cada medida a quien escuche.
- `src/performance/budgets.ts` — expone `__BUDGETS__` como `budgets`.
- `src/performance/Performance.test.tsx` — el resumen sin jerga (falla si aparecen términos como MFE, caché o LCP), peticiones por MFE, prefetch, duplicadas solo si las hay, JavaScript por pieza, Web Vitals (también sin soporte del navegador) y la actualización periódica.

## packages/shell-api

El contrato entre el shell y los remotes. Se comparte como singleton de Module Federation: shell y remotes ven la misma instancia y, por tanto, los mismos contextos de React y la misma ruta, y los remotes no lo empaquetan. De `@indicast/data` solo importa tipos. Sus cambios deben ser aditivos, para que cada remote se despliegue por su lado.

- `package.json` — React como peer dependency; sin dependencias de runtime propias.
- `tsconfig.json` — base del monorepo.
- `src/index.ts` — reexporta la API pública.
- `src/shell.ts` — `ShellContext` y `useShell`: información del shell (el nombre de la app y, si la ofrece, la red simulada: `network`, `NetworkMode` y `NetworkSimulation`).
- `src/data.ts` — `DataContext` (el cliente que crea el shell), `MfeScope` (el nombre del MFE al que se atribuyen las peticiones) y `useQuery`: el estado de una consulta con `useSyncExternalStore`, `ensure` al montar o al cambiar la clave y `refresh` para reintentar.
- `src/router.ts` — router propio sobre la History API: `navigate` (con `replace` opcional), `useRoute` (ruta, query string y parámetros), `RouteContext`, `onNavigate` (avisa de cada navegación con `push`), `Link` (un `<a href>` que intercepta el clic principal y avisa de la intención al pulsarlo o enfocarlo; con `back`, vuelve por el historial si la entrada anterior es su destino y, si no, navega a él) y `ViewTitle` (el `<h1>` de la vista: pone el título del documento, recibe el foco tras navegar y, al volver atrás, restaura el scroll y lleva el foco al enlace por el que se salió). `focusViewTitle` lleva el foco al título.
- `src/player.ts` — el contrato del reproductor: `Track` (el episodio, su podcast, sus portadas y su ruta), la interfaz `Player`, `PlayerContext` y `useEpisodePlayer`, que da a la página del episodio su estado, si ha fallado y `toggle()`. Sin reproductor del shell devuelve `null` y la vista pinta su propio `<audio>`.
- `src/prediction.ts` — la interfaz `Prediction`, `PredictionContext` y los hooks `useFrequent` (destinos frecuentes y borrar el historial) y `useAnticipate` (informar de la búsqueda y de los candidatos). Sin contexto, los hooks no hacen nada.
- `src/data.test.tsx` — `useQuery` no duplica la petición al montar dos veces, atribuye al shell fuera de un remote y explica el error si falta el cliente.
- `src/router.test.tsx` — enlaces internos y a otro origen, teclas modificadoras, `replace`, atrás y adelante, parámetros, enlaces para volver (con y sin historial previo), y foco y título al navegar y al volver.
- `src/player.test.tsx` — `useEpisodePlayer` reproduce y pausa su episodio, avisa de la visita, dice si ha fallado y, sin reproductor, devuelve `null`.
- `src/prediction.test.tsx` — `onNavigate`, la intención en `Link`, `useFrequent` y `useAnticipate`, con y sin predicción.

## packages/data

La capa de datos: el único sitio con `fetch` (ESLint lo prohíbe en el resto). El shell crea un cliente para todos los MFEs y lo pasa por `DataContext`; los remotes y los paquetes compartidos solo pueden importar sus tipos, y `check:shared` comprueba que ningún remote empaqueta una copia. No tiene dependencias de runtime.

- `package.json` — exporta `src/index.ts`.
- `tsconfig.json` — base del monorepo.
- `src/index.ts` — exporta `createDataClient` y los tipos públicos.
- `src/types.ts` — tipos públicos: `Query` (clave, URL, antigüedad máxima y `select`), `QueryState`, `DataError`, `RequestRecord`, `RequestSource`, `PrefetchStats`, `DataWarning`, las opciones del cliente y la interfaz `DataClient`.
- `src/client.ts` — `createDataClient`. Une las peticiones en curso con la misma clave; guarda en memoria y en `localStorage` y, si se llena, borra lo más antiguo; sirve lo fresco sin red y lo caducado mientras lo refresca; revalida con `If-None-Match` en orígenes propios; reintenta los fallos transitorios con backoff exponencial y jitter (muchos dispositivos que recuperan la conexión a la vez no reintentan a la vez), respeta `Retry-After` y corta cada intento a los 10 s. Cada petición pasa por la opción `through` justo antes de salir, con su señal de cancelación: así el shell simula una red lenta o caída sin tocar el `fetch`. Hace prefetch con prioridad baja y sin reintentos, y cuenta sus aciertos. Registra las 200 últimas peticiones con su MFE, avisa si una URL se pide con dos claves y, con un `PerformanceObserver`, detecta lo que se pide fuera de la capa. Al recuperar la conexión o volver a la app refresca lo caducado que está en pantalla, saca de memoria lo que no se usa por encima de 20 claves y publica el diagnóstico en `globalThis.__INDICAST_DATA__`.
- `src/fakes.ts` — dobles para los tests: almacenamiento con cuota, `fetch` controlable, reloj manual, promesa que se resuelve desde fuera y fuente manual de Resource Timing.
- `src/client.test.ts` — deduplicación, caché persistente y su límite, borrar los datos guardados, frescura, sin conexión, reintentos y timeout, revalidación, atribución, peticiones fuera de la capa, memoria y prefetch.

## packages/podcasts

Lo que las vistas saben de iTunes: las consultas del top 100 y del detalle, la normalización de sus respuestas y los formatos. No se comparte por Module Federation: cada remote que lo usa empaqueta su copia, y dos copias comparten petición y caché porque usan la misma clave. De `@indicast/data` solo importa tipos.

- `package.json` — exporta `.` y `./testing`; ESLint impide importar `./testing` desde código de runtime.
- `tsconfig.json` — base del monorepo.
- `src/index.ts` — reexporta consultas, tipos y formatos.
- `src/queries.ts` — `topPodcasts` y `podcastDetail(id)`: URL de iTunes, clave versionada (`itunes:top:v1`, `itunes:podcast:v1:<id>`), 24 h de antigüedad máxima y un `select` que lee el JSON de forma defensiva, descarta las entradas incompletas y separa el podcast de sus episodios.
- `src/format.ts` — fecha corta en español, duración `h:mm:ss`, normalización para buscar sin mayúsculas ni tildes (`normalize`, `searchable`, `matchesSearch`), `coverUrl` (la portada del CDN de iTunes en WebP al tamaño pedido) y las rutas `podcastPath` y `episodePath`.
- `src/samples.ts` — muestras reales de las dos respuestas de iTunes, recortadas para los tests.
- `src/testing.ts` — generadores de respuestas con la forma de las de iTunes (`feedResponse`, `lookupResponse`, `manyPodcasts`, `manyEpisodes`) para los tests unitarios y los E2E.
- `src/podcasts.test.ts` — normalización del top 100 y del detalle, entradas mal formadas, errores de formato, formatos de fecha, duración y búsqueda, portadas y rutas.

## packages/ui

El design system: una hoja de estilos con tokens y custom elements sin librería, en light DOM, que mejoran HTML que ya funciona antes de registrarse. Solo lo carga el shell: importa `styles.css` en el chunk inicial y registra los componentes con `defineElements()` en el chunk diferido `lazy-ui`. Los remotes usan las etiquetas y, como mucho, sus tipos (`@indicast/ui/react`); ESLint y `check:shared` impiden que empaqueten una copia.

- `package.json` — exporta el código, `styles.css` y los tipos para React; scripts para la demo.
- `rsbuild.config.ts` — sirve la demo en el puerto 3009.
- `tsconfig.json` — base más los tipos de Rsbuild; incluye la demo.
- `demo/index.html` — demo en HTML puro: cabecera, buscador, lista con portadas que no cargan, un esqueleto de carga, antigüedad, tabla ordenable, aviso y un botón para la barra de carga.
- `demo/main.ts` — registra los componentes, rellena las fechas relativas, lista cada `ic-scan` recibido y enciende o apaga la barra de carga. Sin frameworks.
- `src/index.ts` — exporta `defineElements`, `TAGS` y las clases de los componentes con sus tipos.
- `src/define.ts` — `defineElements`: registra los cinco componentes sin fallar si ya lo están y deja la marca `__INDICAST_UI__` en `globalThis`.
- `src/brand.ts` — la marca `__INDICAST_UI__`, que lleva cada clase para que `check:shared` detecte una copia en un remote.
- `src/elements/search.ts` — `<ic-search>`: el atajo «/» (configurable con `shortcut`) lleva el foco al campo desde fuera de un campo editable. Distingue una ráfaga de teclas terminada en Intro de la escritura manual y emite `ic-scan` con el texto de la ráfaga, que deja tal cual en el campo.
- `src/elements/sortable-table.ts` — `<ic-sortable-table>`: ordena una `<table>` nativa desde los botones de sus cabeceras, como número, fecha o texto, moviendo las filas que ya existen (con `moveBefore` donde existe). Pone `aria-sort`, anuncia el orden en un `role="status"` y emite `ic-sort`.
- `src/elements/cover.ts` — `<ic-cover>`: si su `<img>` no carga, marca `data-state="failed"` y los estilos muestran las iniciales del título sobre un tono derivado de él.
- `src/elements/relative-time.ts` — `<ic-relative-time>`: antigüedad en texto relativo con `Intl.RelativeTimeFormat` y la fecha completa en `title`; todas las instancias comparten un temporizador de 30 s.
- `src/elements/network-status.ts` — `<ic-network-status>`: «En línea» o «Sin conexión» como `role="status"`, con el atributo `offline` para los estilos. Con `simulated="slow"` u `"offline"` dice «Red lenta (simulada)» o «Sin conexión (simulada)»; si la red de verdad se cae, gana «Sin conexión».
- `src/react.d.ts` — tipos JSX para usar las etiquetas `ic-*` desde React 19, con sus atributos y eventos.
- `src/styles.css` — la hoja de estilos de la dirección visual «Utilitario», en capas (`tokens`, `base` y `components`): colores, espaciado, objetivos táctiles de 44 px, foco siempre visible, cabecera, barra de carga, navegación, paneles, botones, buscador, listas (con `content-visibility` y en grid en contenedores anchos), detalle de podcast, portadas, tablas, página de rendimiento, iconos SVG embebidos como máscara (volver, buscar, reintentar y sin conexión), esqueletos de carga con brillo y un fundido breve al aparecer las vistas, sin ellos con movimiento reducido. Se adapta con container queries.
- `src/contrast.ts` — cálculo del contraste de color según WCAG 2.2.
- `src/contrast-pairs.json` — pares de tokens (texto y fondo) que deben cumplir AA, con su uso.
- `src/contrast.test.ts` — lee los tokens reales de `styles.css` y comprueba cada par de `contrast-pairs.json`.
- `src/define.test.ts` — registrar dos veces no falla y cada componente lleva la marca.
- `src/progressive.test.ts` — el contenido funciona antes de registrar los componentes.
- `src/react.test.tsx` — React 19 pasa los atributos y conecta los eventos propios con `on<evento>`.
- `src/elements/search.test.ts` — el atajo «/», las teclas modificadoras, las ráfagas de teclas, desactivar el atajo y dejar de escuchar al salir de la página.
- `src/elements/sortable-table.test.ts` — ordenar, anunciarlo, conservar las filas y llevar los valores desconocidos al final.
- `src/elements/offline.test.ts` — `ic-cover` (iniciales y su contraste), `ic-relative-time` (texto, unidades y temporizador compartido) e `ic-network-status` (cambio de estado, red simulada y rótulos propios).

## packages/config

Configuración compartida por todo el monorepo: TypeScript, ESLint con las reglas de arquitectura, lo que se comparte por Module Federation y los plugins de build. La usan los `rsbuild.config.ts` de las apps, `eslint.config.js`, `scripts/check-remote-shared.ts` y los `tsconfig.json` de cada paquete.

- `package.json` — exporta `tsconfig.base.json`, `./eslint`, `./mf-shared` y `./build-plugins`, con las dependencias de ESLint y de Rsdoctor.
- `tsconfig.base.json` — TypeScript estricto común (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `jsx: react-jsx`), sin emitir archivos.
- `tsconfig.json` — comprueba con `checkJs` los archivos JavaScript del propio paquete.
- `mf-shared.js` — `hostShared`, `hostProvides` (lo mismo, como lo recibe el `ProvideSharedPlugin` del shell) y `remoteShared`: React, React DOM, `react/jsx-runtime` (y `react/jsx-dev-runtime` en desarrollo) y `@indicast/shell-api` como singletons; los remotes los declaran con `import: false`, así que fallan en vez de descargar una segunda copia. También las marcas de texto (`providedByShell`, `cssProvidedByShell`) que delatan una copia de lo que solo debe venir del shell.
- `build-plugins.js` — `qualityPlugins`: siempre, el plugin de paquetes duplicados; con `BUNDLE_REPORT=1`, el informe de Rsdoctor.
- `duplicate-packages.js` — `DuplicatePackagesPlugin`: hace fallar el build si un paquete de `node_modules` entra desde más de una ubicación.
- `eslint/index.js` — `indicast()`: la configuración de ESLint del monorepo (recomendada, typescript-eslint estricto con tipos, reglas de los hooks de React y globals de Node donde corresponde) más las reglas de arquitectura.
- `eslint/architecture.js` — prohíbe `fetch` y `XMLHttpRequest` fuera de `packages/data`, las librerías vetadas, que un remote importe el código o los estilos de `@indicast/ui` o el cliente de `@indicast/data`, que un paquete compartido importe el cliente, los datos de prueba de iTunes fuera de los tests y Sentry fuera del shell.
- `eslint/banned-imports.js` — librerías vetadas por peso (`moment`, `lodash`, `axios`, `date-fns`, `zod`), cada una con su alternativa.
- `duplicate-packages.test.ts` — el plugin rechaza un paquete duplicado, también con scope, y acepta un build sin duplicados.
- `eslint/architecture.test.ts` — cada regla de arquitectura, con casos permitidos y rechazados.

## e2e

Tests de Playwright contra los builds de producción, con un perfil de móvil Android e iTunes simulado. `pnpm e2e` compila y `playwright.config.ts` sirve el shell, los remotes, una segunda copia del catálogo en el puerto 3003 y la demo del design system.

- `tsconfig.json` — base del monorepo con los tipos de Node.
- `fixtures/itunes.ts` — `mockItunes`: intercepta iTunes, el CDN de portadas y el audio con respuestas generadas por `@indicast/podcasts/testing` y registra lo que se pide a cada dominio. Define los episodios de prueba: uno con HTML malicioso, otro en texto plano, uno de título muy largo y otro sin duración.
- `micro-frontends.spec.ts` — el shell monta un remote, cambiar la URL de un remote no requiere recompilar el shell, shell y remote comparten la misma instancia y un remote que no responde muestra un aviso que se puede reintentar.
- `podcast-views.spec.ts` — navegación (enlaces, atrás y adelante, URL directa, ruta desconocida y foco), catálogo (filtro al volver, filtro con una ráfaga de teclas, portadas diferidas y a su tamaño), detalle (episodios, el botón «Reproducir» sin audio descargado hasta pulsarlo y aviso si se bloquea, descripción saneada, orden de la tabla y títulos largos en una pantalla estrecha) y datos compartidos sin peticiones de más.
- `audio-player.spec.ts` — con un WAV silencioso servido por rangos: el audio sigue al salir del episodio y la barra lo controla, el botón del episodio que suena lo pausa, reproducir otro para el anterior, sin barra el audio se para al salir, la barra con el teclado y sin tapar el contenido, el control de posición, cerrar y los controles del sistema.
- `keyboard-bursts.spec.ts` — vuelve a activar en Chromium el límite de llamadas a la History API y comprueba que veinte ráfagas de teclas terminadas en Intro seguidas no bloquean el buscador.
- `data-layer.spec.ts` — una petición hecha fuera de la capa de datos aparece en el registro como «sin atribuir».
- `search-prediction.spec.ts` — una predicción acertada abre el detalle sin esperar a la red, las sugerencias con el buscador vacío y el foco al volver de un podcast frecuente.
- `error-monitoring.spec.ts` — con un DSN falso (`sentry.invalid`) y los envíos interceptados: un remote que falla se envía con su nombre, un chunk diferido que no llega se envía como aviso y, sin errores, no se descarga el código de monitorización.
- `insight-pages.spec.ts` — si el remote de `/rendimiento` no carga, el catálogo sigue funcionando; en un navegador real, la página cuenta el JavaScript de cada remote; el detalle técnico empieza plegado y se abre con el teclado; «Borrar datos guardados» hace que el siguiente podcast se pida a la red y «Borrar historial» quita las sugerencias del catálogo.
- `design-system.spec.ts` — en la demo sin framework, los componentes funcionan, los controles miden al menos 44 px y el foco siempre se ve. En el shell, los iconos no hacen peticiones ni cambian el nombre accesible, las vistas aparecen con un fundido breve y, con movimiento reducido, no hay fundido ni brillo.
- `shell-design-system.spec.ts` — el primer render no espera al chunk `lazy-ui`.
- `remote-loading.spec.ts` — mientras se descarga el remote del catálogo, el shell pinta su esqueleto (título, hueco del buscador sin campo, estado y doce filas) y, al llegar, el título y la primera fila no cambian de sitio, a 360 y a 1280 px.
- `network-simulation.spec.ts` — con la red simulada lenta, el detalle de un podcast nuevo tarda al menos 3 s y enseña su esqueleto; sin conexión, el catálogo sale de lo guardado y un podcast nuevo da su error sin hacer peticiones; el modo sigue al recargar; y el control se usa con el teclado.
- `desktop-layout.spec.ts` — en pantallas anchas, el contenido se centra, el catálogo se reparte en columnas sin cambiar el orden y `/rendimiento` pone sus cuatro respuestas de dos en dos, con las cifras del detalle bajo su cabecera; ninguna vista tiene scroll horizontal entre 320 y 1920 px.

## scripts

Comprobaciones de CI y la publicación, escritas en TypeScript, que Node 24 ejecuta directamente. Cada script tiene su test en Vitest.

- `size-report.ts` — `pnpm size`: mide en gzip, con size-limit, los archivos de cada budget de `.size-limit.json`; ignora los restos de builds anteriores (con el `manifest.json` de cada `dist`), falla si se supera un límite o si un chunk `lazy-*` no tiene budget propio y, con `--json`, escribe `reports/size.json`.
- `check-remote-shared.ts` — `pnpm check:shared`: busca en el JavaScript y el CSS de cada `apps/*/dist` con `remoteEntry.js` las marcas de React, `shell-api`, el design system, el cliente de datos y Sentry, y falla si un remote empaqueta alguna. En el shell comprueba que registra lo compartido en el share scope sin el código para consumirlo y que su HTML pide `lib-react` y `lib-shell-api` junto a la entrada.
- `spec-coverage.ts` — `pnpm spec:coverage`: cada `#### Scenario:` de las specs debe aparecer con su título exacto como nombre de un test o en una anotación `# @scenario:` del workflow de CI; con `--change`, revisa las specs de un cambio activo.
- `deploy-vercel.ts` — `pnpm deploy:vercel`: publica en Vercel cada remote en su proyecto (`indicast-catalog`, `indicast-podcast` e `indicast-insights`) y después el shell (`indicast`), con un `remotes.config.js` que apunta a las URLs de producción de los remotes. Prepara cada proyecto en `.vercel-deploy/<proyecto>/` con su `vercel.json`: en los remotes, `remoteEntry.js` sin caché y `Timing-Allow-Origin` para que `/rendimiento` mida su JavaScript; en el shell, su página en cada ruta de la app; en todos, lo que lleva hash en caché para siempre.
- `deploy-vercel.test.ts` — las cabeceras de cada proyecto, la reescritura de rutas del shell, el `remotes.config.js` de producción y la URL estable que devuelve la CLI.
- `size-report.test.ts` — límites superados y con margen, suma en gzip y exclusiones, restos de builds anteriores, chunks diferidos sin budget, falta de build e informe JSON.
- `check-remote-shared.test.ts` — detecta en un remote las copias de cada pieza del shell, también en el CSS, y falla si no hay ningún remote compilado; en el shell, detecta el código de consumo, lo que no registra y lo que su HTML no pide.
- `spec-coverage.test.ts` — escenarios sin test, pasos de CI anotados, cobertura de un cambio, títulos duplicados, coincidencia exacta e ignorar `node_modules` y `dist`.

## docs

- `enunciado.md` — el enunciado de la prueba «Podcaster», reconstruido a partir del público y pendiente de validar con el original.
- `IA.md` — registro del uso de IA: cómo se trabaja, decisiones tomadas con su ayuda, errores de la IA que detectaron los tests, los checks o las revisiones, y las revisiones de los subagentes.
- `archivos.md` — este documento.
- `capturas/` — capturas en WebP de cada vista en escritorio y en móvil, que enseña el README.

## Raíz del repo

- `package.json` — scripts del monorepo (`dev`, `preview`, `build`, `lint`, `typecheck`, `test`, `size`, `e2e`, `knip`, `check:shared`, `spec:validate`, `spec:coverage` y `format`) y herramientas de desarrollo; fija pnpm 11.4.0 y Node 24 o superior.
- `pnpm-workspace.yaml` — paquetes del workspace (`apps/*` y `packages/*`), peers estrictos, shell emulado para los scripts y scripts de instalación denegados.
- `pnpm-lock.yaml` — versiones exactas de todas las dependencias.
- `turbo.json` — tareas de Turborepo: `build` (con caché de `dist/**` y sensible a `BUNDLE_REPORT`), `typecheck`, y `dev` y `preview` como tareas persistentes.
- `tsconfig.json` — comprobación de tipos de `scripts/` y de los `*.config.ts` de la raíz.
- `vitest.config.ts` — un proyecto de Vitest por zona (scripts, shell, ui, data, shell-api, podcasts, remotes y config), con jsdom o Node según el caso; inyecta `__BUDGETS__` en los tests de los remotes.
- `playwright.config.ts` — E2E con el perfil Pixel 7 y `baseURL` en el puerto 3000; arranca la previsualización de cada build.
- `eslint.config.js` — aplica `indicast()` de `packages/config`.
- `knip.json` — puntos de entrada de cada workspace, para que knip detecte archivos, exports y dependencias sin usar.
- `lefthook.yml` — hooks de git: ESLint y Prettier sobre los archivos preparados en `pre-commit`; typecheck y tests en `pre-push`.
- `.size-limit.json` — los budgets en gzip: shell 80 KB, CSS del shell 4 KB, cada remote 10 KB y uno por chunk diferido (`lazy-ui` 5 KB, `lazy-predict` 3 KB, `lazy-network` 1 KB, `lazy-monitoring` 20 KB, `lazy-purify` 14 KB y `lazy-vitals` 4 KB).
- `.github/workflows/ci.yml` — CI: un job con lint, tipos, tests, validación y trazabilidad de las specs, knip, build con informe de Rsdoctor, budgets, `check:shared` y publicación del informe de bundle; otro con los E2E. Las anotaciones `# @scenario:` cubren los escenarios que verifica un paso de CI.
- `.editorconfig` — UTF-8, LF y dos espacios.
- `.prettierrc.json` — comillas simples, 110 columnas y comas finales.
- `.prettierignore` — Prettier no toca el lockfile, los builds, los informes de tests, los skills, `openspec/` ni las carpetas de publicación en Vercel.
- `.gitignore` — dependencias, builds, cachés, informes, resultados de tests y las carpetas de publicación en Vercel.
- `.nvmrc` — Node 24.
- `README.md` — presentación del proyecto: capturas, estado, predicción de búsquedas, monitorización de errores, página de rendimiento, cómo probarlo en local, vistas, capa de datos, comandos, hooks de git, OpenSpec y estructura.
- `AGENTS.md` — instrucciones para agentes de IA y personas: qué es el proyecto, cómo se trabaja con OpenSpec, reglas de oro (budgets, nada de `fetch` fuera de la capa de datos, librerías vetadas, test primero, accesibilidad e idioma), definición de hecho y comandos.
- `CLAUDE.md` — importa `AGENTS.md` y añade lo propio de Claude Code: dónde están los skills de OpenSpec y que se ejecuta con la telemetría desactivada.

## openspec

- `config.yaml` — configuración de OpenSpec: idioma de los artefactos, contexto del proyecto y reglas para propuestas, specs, diseño y tareas.
- `specs/.gitkeep` — mantiene la carpeta en git.
- `specs/audio-player/spec.md` — el audio que sigue al cambiar de vista, la barra del reproductor y los controles del sistema.
- `specs/client-routing/spec.md` — navegación sin recargar: qué remote atiende cada ruta, enlaces, historial, foco y título.
- `specs/data-access/spec.md` — cómo se piden, comparten, cachean y atribuyen los datos de red.
- `specs/delivery-pipeline/spec.md` — comprobaciones que debe superar cualquier cambio y trazabilidad entre escenarios y tests.
- `specs/design-system/spec.md` — componentes y estilos compartidos, accesibles y descargados una sola vez.
- `specs/error-monitoring/spec.md` — recogida y envío de errores atribuidos a su MFE, sin datos personales ni coste de arranque.
- `specs/insight-pages/spec.md` — la página `/rendimiento` y su remote.
- `specs/micro-frontend-runtime/spec.md` — composición del shell con remotes cargados en tiempo de ejecución y desplegables por separado.
- `specs/performance-budget/spec.md` — los budgets de peso y su vigilancia en cada cambio.
- `specs/podcast-catalog/spec.md` — la vista principal con el top 100 y el filtro.
- `specs/podcast-detail/spec.md` — detalle de podcast y de episodio, descripción saneada, el botón para reproducir y datos compartidos con el catálogo.
- `specs/search-prediction/spec.md` — aprendizaje en el dispositivo y preparación del destino probable sin cargar de más la red.
- `changes/archive/` — los cambios ya aplicados, en orden (`add-foundation`, `add-design-system`, `add-data-layer`, `add-podcast-views`, `add-search-prediction`, `add-error-monitoring`, `add-insight-pages`, `add-desktop-layout`, `add-audio-fallback`, `add-back-links`, `add-loading-feedback`, `simplify-performance-page`, `slim-host-sharing`, `add-remote-loading-skeleton`, `add-network-simulation`, `group-test-tools` y `add-persistent-player`), cada uno con su propuesta, su diseño (las decisiones D1, D2… que citan los comentarios del código), sus tareas y los deltas de las specs.

## .claude y agentes

- `.claude/settings.json` — permite al agente los scripts `pnpm` del repo y registra un hook `PostToolUse` que ejecuta `lint-edited.mjs` tras cada edición.
- `.claude/hooks/lint-edited.mjs` — pasa ESLint con `--fix` y Prettier por el archivo recién editado y devuelve al agente los errores que queden (código de salida 2).
- `.claude/agents/bundle-reviewer.md` — subagente que revisa un diff con dependencias o imports nuevos: exige su coste en KB gzip, la alternativa más ligera y su justificación en el `design.md`, y ejecuta `pnpm size` y `pnpm check:shared`.
- `.claude/agents/a11y-reviewer.md` — subagente que revisa la accesibilidad de un diff de interfaz: semántica, nombres accesibles, teclado, objetivos táctiles de 44 px, contraste AA y estados.
- `.claude/skills/` — enlaces simbólicos a `.agents/skills/`.
- `.agents/skills/` — los skills de OpenSpec (`openspec`, `openspec-propose`, `openspec-apply-change`, `openspec-archive-change`, `openspec-explore`, `openspec-sync-specs` y `openspec-update-change`), generados por la CLI de OpenSpec.
