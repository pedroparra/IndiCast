# Design

## Context

- **Lo que ya existe**:
  - **Capa de datos** (`packages/data`): deduplicación, caché persistente con antigüedad máxima, registro y estadísticas por MFE, y `onNetworkStart` para la barra de carga de la cabecera.
  - **Router mínimo** (`@indicast/shell-api`): `navigate`, `Link` y `useRoute`.
  - **`RemoteArea`**: un `lazy` por remote para toda la sesión.
  - **Catálogo**: filtro local que llega a la URL tras 400 ms y se vuelca antes de abrir un podcast (`onClickCapture`).
  - **`mf-podcast`**: pide `podcastDetail(id)` (el lookup) y el top 100.
- **Coste de abrir un podcast** (medido el 2026-12-21 con dos podcasts reales):

| Pieza | Por la red (gzip) | Descomprimido |
| --- | --- | --- |
| Lookup de 20 episodios | 12.976 B y 15.472 B (`Content-Length`) | 80.593 B y 84.324 B |
| Remote `mf-podcast`, primera vez | 8,2 KB (contenedor 4,3 + vistas 3,9) | — |

- **Cabeceras de iTunes** (comprobado el 2026-12-21): `access-control-allow-origin: *`, `cache-control: max-age=86400` y `content-length`. **No envía `Timing-Allow-Origin`**: sin esa cabecera, Resource Timing da 0 en los tamaños de una petición a otro origen, así que los bytes se leen de `Content-Length`. Es una cabecera de respuesta que CORS deja leer.
- **Budget del shell**: 79.387 B de 81.920 B (80 KB). Quedan 2.533 B, que también tienen que alojar el cargador diferido de Sentry (`add-error-monitoring`).
- **Plataforma** (TypeScript 6.0.3 y `modern-web-guidance`, consultados el 2026-12-21):
  - `RequestInit.priority` está tipado. La prioridad de `fetch` es Baseline desde el 2024-10-29 y el navegador que no la conoce la ignora.
  - `scheduler.postTask` está tipado, pero su disponibilidad es limitada (Chrome y Edge 129, Firefox 142, no Safari).
  - `navigator.connection` (Network Information API) no está en `lib.dom` y solo existe en Chromium. En Chrome para Android, sí.
  - Speculation Rules no sirve para una SPA.

## Goals / Non-Goals

**Goals:**

- Un destino preparado se pinta con sus datos en el primer render: sin aviso de carga y sin red.
- Coste acotado y medible:
  - como mucho 8 peticiones especulativas seguidas, y una más por minuto;
  - precisión mínima estimada del 60 % en búsquedas;
  - ninguna petición sin conexión;
  - con ahorro de datos, solo lo que se pulsa con ratón o lápiz.
- El shell inicial crece 1,2 KB gzip como mucho (parada explícita) y el preparador va en un chunk diferido de 3 KB como mucho.
- Contrato aditivo: un remote sin `queries` y un remote compilado contra el `shell-api` anterior siguen funcionando.

**Non-Goals:**

- Umbrales óptimos: quedan fijos, medidos y documentados.
- Aprendizaje entre dispositivos.
- Predecir dentro del detalle.
- Hacer prefetch de imágenes o audio.

## Decisions

### D1. Sugerir en el shell, de forma síncrona; aprender y preparar en un chunk diferido

| Pieza | Dónde | Chunk |
| --- | --- | --- |
| Modelo para pintar: peso, sugerencias y lectura del historial | `apps/shell/src/predict/model.ts` | inicial |
| Predicción: el objeto del contexto. `frequent`, `forget` y `subscribe` sobre el modelo y `localStorage`; reenvía `anticipate` e `intent` y repite el último `anticipate` | `apps/shell/src/predict/prediction.ts` | inicial |
| Aprendizaje: normalización, decaimiento, poda y serialización | `apps/shell/src/predict/learn.ts` | `lazy-predict` |
| Ranking: cuota de cada candidato con asociaciones y suavizado | `apps/shell/src/predict/rank.ts` | `lazy-predict` |
| Preparador: escucha `onNavigate`, aprende y guarda; umbrales, planificación, red, budget, *jitter*, remote y datos | `apps/shell/src/predict/preparer.ts` | `lazy-predict` |
| Contrato: `PredictionContext`, `useFrequent`, `useAnticipate`, `onNavigate` e intención en `Link` | `packages/shell-api` | inicial (`lib-shell-api`) |
| `prefetch()` y `prefetchStats()` | `packages/data` | inicial |

