# Design

## Context

- **Lo que hay hoy**:
  - Un error en un dispositivo solo deja rastro en su consola.
  - El shell aísla cada remote con un límite de errores (`RemoteBoundary`), que muestra «Reintentar» pero no informa a nadie.
  - Los chunks diferidos que no llegan (`lazy-predict`, `lazy-ui`) acaban en un `console.warn`.
  - La capa de datos detecta peticiones duplicadas y peticiones fuera de ella, pero solo las guarda para el diagnóstico local (`__INDICAST_DATA__`).
- **Budget del shell**: 80.813 B de 81.920 B. Quedan 1.107 B, y `add-insight-pages` todavía tiene que añadir sus rutas.
- **SDK medido** (2026-12-21): `@sentry/browser` 11.28.0, publicado el 2026-12-17, compilado con el Rspack del repo para producción, gzip de zlib nivel 9.

  | Configuración | Minificado | gzip |
  | --- | --- | --- |
  | `init()` con las integraciones por defecto | 87.108 B | 30.294 B |
  | `BrowserClient` mínimo: transporte `fetch`, parser de pilas, errores globales, errores enlazados y deduplicación | 60.316 B | 21.315 B |

- **Comprobado en el código del SDK**: el transporte lee `x-sentry-rate-limits` y `retry-after` y deja de enviar mientras el servidor lo pide (`@sentry/core`, `fetch.js`).
- **React 19**: ofrece `onCaughtError` y `onUncaughtError` en `createRoot` (tipos de `@types/react-dom` 19.3.0). Un error que ningún límite captura se notifica con `window.reportError`, que lanza el evento `error` de `window`.
- **Configuración en despliegue**: el shell ya lee la de los remotes de `/remotes.config.js`, un archivo estático que se genera por entorno sin recompilar.

## Goals / Non-Goals

**Goals:**

- Recoger los errores desde el arranque con un coste en el inicial que deje sitio a `add-insight-pages` (parada en 700 B).
- Que una sesión sin errores no descargue el SDK.
- Saber qué MFE falló en cada evento.
- Ver las peticiones duplicadas y las que salen fuera de la capa de datos también en producción.
- Que muchos dispositivos que fallan a la vez no desborden la red ni la cuota de Sentry.
- Sin datos personales ni búsquedas en los eventos.

**Non-Goals:**

- *Source maps* subidos, trazas, Session Replay, *feedback*, sesiones, transporte sin conexión, versión por MFE, identificador de usuario o de dispositivo, API de errores para los MFEs. Ver «Fuera de alcance» en la propuesta.

## Decisions

### D1. `@sentry/browser` con un cliente mínimo, en un chunk diferido

| Opción | Coste | Por qué no |
| --- | --- | --- |
| **`BrowserClient` mínimo, diferido** (elegida) | 21.315 B gzip fuera del inicial; 0 B si no hay errores | — |
| `Sentry.init()` con las integraciones por defecto | 30.294 B gzip | Trae migas que parchean `fetch`, la consola y el DOM; contexto HTTP con la URL completa (con la búsqueda); sesiones. Nada de eso hace falta, y lo que sí hace falta (migas de navegación y de datos) se construye mejor con lo que ya sabe la app (D6). |
| `@sentry/react` | No medido | Su `ErrorBoundary` y su manejador para `createRoot` resuelven algo que ya resuelven React 19 y el `RemoteBoundary` del shell (D3). |
| Un cliente propio del protocolo de Sentry | No medido | Habría que escribir y mantener el parser de pilas de cada navegador, el formato *envelope*, los límites del servidor (`X-Sentry-Rate-Limits`) y la deduplicación, frente a un protocolo que no controlamos. El ahorro solo se notaría en sesiones con errores, porque el SDK ya no está en el arranque. |
| Sin Sentry: solo la consola | 0 B | Es el problema de partida. |

