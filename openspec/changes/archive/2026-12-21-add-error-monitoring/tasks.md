# Tasks

Cada escenario se implementa con el test primero, con el título exacto del escenario. Aprobación delegada (ver `docs/IA.md`). Antes de marcar una tarea: lint, typecheck, tests y `pnpm size`.

## 1. Capa de datos (`packages/data`)

- [x] 1.1 Opción `onWarning` (D8): «La capa de datos avisa de cada petición duplicada y de cada petición fuera de ella». Unitario con un `observeResources` falso: duplicado con claves y MFEs, petición sin atribuir con su URL, y nada para una URL excluida con `ignoreUnattributed`.

## 2. Cola de errores (`apps/shell/src/monitoring`, chunk inicial)

- [x] 2.1 Cola con `load` inyectado (D2): «Un error de antes de que llegue el código de envío se envía al llegar» y «Sin destino configurado no se envía nada». Unitarios con `window` como fuente de `error` y `unhandledrejection`.
- [x] 2.2 Límites (D5): «Una avalancha de errores envía como mucho 10 eventos» y «Sin conexión, los errores esperan a que vuelva». Unitarios con eventos `online` falsos y deduplicación del mismo error seguido.
- [x] 2.3 Avisos y vigilancia (D5, D8): «Una petición duplicada se envía como aviso con los MFEs que la lanzaron» y «Los envíos de la monitorización no cuentan como peticiones fuera de la capa de datos». Unitarios con el cliente de datos real y un `observeResources` falso.
- [x] 2.4 Navegaciones para las migas (D6, trabajo habilitante): la cola guarda las 10 últimas de `onNavigate`, sin búsqueda. Unitario.

## 3. Envío (`apps/shell/src/monitoring`, chunk `lazy-monitoring`)

- [x] 3.1 Instalar `@sentry/browser` 11.28.0 en el shell y crear el cliente mínimo (D1): transporte `fetch`, parser de pilas y errores enlazados; `dataCollection` sin nada de la persona, `sampleRate`, entorno y versión de la configuración (trabajo habilitante).
- [x] 3.2 Atribución (D4): «Un error global se atribuye al remote que sirve su código». Unitario con el SDK real y un transporte que captura los *envelopes*: marcos de un remote bajo un marco del shell y pila sin marcos de remotes.
- [x] 3.3 Migas y privacidad (D6): «Un evento lleva las navegaciones y peticiones previas, sin búsquedas». Unitario con el SDK real: navegaciones y registros de la capa de datos como migas, URLs sin búsqueda y sin usuario.

## 4. Integración en el shell

- [x] 4.1 `/monitoring.config.js` con `dsn: ''`, cargado con un script clásico al final del `<body>`, antes de que se ejecute el bundle, y su tipo en `global.d.ts` (D7, trabajo habilitante).
- [x] 4.2 `bootstrap.tsx` crea la cola antes del primer render, pasa `onWarning` al cliente de datos y envía como aviso los chunks diferidos que no llegan (D3). `RemoteBoundary` informa del error con el nombre del remote y el `componentStack`. Unitario del `RemoteBoundary` con una cola espía.
- [x] 4.3 Budgets (D10): entrada `lazy-monitoring` de 20 KB (24 KB en la propuesta; se ajustó tras la revisión de peso) en `.size-limit.json` y marca `__SENTRY__` en `check:shared` (D9). Escenarios de CI: «El SDK de monitorización cabe en su budget y no cuenta en el inicial del shell» y «Ningún remote empaqueta el SDK de monitorización», con su comentario `# @scenario:` en el workflow y un test del script.
- [x] 4.4 Medir el inicial contra la parada de 700 B (D10) y rellenar «Mediciones».

## 5. E2E

- [x] 5.1 `e2e/error-monitoring.spec.ts` con un `monitoring.config.js` servido por Playwright (DSN de `sentry.invalid`) y los envíos interceptados: «Un remote que falla se envía con su nombre», «Un chunk diferido que no llega se envía como aviso» y «Sin errores no se descarga el código de monitorización».

## 6. Documentación, revisiones y cierre

- [x] 6.1 README: sección de monitorización (qué se recoge, cuándo se descarga, atribución, límites, privacidad, configuración en despliegue y el ajuste de IP del proyecto en Sentry) y estado. `docs/IA.md`: errores de la IA detectados.
- [x] 6.2 Revisión de `bundle-reviewer` sobre el diff, porque añade una dependencia. Aplicar o documentar cada hallazgo y anotarlo en `docs/IA.md`. El `a11y-reviewer` no aplica: el cambio no toca la interfaz. El aviso del área del remote no cambia y lo siguen cubriendo sus tests.
- [x] 6.3 CI completo en local en verde: lint, typecheck, test, `spec:validate`, `spec:coverage --change add-error-monitoring`, knip, build, `pnpm size`, `check:shared` y e2e.