- **Por qué esta división**: las sugerencias tienen que aparecer a la vez que la lista, o la desplazarían al llegar. Por eso el modelo se lee de forma síncrona. Todo lo demás solo hace falta tras la primera interacción o en reposo, y llega después del primer render (D5).
  - Al principio el aprendizaje iba en el chunk inicial. La parada de D11 saltó y pasó al diferido: −191 B.
  - Escuchar las navegaciones también pasó al diferido, a raíz del `bundle-reviewer` (D11): no interviene en el primer render.
- **Antes de que llegue el preparador**:
  - `intent` no hace nada: es una optimización y perderla no rompe nada.
  - Las navegaciones no se aprenden. La primera versión las guardaba en una cola hasta que llegaba el preparador. Pero `lazy-predict` (1,5 KB) se pide justo después del primer render, antes que el remote del catálogo (6,8 KB) y sus datos, así que la ventana es casi nula. Y si el chunk no llegaba nunca, la cola crecía toda la sesión sin vaciarse.
  - `anticipate` guarda su última llamada y el preparador la repite al llegar. Así el prefetch desde el historial no se pierde si el catálogo pinta antes.

| Alternativa | Por qué no |
| --- | --- |
| En cada MFE | No ve las navegaciones de otros remotes y duplica el modelo. Además, contradice la regla de que solo el shell crea cachés. |
| Todo en `shell-api` | `shell-api` es el contrato compartido y debe seguir siendo fino. Además, cuenta igual en el budget inicial. |
| Todo en el chunk inicial | Consume alrededor de 1 KB más del margen reservado para Sentry. |
| Todo diferido | Las sugerencias aparecerían después de la lista y la desplazarían. |
| Service Worker | Otra caché distinta de la capa de datos: se pierden la deduplicación y la atribución, y añade ciclo de vida y actualizaciones en los dispositivos. |

### D2. Modelo: frecencia con decaimiento exponencial y asociaciones «búsqueda → destino»

- **Peso de un destino**: `w(t) = w(t₀) · 2^(−(t − t₀) / H)`, con vida media `H` de 7 días. Cada visita suma 1. Se guarda `[w, t₀]`: actualizar es O(1) y no hace falta conservar cada visita.
- **Asociación**: el par (búsqueda normalizada, destino), con el mismo decaimiento.
  - La normalización (minúsculas en es-ES, sin marcas diacríticas y espacios colapsados) se reescribe en el shell: el shell no depende del dominio de podcasts.
  - Solo se guardan búsquedas que llevaron a abrir algo.
- **Puntuación de un candidato `c` con la búsqueda `q`**: `s(c) = w(c) + 3 · Σ a(Q, c)`.
  - La suma recorre las búsquedas guardadas `Q` en las que `Q` empieza por `q` (se está escribiendo una búsqueda conocida) o `q` empieza por `Q` (se ha escrito más).
  - El 3 refleja que una asociación es evidencia directa para esa búsqueda, mientras que la frecuencia es solo el punto de partida.
- **Probabilidad estimada (cuota)**: `p(c) = (s(c) + α) / Σ (s(cᵢ) + α)` para los candidatos visibles, con `α = 0,1` (suavizado aditivo).
  - Sin suavizado, una sola visita a un destino daría el 100 % entre 30 resultados.
  - Con él, cuantos más candidatos, más evidencia hace falta. Ejemplos:
    - una visita y 30 resultados: 27 %, no se prepara;
    - dos búsquedas iguales que llevaron al mismo destino y 30 resultados: 74 %, se prepara;
    - un único resultado: siempre el 100 %, que cubre un texto que llega entero de una vez sin una regla aparte.