- **Integraciones**: ninguna de las globales del SDK. Los errores globales los escucha ya la cola del inicial (D2), que también deduplica. Solo `linkedErrorsIntegration`, para no perder la causa (`error.cause`) de un error envuelto.
- **Excepción a la regla de `fetch`**: el transporte del SDK hace `fetch` fuera de `packages/data`. Es la única excepción y es deliberada:
  - sus envíos no son datos de la app;
  - la capa de datos los excluye de la vigilancia (D5).

### D2. Una cola en el chunk inicial; el SDK se descarga con el primer evento

- **La cola** (`apps/shell/src/monitoring/monitor.ts`) se crea antes del primer render y escucha `error` y `unhandledrejection` en `window`. Guarda lo que llega sin procesarlo: el error, su nivel, el MFE si se sabe y un contexto mínimo.
- **Cuándo se descarga el SDK**: con el primer evento, si hay DSN y conexión. Sin conexión, espera al evento `online`.
- **Por qué con el primer evento**:

  | Opción | Por qué no |
  | --- | --- |
  | **Con el primer evento** (elegida) | — |
  | Siempre, después del primer render | 21 KB en cada arranque sin caché, compitiendo con el remote del catálogo y sus datos en el peor momento. |
  | En reposo (`requestIdleCallback`) | La misma descarga, solo que más tarde. Y en un dispositivo que pasa horas con la app abierta no hay diferencia. |

- **Lo que se acepta**: un error que cierra la página antes de que el SDK llegue se pierde. En una SPA que pasa horas abierta es el caso raro.
- **Si el chunk no llega**, se vuelve a intentar con el siguiente evento. Un fallo de la monitorización nunca lanza un error nuevo: acaba en `console.warn`, para no entrar en bucle.

### D3. Qué entra en la cola

| Origen | Nivel | MFE |
| --- | --- | --- |
| `error` y `unhandledrejection` en `window`, también los errores de render que ningún límite captura (React 19 los notifica con `reportError`) | error | por la pila (D4) |
| `RemoteBoundary.componentDidCatch`: el remote no carga o falla al renderizar | error | el nombre del remote |
| Un chunk diferido que no llega (`lazy-predict`, `lazy-ui`) | aviso | `shell` |
| Aviso de la capa de datos: duplicado | aviso | los MFEs del duplicado |
| Aviso de la capa de datos: petición sin atribuir | aviso | por la URL, si es de un remote; si no, ninguno |

- **Sin `onCaughtError` ni `onUncaughtError` en la raíz**:
  - el `RemoteBoundary` ya sabe qué remote falló;
  - lo que no captura nadie llega como evento `error`.
  - Añadirlos informaría dos veces del mismo error.
- **Componente**: el `componentStack` de React viaja como contexto del evento del remote.

### D4. Atribución al MFE

- **Nombres**: los mismos que la atribución de peticiones (`mf-catalog`, `mf-podcast`), para cruzar un evento con el registro de la capa de datos.
- **Orden**:
  1. El MFE explícito del origen (D3).
  2. En un error global, el marco más reciente de la pila que esté en un archivo servido por un remote. La base de cada remote es la carpeta de su `remoteEntry.js` en `/remotes.config.js`.
  3. Si no, `shell`.
- **Por qué no basta con el marco más reciente**: un remote que usa mal un componente compartido falla dentro de React, que sirve el shell. El marco más reciente es del shell, pero el culpable es el remote.
- **Dónde**: en un procesador de eventos del chunk diferido, porque necesita la pila ya analizada por el SDK. El inicial no analiza nada.

### D5. Envío acotado

