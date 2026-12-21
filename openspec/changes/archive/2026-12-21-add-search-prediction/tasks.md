# Tasks

Cada escenario se implementa con el test primero, con el título exacto del escenario. Aprobación delegada (ver `docs/IA.md`). Antes de marcar una tarea: lint, typecheck, tests y `pnpm size`.

## 1. Capa de datos (`packages/data`)

- [x] 1.1 `prefetch(query, mfe, { urgent })` y `bytes` en el registro de toda petición de red (D6): «Un prefetch se pide con prioridad baja y queda marcado en el registro» y «Un recurso fresco en caché no se vuelve a pedir al hacer prefetch». Unitarios con un `fetch` falso que deja ver `init.priority` y responde con y sin `Content-Length`.
- [x] 1.2 Fallos de prefetch (D6): «Un prefetch fallido no reintenta ni muestra error» y «Si un prefetch falla mientras una vista lo espera, la vista hace su petición normal» (unitarios).
- [x] 1.3 Indicador de carga (D6): «Un prefetch no enciende el indicador de carga hasta que una vista lo espera». Unitario con un `onNetworkStart` espía; «La cabecera indica que hay datos cargando» sigue en verde.
- [x] 1.4 Métricas (D6): «Las métricas de prefetch cuentan aciertos, tiempo ahorrado y bytes sin usar». Unitario con acierto desde la caché, acierto uniéndose a la petición en curso y `__INDICAST_DATA__.prefetch()`.

## 2. Contrato (`packages/shell-api`)

- [x] 2.1 `onNavigate(listener)` en el router (D8, trabajo habilitante). Unitario: avisa con `(to, from)` en cada `push`, y no en `replace`, ni en atrás o adelante, ni en la carga inicial.
- [x] 2.2 `PredictionContext`, `useFrequent`, `useAnticipate` e intención en `Link` al pulsar (`pointerdown`) y al recibir el foco (D1, D3, trabajo habilitante). Unitarios: `Link` avisa con su `to` y el tipo de señal, y sin contexto ni `Link` ni los hooks hacen nada.

## 3. Modelo y predicción (`apps/shell/src/predict`, chunk inicial)

- [x] 3.1 Modelo puro (D2): «Lo que no se repite pierde peso y acaba caducando» y «El historial del predictor no crece sin límite». Unitarios con `now` inyectado, más los del ranking: asociación en las dos direcciones del prefijo, suavizado y único candidato al 100 %.
- [x] 3.2 Predicción y aprendizaje (D1, D8, D10): «Abrir un destino tras una búsqueda enseña al predictor la búsqueda y el destino». Unitario que navega con el router real de `/?q=disgr` a un podcast y vuelve atrás. Más un test de que un `localStorage` que falla deja el modelo en memoria.
- [x] 3.3 Tabla de rutas con `prepare: true` en el detalle de podcast, `PredictionContext` en `App` y carga de `lazy-predict` tras el primer render con `scheduler.postTask` o `setTimeout` (D5). Verificar: unitario del contexto y build con el chunk `lazy-predict` separado.

## 4. Preparador (`apps/shell/src/predict/preparer.ts`, chunk `lazy-predict`)

- [x] 4.1 Señales (D3): «Pulsar un enlace prepara su destino antes de soltarlo», «Detenerse con el foco en un enlace prepara su destino», «Una búsqueda con un único resultado prepara ese resultado», «Repetir una búsqueda que ya llevó a un destino lo prepara», «Una búsqueda sin un destino claramente probable no prepara nada» y «Con el buscador vacío se preparan los destinos más consultados». Unitarios con temporizadores falsos y un cliente de datos y un cargador falsos.
- [x] 4.2 Límites (D4, D5): «Sin conexión no se prepara nada», «Con ahorro de datos o red 2G solo se prepara lo que se pulsa», «Los prefetch por sesión tienen un máximo», «Los prefetch desde el historial esperan un tiempo aleatorio» y «Cambiar la búsqueda o la vista cancela el prefetch pendiente» (unitarios, con `random` y `navigator.connection` falsos).
- [x] 4.3 Remote y datos (D7): «Preparar una ruta descarga su remote y pide los datos que declara», «Un remote que no declara sus datos se prepara solo con su código» y «Una preparación que falla no afecta a la vista actual» (unitarios).
- [x] 4.4 `RemoteArea` con remotes ya preparados (D7): «Un remote ya preparado se muestra sin aviso de carga» (unitario: el primer render ya tiene el contenido y nunca aparece «Cargando…»).
- [x] 4.5 Budget de `lazy-predict` (3 KB) en `.size-limit.json`, con el paso de CI anotado: «El preparador de la predicción cabe en su budget y no cuenta en el inicial del shell». Verificar con `pnpm size` y aplicar la parada de 1,2 KB del shell inicial (D11).

## 5. Remotes

- [x] 5.1 `mf-podcast` exporta `queries(params)` con el lookup y el top 100 (D7, trabajo habilitante). Unitario de las claves que declara para un `podcastId`.
- [x] 5.2 `mf-catalog` (D3, D9):
  - informa de los candidatos con `useAnticipate(texto, hrefs de los resultados)`;
  - pinta «Consultados a menudo» con `useFrequent`, el `<h2>` oculto de la lista principal y «Borrar historial», que lleva el foco al buscador.
  - Unitarios con un `PredictionContext` falso: marcado, encabezados, foco y candidatos informados. Los escenarios se prueban de punta a punta en 6.2.

## 6. De punta a punta

- [x] 6.1 E2E «Una predicción acertada abre el detalle sin esperar a la red»: una ráfaga de teclas con un único resultado lanza el prefetch del lookup. Después, el lookup deja de responder y se abre el podcast: episodios sin aviso de carga ni petición nueva, y `__INDICAST_DATA__.prefetch().hits === 1`.
- [x] 6.2 E2E «Con el buscador vacío se muestran los podcasts consultados a menudo» y «Borrar el historial quita las sugerencias y deja el foco en el buscador», abriendo podcasts de verdad.
- [x] 6.3 Completar «Mediciones» en `design.md`:
  - crecimiento del shell inicial, `lazy-predict` y remotes con `pnpm size`;
  - tiempo entre pulsar y soltar en Chromium con el perfil Pixel 7;
  - las métricas de una sesión de ejemplo.

## 7. Cierre

- [x] 7.1 README: sección propia y destacada «Predicción de búsquedas» (qué aprende, señales, límites, métricas y privacidad), con las cifras medidas. `docs/IA.md`: errores de la IA que haya detectado un test, un check o una revisión.
- [x] 7.2 Revisiones de `bundle-reviewer` y `a11y-reviewer` sobre el diff. Aplicar o documentar cada hallazgo y anotarlo en `docs/IA.md`.
- [x] 7.3 CI completo en local en verde: lint, typecheck, test, `spec:validate`, `spec:coverage --change add-search-prediction`, knip, build, `pnpm size`, `check:shared` y e2e.

## Workflow follow-up

- Commit de la implementación, sin líneas de atribución.
- Archivar el cambio sincronizando las specs (`search-prediction` nueva; `data-access`, `micro-frontend-runtime`, `podcast-catalog` y `performance-budget` modificadas) y commit del archivo.