- **Límites**:
  - 50 destinos y 100 asociaciones. Al superarlos, se descarta lo de menos peso actual.
  - Lo que baja de 0,05 sale del historial: 4,3 vidas medias, unos 30 días sin visitas.
- **Almacenamiento**:
  - `localStorage["indicast:predict:v1"]` con `{ d: [[destino, w, t]], q: [["búsqueda\ndestino", w, t]] }`: las dos listas con la misma forma, para leerlas y escribirlas con el mismo código.
  - Se lee una vez al arrancar y se escribe al aprender o al borrar, dentro de un `try` (lleno o bloqueado: el modelo sigue en memoria).
  - Al llegar el preparador se poda lo caducado y, si había algo, se reescribe: lo viejo sale del dispositivo aunque nadie vuelva a navegar (D10).
  - La versión en la clave permite cambiar el formato sin leer el anterior.

| Alternativa | Por qué no |
| --- | --- |
| Contadores sin decaimiento | Los favoritos de hace meses dominan para siempre. |
| Solo recencia (LRU) | Una consulta casual desplaza a la de todos los días. |
| Ventana deslizante | Guarda cada visita: más memoria y más código para el mismo efecto. |
| Cadenas de Markov sobre la navegación | El recorrido que importa es de un salto, de la búsqueda al detalle. |
| Modelo de aprendizaje automático (TensorFlow.js o similar) | Una librería de inferencia que no cabe en el budget, y no hay datos de entrenamiento. |
| Prompt API del navegador | No está en los móviles, no es determinista y no se puede probar con un test. |
| Trie de prefijos | Con 100 asociaciones, recorrerlas es más pequeño y basta. |

### D3. Tres niveles de señal, del más fiable al menos fiable

| Señal | Cuándo | Qué prepara | Prioridad | ¿Cuenta en el budget? |
| --- | --- | --- | --- | --- |
| Pulsar un enlace con ratón o lápiz (`pointerdown`) | al instante | ese destino | normal | no |
| Tocar un enlace con el dedo (`pointerdown` táctil) | al instante | ese destino | normal | sí |
| Foco del teclado en un enlace | tras 300 ms sin moverse | ese destino | baja | sí |
| Búsqueda | tras 400 ms sin cambios | el primero, si `p ≥ 0,6` | baja | sí |
| Historial (buscador vacío) | tras 1–5 s al azar | hasta dos, si cada uno tiene `p ≥ 0,3` | baja | sí |

- **Pulsar, no pasar por encima**: en un móvil táctil no hay *hover*. La ventaja es el tiempo entre pulsar y soltar: medido en Chromium con el perfil Pixel 7, la petición sale entre 0,5 y 1,1 ms después de `pointerdown` (ver «Mediciones»).
  - Con ratón o lápiz, pulsar es casi seguro: la vista pediría lo mismo un instante después. Prioridad normal y sin gastar budget.
  - **Con el dedo, no**: un scroll por la lista también empieza con `pointerdown` sobre una fila, y en ese momento no se distingue de un toque. La medición lo destapó: cinco pulsaciones sin soltar dejaron 49 KB sin usar. Por eso un toque gasta budget y no se prepara con ahorro de datos. `Link` lo distingue con `pointerType`.
- **Foco con espera**: con teclado físico, el foco recorre filas deprisa. Los 300 ms filtran las que solo atraviesa. Si llega otra intención antes, sustituye a la pendiente.
- **Búsqueda tras 400 ms**: la misma pausa con la que el catálogo lleva el filtro a la URL. Un texto que llega entero de una vez termina antes, así que se prepara su resultado final, no los intermedios.
- **Quién informa de qué**:
  - El catálogo informa de lo que se puede abrir desde ahí (`useAnticipate(búsqueda, candidatos)`, con los `href` de los resultados).
  - El shell sabe el historial y el estado de la red, y es quien decide.
  - En otro dominio, el patrón es el mismo: el remote de búsqueda informa de los resultados visibles y el shell decide cuál preparar.

| Alternativa | Por qué no |
| --- | --- |
| Preparar las filas visibles | Con 8 filas en pantalla serían 8 peticiones por cada scroll. |
| Preparar todos los resultados si son 3 o menos | Precisión del 33 %: triplica la carga del backend para un acierto. |
| *Hover* | No existe en una pantalla táctil. |