- **Como mucho 10 eventos por carga de página**, contados en la cola: lo que sobra se descarta sin llegar a descargar nada.
- **Deduplicación en la cola**: un error con el mismo mensaje y la misma pila que el anterior no cuenta ni se envía. Es lo que hace un error dentro de un bucle de render o de un temporizador.
- **Muestreo**: `sampleRate` de la configuración (por defecto, 1).
- **Límites del servidor**: los respeta el transporte del SDK (ver Context).
- **Vigilancia de peticiones**: el chunk diferido llama a `ignoreUnattributed` con el origen del DSN antes de crear el cliente. Sin eso, cada envío contaría como petición fuera de la capa de datos, generaría un aviso, y el aviso, otro envío. No hace falta en la cola: antes de que llegue el chunk no sale ningún envío.
- **Sin informes de eventos descartados** (`sendClientReports: false`). Por defecto, el cliente envía un *envelope* más cada vez que la página se oculta con eventos descartados pendientes (por muestreo, por los límites del servidor o por errores de red). En un móvil, que bloquea la pantalla a menudo, sería una petición más por bloqueo y dispositivo justo durante una avalancha. Se pierden en Sentry las estadísticas de descartes; un test lo comprueba.
- **Por qué importa con muchos dispositivos a la vez**: cuando cae un servicio del backend, todos fallan a la vez. Con el tope y la deduplicación, cada dispositivo envía unos pocos eventos, no cientos, y el resto de su red queda para las consultas.

### D6. Migas y privacidad

- **Migas**, añadidas al enviar:
  - **Navegaciones**: la cola guarda las 10 últimas de `onNavigate` en el inicial, con la ruta y sin la búsqueda.
  - **Peticiones**: las 20 últimas del registro de la capa de datos (`records()`), con su MFE, origen (red, caché, compartida…), clave, estado y duración. La URL va sin la parte de búsqueda.
- **Por qué no la integración `Breadcrumbs` del SDK**: parchea `fetch`, la consola y el DOM, pesa y mete ruido. La capa de datos ya sabe qué petición hizo cada MFE.
- **Privacidad**:
  - `dataCollection` con todo desactivado: usuario, cookies, cabeceras, cuerpos y parámetros de búsqueda. En la v11 del SDK sustituye a `sendDefaultPii`, que ya no existe; lo detectó el compilador de tipos.
  - La URL del evento va sin búsqueda: lo que una persona busca puede ser un código interno o un dato personal.
  - Sentry guarda la IP del envío salvo que el proyecto lo desactive («Prevent Storing of IP Addresses»). Es un ajuste del proyecto en Sentry, no del cliente; queda anotado en el README.

### D7. Configuración en despliegue: `/monitoring.config.js`

- **Qué lleva**: `window.__INDICAST_MONITORING__ = { dsn, environment, release, sampleRate }`. El archivo del repo lleva `dsn: ''`, así que en local no se envía nada.
- **Cómo se carga**: como `remotes.config.js`, un script clásico al final del `<body>`.
  - Rsbuild pone el bundle en el `<head>` con `defer`, y los scripts diferidos se ejecutan al terminar de analizar el HTML. Así el archivo se ejecuta antes que el código de la app.
  - El navegador lo descubre al principio y lo pide en paralelo con el bundle.
  - Con `defer` en el `<body>` se ejecutaría *después* del bundle, por orden de documento. Era la primera idea del diseño; se cambió al ver el HTML generado.
- **Por qué así**:

  | Opción | Por qué no |
  | --- | --- |
  | **Archivo por entorno, como `remotes.config.js`** (elegida) | — |
  | Variable de entorno en el build (`PUBLIC_SENTRY_DSN`) | Un build por entorno, cuando el resto de la configuración de despliegue ya se cambia sin recompilar. |
  | Dentro de `remotes.config.js` | Mezcla dos cosas en un archivo cuyo nombre solo habla de una. |

- **En E2E**: Playwright sirve otro `monitoring.config.js` con un DSN de `sentry.invalid` e intercepta los envíos. El dominio `.invalid` no existe: si algo se escapara de la intercepción, no llegaría a ninguna parte.

### D8. La capa de datos avisa hacia fuera: `onWarning`

