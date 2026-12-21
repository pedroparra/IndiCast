# Proposal

## Why

Hoy, un error en un dispositivo solo se ve en ese dispositivo: si un remote llega roto tras un despliegue o una vista falla con una red inestable, el equipo se entera cuando alguien lo cuenta. Con microfrontends que se despliegan por separado, además hay que saber **qué** MFE falló para volver atrás solo ese.

El equipo trabaja con Sentry (`docs/enunciado.md`, «Observabilidad con Sentry»), pero su SDK no cabe en el arranque. Medido con el Rspack del repo, `@sentry/browser` 11.28.0 pesa 30.294 B gzip con `init()` y sus integraciones por defecto, y 21.315 B con un cliente mínimo. Al shell le quedan 1.107 B de margen.

## What Changes

- **Una cola de errores en el chunk inicial** (parada en 700 B gzip), activa desde el arranque. Recoge:
  - los errores globales (`error` y `unhandledrejection`);
  - los errores que React 19 no captura en ningún límite, que llegan como `error` global (el diseño explica por qué no se usan `onCaughtError` ni `onUncaughtError`, D3);
  - el error de cada remote que cae en su área, con el nombre del remote;
  - los chunks diferidos que no llegan (predicción y design system);
  - los avisos de la capa de datos: peticiones duplicadas (con los MFEs implicados) y peticiones fuera de la capa de datos.
- **El SDK de Sentry se descarga solo cuando hay algo que enviar**, y solo con conexión: un chunk `lazy-monitoring` con budget propio. Una sesión sin errores no descarga nada.
- **Atribución a cada MFE.** Cada evento lleva la etiqueta `mfe`:
  - el remote que falló, si se sabe;
  - en un error global, el remote que sirve el marco más reciente de la pila que sea de un remote;
  - si no, `shell`.
- **Migas para reconstruir lo que pasó**: las últimas navegaciones y las últimas peticiones de la capa de datos, con su MFE, origen, estado y duración. Sin la búsqueda de la URL.
- **Límites pensados para muchos dispositivos que fallan a la vez**:
  - como mucho 10 eventos por carga de página;
  - sin repetir el mismo error seguido;
  - muestreo configurable;
  - el SDK respeta los límites que pide el servidor (`429`, `Retry-After` y `X-Sentry-Rate-Limits`).
- **Configuración en despliegue**: `/monitoring.config.js`, con DSN, entorno, versión y muestreo, como ya se hace con `/remotes.config.js`. Sin DSN no se descarga ni se envía nada.
- **Privacidad**: sin datos personales (`dataCollection` del SDK con todo desactivado, sin usuario) y sin la búsqueda en ninguna URL.
- **`check:shared` vigila también el SDK de Sentry**: ningún remote puede empaquetarlo.
- **Nueva dependencia de runtime: `@sentry/browser` 11.28.0**, solo en el chunk diferido:
  - 21.315 B gzip medidos con el cliente mínimo, 0 B en el inicial;
  - alternativas consideradas: `init()` por defecto (30.294 B), `@sentry/react` (innecesario con los hooks de error de React 19) y un cliente propio del protocolo (no medido; ver D1).

## Capabilities

### New Capabilities

- `error-monitoring`: qué errores se recogen desde el arranque y cuándo se descarga el SDK; atribución a cada MFE, migas, límites de envío, privacidad y configuración en despliegue.

### Modified Capabilities

- `data-access`: la capa de datos avisa hacia fuera de cada petición duplicada y de cada petición que sale fuera de ella, para que la monitorización las envíe.
- `performance-budget`: el SDK de monitorización tiene budget propio como pieza diferida y no cuenta en el inicial del shell.

## Fuera de alcance

- Subir los *source maps* a Sentry: necesita un token de la organización. El diseño dice cómo se haría.
- Trazas de rendimiento, Session Replay, formulario de *feedback* y sesiones (*release health*).
- Transporte sin conexión con IndexedDB. Los errores esperan a la conexión antes de cargar el SDK. Una vez cargado, un envío que falla se pierde (riesgo anotado).
- Una versión por MFE en cada evento: el evento lleva la versión del shell y el MFE como etiqueta.
- Identificador de usuario o de dispositivo.
- Una API para que un MFE informe de errores que él mismo controla.

## Impact

- `apps/shell`:
  - cola de errores y su conexión en `bootstrap.tsx`;
  - `RemoteArea` informa del error de cada remote;
  - nuevo `src/monitoring/` (inicial y diferido);
  - `public/monitoring.config.js` e `index.html`;
  - dependencia `@sentry/browser`.
- `packages/data`: opción `onWarning` en el cliente.
- `packages/config` y `scripts/check-remote-shared.ts`: marca del SDK de Sentry.
- `.size-limit.json`: budget del chunk `lazy-monitoring`.
- `e2e/error-monitoring.spec.ts`: envío interceptado con Playwright, sin salir a Internet.
- Documentación: README, `docs/IA.md`.