### D4. Prefetch acotado

- **Comprobaciones, en orden**:
  1. Sin conexión (`navigator.onLine`): nada.
  2. App oculta (`document.visibilityState`): nada.
  3. Ahorro de datos o red `slow-2g`/`2g` (`navigator.connection`, si existe): solo lo que se pulsa con ratón o lápiz. Si la API no existe, se supone que la red es buena; el budget y la precisión siguen acotando.
  4. Fresco en caché o en curso: nada, y no cuenta (lo resuelve `prefetch`, D6).
  5. Budget agotado: nada, salvo lo que se pulsa con ratón o lápiz.
- **Budget**: un límite de ritmo, no un total. Como mucho 8 prefetch especulativos seguidos, y se recupera uno por minuto. Solo cuentan los que salen a la red.
  - La app puede pasar horas abierta en el dispositivo: con un máximo por carga de página, la predicción dejaría de funcionar a los pocos minutos de abrirla. Se detectó al aplicar el cambio.
  - Un minuto es un parámetro a ajustar con las métricas de campo, no una cifra medida.
- **De uno en uno**: una cola de un elemento; una predicción nueva sustituye a la pendiente.
- **Cancelación**: con un `AbortController` por tarea programada.
  - Se cancela al cambiar la búsqueda o los candidatos, al navegar (`onNavigate`) y al ocultarse la app.
  - Lo que ya está en curso no se aborta: los bytes ya se han gastado y el resultado queda en caché para luego.
- **Jitter solo para el historial**: es la única señal cuyo momento coincide entre dispositivos, porque muchas personas abren la app a la misma hora. Las demás ocurren cuando cada persona escribe, pulsa o mueve el foco.
- **Peor caso**: una ráfaga de 8 × ~15 KB ≈ 120 KB comprimidos y 8 peticiones al backend, y después una por minuto como mucho (los lookups medidos pesan entre 7,8 y 15,5 KB comprimidos). Lo que se pulsa con ratón o lápiz no suma: es la petición que la vista haría igualmente, solo que antes.

### D5. Planificación sin bloquear lo urgente

- **Tareas de preparación y carga del preparador**: `scheduler.postTask(fn, { priority: 'background', signal })`. Donde no existe, `setTimeout(fn, 0)`, comprobando antes `signal.aborted`.
  - Lo recomienda `modern-web-guidance` cuando no hace falta reordenar prioridades: «degrade gracefully to `setTimeout(callback, 0)` when `scheduler.postTask` is unavailable (checking `signal?.aborted` before running if passing an `AbortSignal`)».
- **Esperas** (300 ms de foco, 400 ms de búsqueda, 1–5 s de *jitter*): `setTimeout`.
- **El chunk `lazy-predict`** se pide tras el primer render, con la misma planificación. Si falla, la app funciona igual, sin preparación, y se avisa en la consola.

| Alternativa | Por qué no |
| --- | --- |
| `requestIdleCallback` | Sin niveles de prioridad ni cancelación con `AbortSignal`. `postTask` da las dos cosas y su respaldo es una línea. |
| `scheduler-polyfill` | Una dependencia para reordenar prioridades que aquí no se usa. |

### D6. Capa de datos: `prefetch(query, mfe, { urgent })`

- **Qué hace**:
  - Fresco en caché o ya en curso: no hace nada. Sin conexión: tampoco.
  - Si no, pide el recurso con `priority: 'low'` (sin ella si es `urgent`), sin reintentos y sin encender el indicador de carga.
  - **Si una vista se une al prefetch**: el indicador se enciende desde ese momento hasta que termina. Si falla, se lanza la petición normal, con sus reintentos, y la vista ve sus datos o su error como siempre.
  - **Si falla sin nadie esperando**: el estado del recurso no cambia, sin error. La próxima vez que una vista lo pida, se pide con normalidad.