- **Qué es**: una opción nueva del cliente de datos, `onWarning(warning)`. Se llama con cada duplicado (el mismo objeto que guarda `warnings()`) y con cada petición fuera de la capa de datos (URL, sin claves ni MFEs). Las URLs excluidas con `ignoreUnattributed` no avisan.
- **Por qué una opción y no una suscripción**: la crea el shell una vez, en el mismo sitio donde crea la cola. Una suscripción necesitaría más código en el inicial para nada.
- **Las peticiones sin atribuir no entran en `warnings()`**: ya están en `records()` con origen `unattributed`. Cambiar `warnings()` rompería su contrato con el diagnóstico.

### D9. Solo el shell inicializa la monitorización

- **`check:shared`** busca también `__SENTRY__`, el objeto global del SDK, en el código de cada remote. Se eligió esa marca porque sobrevive a la minificación (comprobado en el build de prueba). `sentry.javascript.browser` no sobrevive.
- **Qué aporta**: un remote que empaquete su propio SDK lo haría descargar dos veces y crearía un segundo cliente con su propia configuración. Es lo que prohíbe `AGENTS.md`.

### D10. Coste y parada

- **Inicial: parada en 700 B gzip** para la cola, las escuchas, la configuración, la integración con el `RemoteBoundary`, `onWarning` y la carga diferida. Si se supera, se para y se revisa qué pasa al diferido antes de seguir.
- **`lazy-monitoring`: budget propio de 20 KB gzip** en `.size-limit.json`. Se propuso en 24 KB, con los 21.315 B del cliente mínimo medido aparte. Mide 19.167 B, y la revisión de peso pidió ajustarlo: con 24 KB cabrían en silencio las integraciones globales (19.872 B) o una versión menor que creciera.
- **Marcas de build del SDK**, en `source.define` del shell: `__SENTRY_DEBUG__`, `__SENTRY_TRACING__` y `__SENTRY_BROWSER_BUNDLE__` a `false`. No cambian el comportamiento: sin `tracesSampleRate` no hay trazas, y el build npm no es el del CDN. Comprobadas en el código de `@sentry/core` y `@sentry/browser` 11.28.0.
- **Sin `dispose` en la cola**: la cola vive lo que la página. Lo usaban solo los tests y costaba 38 B en el arranque de todos los dispositivos.
- **Dependencia nueva**: `@sentry/browser` 11.28.0, solo en el shell y solo en el chunk diferido.

### D11. Cómo se prueba

- **Unitarios de la cola**, con un `load` falso:
  - lo de antes de cargar se envía al llegar;
  - sin DSN no se carga nada;
  - el tope de 10 y la deduplicación;
  - la espera a la conexión;
  - los avisos de la capa de datos y la exclusión del origen del DSN.
- **Unitarios del chunk diferido**, con el SDK de verdad y un transporte que captura los *envelopes*:
  - la atribución por la pila;
  - las migas sin búsquedas;
  - sin datos personales.
- **Capa de datos**: `onWarning` con un `observeResources` falso.
- **E2E** (Playwright, perfil Pixel 7):
  - un remote que devuelve 500 llega con su nombre;
  - un chunk diferido abortado llega como aviso;
  - una sesión sin errores no descarga `lazy-monitoring`.
- **CI**: `check:shared` y el budget de `lazy-monitoring`.

## Risks / Trade-offs

