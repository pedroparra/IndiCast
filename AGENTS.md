# AGENTS.md

Instrucciones para cualquier agente de IA que trabaje en este repo (Claude Code, Cursor, Copilot, Codex…). Las personas también deberían leerlo.

## Qué es esto

IndiCast: la prueba técnica "Podcaster" (top 100 de podcasts de iTunes, detalle de podcast, detalle de episodio, caché de 24 h). Tiene que ir bien en un móvil modesto con pantalla de 360 px y red lenta o inestable, también en escritorio, y con muchos usuarios a la vez sin multiplicar la carga del backend.

Tres preocupaciones guían cada decisión:

1. **Microfrontends.** Un shell carga remotes en tiempo de ejecución; ningún remote puede romper a los demás.
2. **Peso del bundle.** Es una restricción de primer nivel, no una optimización posterior.
3. **Peticiones duplicadas.** No deben ocurrir y, si ocurren, hay que poder ver quién las lanzó.

El enunciado de partida está en [`docs/enunciado.md`](docs/enunciado.md).

## Cómo se trabaja: OpenSpec

Nada se implementa sin un cambio aprobado.

1. `/openspec-propose <nombre>` → crea `openspec/changes/<nombre>/` con `proposal.md`, specs (deltas), `design.md` y `tasks.md`.
2. **Una persona revisa y aprueba** la propuesta antes de escribir código.
3. `/openspec-apply-change` → se implementa tarea a tarea.
4. `/openspec-archive-change` → las specs de `openspec/specs/` quedan actualizadas.

Las specs son contratos: cada `#### Scenario:` tiene al menos un test o check de CI con **el mismo título**. CI falla si falta alguno.

## Reglas de oro

- **Antes de añadir una dependencia de runtime**, indica su coste en KB gzip y qué alternativa más ligera (API nativa, librería pequeña, código propio) has considerado. Si no está justificado en el `design.md` del cambio, no entra.
- **Prohibido `fetch` directo fuera de `packages/data`.** Toda petición pasa por la capa de datos, que deduplica, cachea y atribuye cada petición a su MFE.
- **Prohibidas** las librerías pesadas con alternativa nativa: `moment`, `lodash` (completo), `axios`, `date-fns` (usa `Intl`), `zod` clásico (usa `valibot`).
- **Ningún MFE inicializa Sentry ni crea su propia caché de datos**: lo hace el shell una sola vez.
- **Test primero**: el test que falla se escribe antes que la implementación.
- **Accesibilidad**: HTML semántico, objetivos táctiles de 44 px como mínimo, contraste AA y navegación completa con teclado (también físico, y con ráfagas de teclas terminadas en Intro, como un código pegado o un dispositivo que teclea).
- **Idioma**: código e identificadores en inglés; documentación, specs y textos de la interfaz en español (es-ES). Algunos términos técnicos se escriben en inglés también en la documentación: bundle, chunk, shell, host, remote, prefetch, budget, scroll, viewport, grid y container queries («el remote `mf-catalog`», «el budget de 80 KB»). Los textos de la interfaz siguen en español.
- **No inventes**: si un dato, versión o API no está verificado, dilo.

## Definición de hecho

Una tarea está hecha cuando pasan lint, typecheck, tests y budgets de tamaño, y el escenario que cubre tiene su test. Si la IA se equivocó y un test, check o revisión lo detectó, se anota en [`docs/IA.md`](docs/IA.md).

## Comandos

Ejecuta estos antes de dar una tarea por hecha. El detalle y cómo probar la app en local están en el [README](README.md#comandos).

```sh
pnpm lint            # ESLint type-aware + reglas de arquitectura
pnpm typecheck       # TypeScript estricto en todo el monorepo
pnpm test            # Vitest
pnpm size            # budgets gzip: shell ≤ 80 KB, remotes ≤ 10 KB, design system ≤ 5 KB, CSS ≤ 4 KB
pnpm knip            # dependencias, exports y archivos sin usar
pnpm e2e             # smoke tests de Playwright sobre el build de producción
pnpm check:shared    # ningún remote empaqueta React, shell-api ni el design system
pnpm spec:validate   # openspec validate --all --strict
pnpm spec:coverage --change <nombre>   # escenarios del cambio sin test
```

Para ver la app: `pnpm dev` (desarrollo) o `pnpm preview` (producción), en <http://localhost:3000>.

Los errores de la IA que detecte un test, un check o una revisión se anotan en [`docs/IA.md`](docs/IA.md).