- **Sin reintentos**: si el backend sufre, la predicción es lo primero que se recorta.
- **Registro**:
  - cada petición de prefetch lleva `prefetch: true`;
  - las peticiones de red llevan `bytes` cuando llega `Content-Length` (los bytes por la red, comprimidos). Si no llega, no se cuentan: medir el cuerpo lo copiaría entero (unos 80 KB por lookup) en la memoria del dispositivo. iTunes la envía;
  - el cuerpo pasa de `response.json()` a `JSON.parse(await response.text())`, que cuesta lo mismo.
- **Aciertos**:
  - La entrada del prefetch guarda `{ bytes, duration }`.
  - Si una vista la usa desde la caché, suma un acierto con `duration` de tiempo ahorrado.
  - Si una vista se une a la petición en curso, suma un acierto con el tiempo que ya llevaba.
- **Métricas por sesión**: `prefetchStats()` devuelve `{ requests, hits, savedMs, bytes, unusedBytes }`.
  - Se publican en `__INDICAST_DATA__.prefetch()` para la depuración remota de Chrome.
  - `/rendimiento` las mostrará (`add-insight-pages`).
  - Un acierto en otra sesión, con los datos persistidos, no se cuenta: la cifra es conservadora.
- **Prioridad baja**: `modern-web-guidance` (`deprioritize-background-fetches`) lo recomienda para este caso: «DO use `priority: 'low'` for "prefetching" data that the user *might* need later». Se ignora donde no existe, sin detección.

| Alternativa | Por qué no |
| --- | --- |
| Reutilizar `ensure` | Reintentaría, mostraría errores en vistas que no existen y encendería la barra de carga. |
| `<link rel="prefetch">` | Llena la caché HTTP, no la de la capa de datos. Se pierden la deduplicación, la atribución y la medida, y se rodea la regla de pedir datos solo desde `packages/data`. |
| Speculation Rules | `modern-web-guidance`: «DO NOT use speculation rules on Single Page Applications (SPAs)». Además, solo Chromium. |
| Service Worker | Ver D1. |

### D7. Preparar un remote: código y los datos que declara

- **Contrato**: el módulo `./App` de un remote puede exportar, además de `default`, `queries(params) => Query[]`.
  - `mf-podcast` declara el lookup y el top 100 para `/podcast/:podcastId`. El top 100 casi siempre está fresco y `prefetch` no lo pide.
  - Es opcional: un remote sin `queries` se prepara solo con su código.
- **El shell** (`preparer.ts`):
  1. Casa la ruta (solo las marcadas con `prepare: true` en la tabla de rutas).
  2. Carga el módulo con el cargador de siempre.
  3. Guarda el componente resuelto en `RemoteArea`.
  4. Llama a `queries?.(params)` y hace prefetch de cada consulta atribuida al nombre del remote.
- **Remote ya preparado**: `RemoteArea` mira primero ese mapa. Si encuentra el componente, lo pinta directamente, sin `lazy`.
  - Con `lazy`, una promesa ya resuelta seguiría suspendiendo una vez. Se vería un instante el aviso de carga y el foco pasaría por el título de carga.
- **Fallos**: se capturan y se ignoran, sin avisos. El contador de fallos del cargador ya añade `?retry=N`, así que abrir la ruta después reintenta sin la caché del navegador.

| Alternativa | Por qué no |
| --- | --- |
| La tabla de rutas del shell declara las consultas | Acopla el shell a cada dominio: un remote que cambie sus datos obligaría a desplegar el shell. |
| Un `expose` aparte (`./prepare`) | Otro chunk y otra petición, cuando el código de la vista hará falta igualmente si se acierta. |
| Cargar todos los remotes al arrancar | Gasta en cada sesión los bytes de vistas que quizá no se abran. |

### D8. Aprender de las navegaciones de la persona

- **`onNavigate(listener)`** es una función nueva y aditiva del router de `shell-api`. Avisa con `(to, from)` en cada navegación `push`: no en `replace`, ni en atrás o adelante, ni en la carga inicial.
- **El shell aprende** si `to` casa con una ruta `prepare: true`: cuenta la visita y, si `from` tenía `q`, la asociación.
  - El catálogo ya vuelca el filtro pendiente a la URL antes de abrir un podcast, así que `from` lleva lo escrito.