- **[Un envío que falla, ya cargado el SDK, se pierde]** → Los errores sin conexión esperan antes de cargar. El transporte sin conexión con IndexedDB queda fuera de alcance.
- **[Un error que cierra la página antes de que llegue el SDK se pierde]** → Aceptado (D2). La alternativa es descargar el SDK en cada arranque.
- **[Pilas minificadas sin *source maps* en Sentry]** → El evento trae el MFE, las migas y el `componentStack`. Subir los *source maps* necesita un token de la organización: se haría en CI, con `rsbuild` generando mapas ocultos y la CLI de Sentry subiéndolos. Fuera de alcance.
- **[El tope de 10 esconde errores distintos tras una avalancha]** → En una avalancha, los 10 primeros bastan para ver la causa. El tope evita agotar la cuota cuando fallan muchos dispositivos a la vez.
- **[`check:shared` busca una marca de texto]** → Si el SDK cambia su objeto global, la marca deja de servir. El test del script fija la marca, y `pnpm size` vería además el salto de peso en el remote.
- **[El margen del shell se estrecha]** → Parada de 700 B (D10). `add-insight-pages` tiene que cargar sus páginas como remote o como chunk diferido.
- **[Todos los dispositivos descargan el SDK a la vez cuando cae un servicio]** → En una avalancha, cada dispositivo sin el chunk en caché descarga sus 19 KB a la vez por la misma red: unos 1,9 MB para 100 dispositivos. Ocurre una vez por despliegue y dispositivo, porque el archivo lleva *hash* y se queda en la caché. Aceptado: un cliente propio más ligero se notaría justo en ese momento, pero no está medido, y habría que mantener el formato de los *envelopes*, el parser de pilas y los límites del servidor.
- **[`monitoring.config.js` es otro script síncrono en cada arranque]** → 323 B gzip y una petición que, si se cuelga con una red poco fiable, retrasa el arranque. `remotes.config.js` tiene el mismo riesgo. Se mantienen separados (D7) para que cada uno se genere por su lado; en despliegue deben servirse con caché corta y desde el mismo origen que el shell.

## Mediciones

Medido el 2026-12-21 con `pnpm size` (gzip, 1 KB = 1024 B) sobre el build de producción.

| Pieza | Medido |
| --- | --- |
| **Shell inicial, total** | **+565 B** (80.813 → 81.378 B); margen de 542 B |
| Antes de la revisión de peso | +615 B (81.428 B) |
| `lazy-monitoring`, cliente mínimo | 20.725 B |
| … con `__SENTRY_DEBUG__: false` | 19.321 B |
| … y con `__SENTRY_TRACING__` y `__SENTRY_BROWSER_BUNDLE__: false` y `sendClientReports: false` | **19.167 B** de 20 KB |

- **Reparto del inicial**: repitiendo el build sin la cola en el arranque (80.864 B), la cola costaba unos +564 B y `onWarning` con el `RemoteBoundary` unos +51 B. La revisión de peso, con otra variante del arranque, lo midió en +535 y +80 B: el total cuadra y el reparto depende de la variante.
- **Revisión de peso**: quitar `dispose` y pasar los avisos tal cual (el chunk diferido decide el MFE) ahorró 49 B en el inicial. Las dos marcas nuevas, 154 B en el diferido.
- **Descartado: quitar el comentario `/*! __SENTRY_SDK_SOURCE__ */`** que el minificador extrae como licencia (−47 B según la revisión). La opción de Rsbuild que lo quitaría (`output.legalComments`) se aplica a todas las licencias del build, también a las de verdad.
- **El SDK salió primero en un chunk de proveedores** (`r.*.js`, 20.955 B). Ese chunk también es diferido, pero el budget lo contaba como inicial: el shell midió 102.497 B.
  - Lo hizo el grupo de proveedores por defecto de Rspack, que saca `node_modules` de los chunks asíncronos.
  - Un `cacheGroup` con el nombre `lazy-monitoring` lo devuelve a su chunk.
- **La parada de 700 B saltó**: la primera versión creció +730 B.
  - Excluir el origen del DSN de la vigilancia de peticiones pasó al chunk diferido. Solo hace falta cuando el SDK envía, y eso no ocurre antes de que llegue.
  - Los avisos de piezas perdidas se acortaron al nombre del chunk.
  - Resultado: +615 B.
- **`__SENTRY_DEBUG__: false`** (definido en el build del shell) quita los avisos por consola y las validaciones del SDK: −1.404 B. La marca existe en `@sentry/core` y `@sentry/browser` 11.28.0 (comprobado en su código).
- **Envío real interceptado**: los tres E2E reciben *envelopes* del SDK de verdad, con el build de producción. Que cada test detecta su fallo se comprobó rompiendo el código a propósito: el informe del `RemoteBoundary`, el aviso de las piezas perdidas y la carga en el arranque.