- **Reutilizable**: `add-error-monitoring` lo usará para las migas de navegación de Sentry.

| Alternativa | Por qué no |
| --- | --- |
| Aprender en el catálogo | No ve lo que se abre desde otros sitios (las sugerencias, otros remotes), y obligaría a un MFE a tener su propio almacenamiento. |
| Aprender de las peticiones de datos | Una petición no es una intención: los prefetch se enseñarían a sí mismos. |

### D9. «Consultados a menudo»

- **Contenido**: `useFrequent(candidatos, 3)` devuelve los destinos con peso ≥ 1,5 («al menos dos visitas recientes»), de más a menos peso.
  - Dos visitas de hoy pesan 2. Bajan de 1,5 en unos 3 días si no se repiten.
- **Marcado**:
  - `<section aria-labelledby>` con `<h2>Consultados a menudo</h2>`, una `<ol>` con la misma fila del catálogo y un botón «Borrar historial» de 44 px.
  - Mientras se ven las sugerencias, la lista principal tiene un `<h2>` oculto visualmente («Todos los podcasts»), para que la navegación por encabezados llegue a las dos.
- **Borrar**: `forget()` vacía el historial y el foco pasa al buscador, en vez de caer en `<body>` al desaparecer el botón.
- **Sin saltos del contenido**: el modelo se lee de forma síncrona, así que la sección aparece en el mismo render que la lista. Las filas avisan de la intención como cualquier `Link`.

### D10. Privacidad y dispositivos compartidos

- **Qué se guarda**: rutas de destino, búsquedas normalizadas que llevaron a abrir algo, pesos y fechas. Nada más.
- **Dónde**: solo en `localStorage` del dispositivo. El historial nunca forma parte de una petición: el preparador solo pide los recursos públicos que declaran los remotes.
- **Cuánto dura**: caduca solo en unos 30 días sin uso y se borra con «Borrar historial».
- **Con inicio de sesión**: la clave llevaría el usuario y se borraría al cerrar sesión. Con backend, la popularidad compartida («lo más consultado hoy») completaría el historial de cada persona.

### D11. Coste y parada

- **Estimación inicial y medida** (gzip, `pnpm size`, 1 KB = 1024 B; medido el 2026-12-21):

| Pieza | Estimación | Medido |
| --- | --- | --- |
| Capa de datos (`prefetch`, métricas) | ~0,35 KB | +461 B |
| `shell-api` (contexto, hooks, `onNavigate`, intención en `Link`) | ~0,15 KB | +243 B (+17 B con el toque) |
| Shell: modelo para pintar, predicción, rutas, `prepareRemote` y carga diferida | ~0,85 KB | +740 B |
| **Shell inicial, total** | **≤ 1,2 KB** | **+1.461 B** (79.387 → 80.848 B) |
| **Tras las revisiones** (ver abajo) | | **+1.426 B** (→ 80.813 B) |

- **Parada explícita**: si el shell inicial crece más de 1,2 KB, se para y se revisa qué pasa al chunk diferido antes de seguir. Con 1,2 KB quedaban 1,3 KB para el cargador de Sentry.
- **La parada saltó**: la primera versión creció +1.635 B.
  - Se movió el aprendizaje (normalizar, decaimiento, poda y serialización) a `lazy-predict`: −191 B.
  - Lo que queda en el inicial se mide pieza a pieza: leer el historial y las sugerencias (~109 B), el objeto de predicción con su cola de visitas (~336 B), la preparación del remote y la carga diferida (~87 B) y la ruta preparable (~36 B).
  - Cómo se midió cada pieza: quitándola del chunk y volviendo a comprimir. Es lo que añade al gzip, no lo que ocupa. Por eso el `bundle-reviewer` cuenta 190 B para `model.ts` entero tal como queda en el build y aquí salen ~109 B: no es la misma medida.
  - Pasar también la lectura y las sugerencias al diferido ahorraría unos 100 B. Pero la sección «Consultados a menudo» aparecería encima de la lista ya pintada y la desplazaría bajo el dedo. No compensa.
- **Tras las revisiones** (`bundle-reviewer` y `a11y-reviewer`):
  - Escuchar las navegaciones y aprenderlas pasa a `lazy-predict`, y desaparece la cola de visitas.
  - Los `bytes` solo se cuentan con `Content-Length`.
  - Restaurar el foco y el scroll respecto al enlace por el que se salió (D13) añade bytes a `shell-api`, que va en el inicial.
  - Neto: el shell inicial baja 35 B (80.848 → 80.813 B) y `lazy-predict` sube 53 B (1.483 → 1.536 B).
- **Margen que queda para Sentry: 1.107 B.** `add-error-monitoring` tiene que diseñar su cargador inicial dentro de esa cifra.
- **Lo que no se hizo**:
  - Mover las métricas de sesión (`prefetchStats`, unos 169 B) detrás de un flag de diagnóstico. Son el dato que `/rendimiento` mostrará en vivo (`add-insight-pages`), y no se pueden calcular después a partir del registro, que guarda solo 200 entradas.
  - Que `prefetch` devuelva si salió a la red, en vez de leer `prefetchStats()` antes y después. Una promesa solo lo sabe al llegar la respuesta. El budget tiene que descontar al lanzar la petición: si no, varios toques seguidos pasarían todos el `budget() >= 1` antes de contarse, y el tope de 8 seguidas no se cumpliría.
- **`lazy-predict`**: budget propio de 3 KB en `.size-limit.json`; mide 1.536 B. Sin la entrada, `pnpm size` (`scripts/size-report.ts`) bloquea el cambio.
- **Remotes**: `mf-catalog` +232 B (6.820 B de 10 KB) por las sugerencias y el aviso «Historial borrado»; `mf-podcast` +28 B (8.426 B de 10 KB) por `queries`.
- **Dependencias nuevas**: ninguna.

### D12. Cómo se prueba

- **Unitarios**:
  - **Modelo**: puro y con `now` inyectado: decaimiento, caducidad, poda, ranking y suavizado.
  - **Preparador**: con temporizadores falsos y un cliente de datos, una red, un `random` y un cargador falsos.
  - **Capa de datos**: con `fetch` falso, que deja ver `init.priority`.
  - **`RemoteArea`**: con un remote ya preparado.
  - **`Link`**: intención al pulsar y al recibir el foco.
- **E2E** (Playwright, perfil Pixel 7, iTunes simulado):
  - Una ráfaga de teclas con un único resultado lanza el prefetch del lookup.
  - Después, la ruta del lookup deja de responder y se abre el podcast: los episodios aparecen sin aviso de carga ni petición nueva, y `__INDICAST_DATA__.prefetch().hits` vale 1.
  - «Consultados a menudo» y «Borrar historial» se prueban abriendo podcasts de verdad.

### D13. Volver atrás cuando aparecen sugerencias encima

El `a11y-reviewer` rechazó la primera versión por un fallo que ningún test veía:

- **El fallo**:
  - Se abre dos veces un podcast de la mitad de la lista y se vuelve atrás.
  - La segunda vez aparece «Consultados a menudo» encima, con una copia del mismo enlace.
  - El router devolvía el foco al primer enlace de `<main>` con ese `href`: la copia, fuera de la pantalla.
  - Y restauraba una `y` absoluta, así que la fila pulsada quedaba 108 px más abajo que donde estaba el dedo.
- **La corrección**, en el router de `shell-api`:
  - Al salir, la entrada del historial guarda también la posición en pantalla del enlace pulsado (`getBoundingClientRect().top`).
  - Al volver, de los enlaces con ese `href` se elige el más cercano a esa posición.
  - La página hace el scroll que haga falta para que quede en el mismo sitio, aunque lo de encima haya cambiado de altura.
- **Por qué así y no guardando la lista del enlace**: no obliga a los remotes a nombrar sus listas, y vale para cualquier vista que pinte el mismo enlace dos veces.
- **Pruebas**:
  - Un unitario en `router.test.tsx` con dos copias del enlace.
  - El E2E «al volver de un podcast que pasa a ser frecuente, el foco y la fila siguen donde estaban».
  - Los dos fallan con el router anterior: comprobado.
- **Qué aporta**: la persona vuelve de un detalle a la misma fila, con el foco en ella, aunque la lista haya cambiado por encima. Con el teclado físico sigue bajando desde donde estaba.

## Risks / Trade-offs

- **[Bytes y peticiones que no se usan]** → Umbrales de precisión, budget de 8, sin reintentos, nada fresco, nada sin conexión. Las métricas cuentan los bytes sin usar para decidir con datos.
- **[Umbrales sin datos reales]** → Constantes fijas, explicadas y medidas por sesión. Ajustarlas con datos de campo necesita telemetría (fuera de alcance).
- **[Una vista que se une a un prefetch de prioridad baja espera a esa prioridad]** → `fetch` no permite cambiar la prioridad de una petición en curso. Lo que se pulsa va con prioridad normal precisamente porque la vista es inminente. Los demás prefetch empezaron antes, y casi siempre llegan antes que una petición nueva.
- **[APIs fuera de Baseline: Network Information, `scheduler.postTask`]** → Detección y respaldo. Sin ellas, el budget y la precisión siguen acotando.
- **[El historial de otra persona en un dispositivo compartido]** → «Borrar historial» y caducidad. Con inicio de sesión, una clave por usuario (D10).
- **[El shell se queda sin margen para Sentry]** → Parada de 1,2 KB y preparador diferido (D11).
- **[Despliegues escalonados]** → `queries` es opcional y `shell-api` solo crece de forma aditiva. Un shell antiguo ignora `queries` y un remote antiguo no la exporta.
- **[El predictor se enseña a sí mismo]** → Solo aprende de navegaciones `push` de la persona, nunca de prefetch (D8).
- **[`localStorage` lleno o bloqueado]** → El modelo sigue en memoria durante la sesión.

## Mediciones

Medido el 2026-12-21 con el build de producción (`pnpm preview`), en Chromium de Playwright con el perfil Pixel 7 y contra el iTunes real. Las cifras de red dependen de la conexión del momento; las de tamaño, no.

- **Tamaño**: ver D11. Shell inicial +1.426 B (margen de 1.107 B), `lazy-predict` 1.536 B de 3 KB, `mf-catalog` +232 B, `mf-podcast` +28 B.
- **Pulsar → la petición sale**: desde `pointerdown` hasta el inicio de la petición del detalle (`PerformanceObserver`, `startTime`):
  - con ratón: 6,4 ms la primera vez (hay que descargar también el remote) y 0,6–0,8 ms después;
  - con el dedo: 0,6–0,8 ms, y de diez toques seguidos sin soltar se preparan ocho; los dos últimos, no (límite de ráfaga, D4).
  - Es decir, la petición sale prácticamente al pulsar: el adelanto es todo el tiempo que el dedo está sobre la pantalla.
- **La medición que cambió el diseño**: una primera ronda con cinco pulsaciones táctiles sin soltar dejó 49.206 B sin usar, porque los toques no contaban en el budget. Un scroll por la lista empieza igual. De ahí que un toque cuente como especulativo (D3).
- **Sesión de ejemplo**: una ráfaga de teclas que deja un único resultado, y abrirlo.
  - `__INDICAST_DATA__.prefetch()` → `{ requests: 1, hits: 1, savedMs: 366, bytes: 7816, unusedBytes: 0 }`.
  - El prefetch tardó 367 ms en iTunes; la vista no los esperó: abrir el podcast pintó los episodios desde la caché, sin aviso de carga (lo mismo comprueba el E2E «Una predicción acertada abre el detalle sin esperar a la red», con el lookup sin responder).
- **Coste de una predicción fallida**: los lookups medidos pesan entre 7,8 y 15,5 KB comprimidos (`Content-Length`; iTunes no envía `Timing-Allow-Origin`).

## Migration Plan

- Sin datos que migrar: la clave `indicast:predict:v1` es nueva.
- Volver atrás: sin `PredictionContext`, `useFrequent` devuelve una lista vacía, `useAnticipate` no hace nada y `Link` no avisa. Los remotes siguen funcionando igual.
