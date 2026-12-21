# Design

## Context

Repo vacío; motivación en `proposal.md`. Restricciones que condicionan el enfoque:

- **Dispositivo objetivo**: móviles Android con Chrome/WebView actualizado y CPU modesta. Se compila para navegadores modernos, sin polyfills.
- **Herramientas verificadas el 2026-12-21**: Node 24.14, pnpm 11.4, Rsbuild 2.3 (con Rspack 2.3, que incluye el contenedor de Module Federation 1.0), React 19.3, TypeScript 6.0.3, typescript-eslint 8.76, ESLint 10, Vitest 5.1, Playwright 1.66, size-limit 14.3, knip 6, lefthook 2.3, Turborepo 2.11, OpenSpec 2.4.1.
- La instalación no puede depender de `--legacy-peer-deps` ni de resoluciones forzadas: todas las versiones deben ser compatibles entre sí.

## Goals / Non-Goals

**Goals:**

- Un walking skeleton que recorra de punta a punta lo arriesgado: shell + remote reales, dependencias compartidas, fallback, budgets medidos y CI en verde.
- Que cada garantía de las specs sea un test o un paso de CI con nombre, no una convención.
- Feedback rápido para personas y agentes: comprobaciones en cada edición (agente), en cada commit (hooks) y en cada PR (CI).

**Non-Goals:**

- Elegir el router: el skeleton monta el remote en la ruta raíz sin router. La elección (wouter, ~2 KB) se decide en el cambio de vistas.
- Estilos: el skeleton no lleva CSS propio más allá de lo mínimo para el aviso de fallo.

## Decisions

### D1. Monorepo con pnpm workspaces + Turborepo

```
apps/shell        host: layout, carga de remotes, avisos de fallo
apps/mf-hello     remote de prueba (se retira con el primer MFE real)
packages/config   tsconfig base, config de ESLint, lista de librerías vetadas
packages/shell-api contrato shell ↔ MFEs: contexto de React y tipos (compartido como singleton)
scripts/          spec-coverage.ts, check-remote-shared.ts
e2e/              smoke tests de Playwright
```

- **Por qué**: pnpm es estricto con las dependencias fantasma y rápido; Turborepo da grafo de tareas y caché local y en CI con casi nada de configuración.
- **Alternativas**: Nx (más potente, pero mucha más configuración y acoplamiento a sus plugins); npm workspaces (sin grafo ni caché); un repo por MFE (más fiel a una organización grande, excesivo para una prueba). Para el caso multi-repo, se documenta cómo encajarían los *Stores* de OpenSpec.

### D2. Rsbuild 2 + contenedor de Module Federation 1.0

- **Medición que decidió** (2026-12-21, JS inicial en gzip, sondas mínimas iguales salvo la federación):

  | | Host | Lo que descarga cada remote |
  |---|---|---|
  | Sin federación | 68,5 KB | — |
  | MF 2.0 (`@module-federation/rsbuild-plugin` 2.9) | 104,1 KB (+35,6 KB) | 34,5 KB (14,4 KB si el host presta el runtime) |
  | MF 1.0 (`ModuleFederationPluginV1` de Rspack 2.3) | 72,2 KB (+3,7 KB) | 4,6 KB (`remoteEntry.js` 4,3 + chunk expuesto 0,3) |

  Con MF 2.0 el shell no cabía en su budget de 80 KB. Una persona eligió MF 1.0 a la vista de estas cifras. Antes se comprobó en Chromium que MF 1.0 monta el remote, comparte React y el contexto del shell y no da errores.
- **Descubrimiento de remotes en runtime**: el shell lee `window.__INDICAST_REMOTES__` desde `/remotes.config.js`, un archivo estático que se genera en despliegue y asigna a cada remote la URL de su `remoteEntry.js`. Cambiar la URL de un remote solo cambia ese archivo, nunca el build del shell. Se usa un `<script>` en lugar de `fetch` para no abrir una excepción a la regla «sin `fetch` fuera de la capa de datos».
- **Cargador propio** (un módulo pequeño con tests): inyecta el `<script>` del `remoteEntry.js`, inicializa el *share scope* (`__webpack_init_sharing__` y `container.init`) y obtiene el módulo expuesto con `container.get`. Es la API de contenedores dinámicos de webpack 5, que Rspack implementa.
- **Compartidos**: `react`, `react/jsx-runtime`, `react-dom` y `@indicast/shell-api` como `singleton`, con `requiredVersion: ^19` para React. Los remotes los declaran con `import: false`: no empaquetan copia propia y, si el host no los provee, fallan en alto. `shell-api` es el contrato entre shell y MFEs: un contexto de React con lo que el shell ofrece (de momento, el nombre de la app) y sus tipos. Es lo que permite verificar que el contexto del shell llega al remote. El shell arranca con un límite asíncrono (`index.ts` → `import('./bootstrap')`) para que la negociación de compartidos ocurra antes de evaluar React.
- **Fallback**: cada área de remote se envuelve en un *error boundary* propio con `Suspense`. Un fallo de descarga o de render muestra el aviso con «Reintentar». Reintentar retira el `<script>` que falló y lo vuelve a inyectar con un parámetro *cache-busting*, sin recargar la página.
- **Qué se pierde frente a MF 2.0**: el manifiesto (`mf-manifest.json`) y el preload basado en él, los plugins de runtime, las devtools y la generación de tipos de los remotes. El skeleton no los necesita. Si un cambio futuro los necesita, reabre esta decisión con su coste medido.
- **Alternativas**:
  - Module Federation 2.0: descartado por peso (ver la tabla).
  - Vite 8 + `@module-federation/vite`: muy buena experiencia de desarrollo, pero el plugin de MF es comunitario, su modo desarrollo se comporta distinto del de producción y arrastra el runtime de MF 2.0.
  - Import maps + ES modules nativos: 0 KB de runtime, pero sin negociación de versiones de compartidos. Además, React 19 solo publica CommonJS: habría que generar y servir copias ESM propias.
  - single-spa: añade una capa de orquestación y no resuelve por sí solo la compartición de dependencias.

### D3. TypeScript 6.0 estricto

- `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `moduleResolution: bundler`.
- **TypeScript 7 (compilador nativo) evaluado y descartado por ahora**: typescript-eslint 8.76 declara `typescript <6.1.0` como peer. Adoptarlo obligaría a renunciar al lint con tipos o a forzar peers. Se reevalúa cuando typescript-eslint lo soporte.

### D4. Lint y formato: ESLint 10 + Prettier

- typescript-eslint con reglas *type-aware* y `eslint-plugin-react-hooks` 7, que incluye las reglas del React Compiler.
- `no-restricted-globals` y `no-restricted-properties` para `fetch` y `XMLHttpRequest`, con una excepción solo para `packages/data/**`.
- `no-restricted-imports` con la lista de vetadas en `packages/config`, cada una con su alternativa en el mensaje: `moment`, `lodash`, `axios`, `date-fns` → `Intl`, `zod` → `valibot`.
- **Alternativas**: Biome 2 y oxlint son mucho más rápidos, pero no tienen las reglas del React Compiler ni la misma cobertura *type-aware*. En un repo de este tamaño ESLint no es un cuello de botella; si lo fuera, oxlint entraría como primera pasada.

### D5. Tests: Vitest 5 + Playwright

- **Vitest** con un *project* por paquete y jsdom para el skeleton. El modo navegador llegará con el design system.
- **Playwright** solo para los smoke tests del skeleton: arranca la previsualización de producción del shell y del remote y comprueba carga, instancia compartida y fallback. Los fallos de red se simulan interceptando la petición del `remoteEntry.js` del remote.
- **Alternativa**: Jest, más lento y con fricción con ESM.

### D6. Budgets, duplicados e informe

- **size-limit** con `@size-limit/file` sobre los assets de `dist`, midiendo gzip:
  - shell, JS inicial: entrada + chunks compartidos de React + runtime de compartición + cargador de remotes, máximo 80 KB (la sonda mínima de D2 mide 72,2 KB);
  - remote: `remoteEntry.js` + chunks de sus módulos expuestos, es decir, lo que el host descarga de verdad, sin compartidos, máximo 10 KB (la sonda de D2 mide 4,6 KB).
- **Paquetes duplicados**: un plugin propio de Rspack (`packages/config/duplicate-packages.js`, unas 30 líneas, sin dependencias) que hace fallar el build en local y en CI e indica el paquete, sus versiones y dónde está cada copia. Rsdoctor 1.6.5 también detecta duplicados con su regla `duplicate-package`, pero añade sus errores de lint como avisos (`compilation.warnings`): informa, no bloquea. Se comprobó leyendo su código al aplicar el cambio.
- **Informe de bundle**: con `BUNDLE_REPORT=1`, Rsdoctor genera su informe estático (`dist/rsdoctor-report.html`), que CI sube como artefacto.
- **Remote sin compartidos**: `scripts/check-remote-shared.ts` revisa la salida del remote y falla si encuentra código de React empaquetado.
- **Alternativas**: bundlesize (sin mantenimiento); confiar en los avisos del bundler (no bloquean nada).

### D7. Código sin usar: knip 6

- Configuración por workspace.
- **Alternativa**: depcheck, que solo mira dependencias, no exports ni archivos.

### D8. Hooks de git: lefthook

- **pre-commit**: ESLint `--fix` y Prettier sobre los archivos *staged*.
- **pre-push**: typecheck y tests de lo afectado con `turbo --affected`.
- **Alternativa**: husky + lint-staged. Funcionan igual, pero son dos paquetes y más configuración.

### D9. CI: GitHub Actions

- Un workflow con caché de pnpm y de Turbo: `turbo run lint typecheck test build`, después size-limit, Rsdoctor, `check-remote-shared`, knip, `openspec validate --strict`, `spec-coverage` y los smoke tests de Playwright.
- Los pasos que verifican un escenario llevan un comentario `# @scenario: <título exacto>`.
- `concurrency` cancela ejecuciones obsoletas del mismo PR.

### D10. Trazabilidad escenario ↔ test

- `scripts/spec-coverage.ts`, sin dependencias: Node 24 ejecuta TypeScript directamente quitando los tipos.
- Extrae los `#### Scenario:` de `openspec/specs/**/spec.md`, o de `openspec/changes/<nombre>/specs/**` con `--change <nombre>`.
- Busca cada título literal en los nombres de los tests (`*.test.ts(x)`, `e2e/**/*.spec.ts`) y en las anotaciones `@scenario:` de `.github/workflows/*.yml`.
- Falla si hay títulos duplicados o escenarios sin cubrir.
- **Alternativas**: etiquetas con IDs (`@REQ-012`), más robustas ante cambios de redacción pero ilegibles; herramientas BDD tipo Cucumber, que suponen otro runtime y otra sintaxis para algo que un script de 100 líneas resuelve.

### D11. OpenSpec como devDependency

- `@fission-ai/openspec` 2.4.1 fijado y scripts `spec:validate` y `spec:coverage`.
- Telemetría: CI la desactiva sola. En local se documenta `OPENSPEC_TELEMETRY=0` en el README y en `CLAUDE.md`.

### D12. Configuración de Claude Code versionada

- **`.claude/settings.json`**:
  - hook `PostToolUse` sobre `Edit|Write` que ejecuta ESLint `--fix` y Prettier solo en el archivo editado (feedback inmediato al agente);
  - *allowlist* de los scripts de pnpm del repo.
- **`.claude/agents/bundle-reviewer.md`**: revisa diffs que añaden dependencias o imports, exige la justificación en KB y ejecuta size-limit.
- **`.claude/agents/a11y-reviewer.md`**: revisa semántica, etiquetas, tamaños táctiles y contraste.
- **Alternativa**: confiar solo en CI. El agente se enteraría de los errores minutos después y en lote, en vez de al editar.

### D13. Objetivo del build: Baseline

- Browserslist `baseline widely available`, sin polyfills.
- Cubre Chrome/WebView Android actualizados y mantiene el código moderno (más pequeño). Sin un listado de dispositivos del cliente, es la opción más defendible.

### Dependencias de desarrollo que añade este cambio

Ninguna llega al navegador: `turbo`, `typescript`, `@rsbuild/core`, `@rsbuild/plugin-react`, `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `prettier`, `vitest`, `@testing-library/react`, `jsdom`, `@playwright/test`, `size-limit`, `@size-limit/file`, `@rsdoctor/rspack-plugin`, `@rspack/core` (para probar el plugin de duplicados), `knip`, `lefthook`, `@fission-ai/openspec`.

El React Compiler (`babel-plugin-react-compiler`) entra en el cambio de vistas: el skeleton no tiene componentes que merezca la pena compilar. Sus reglas de lint sí están activas desde ahora (D4).

## Risks / Trade-offs

- **[Resuelto: el runtime de MF pesaba más de lo previsto]** → La tarea 4.5 lo midió: MF 2.0 añadía 35,6 KB al host. Se reabrió D2 con las cifras y una persona eligió MF 1.0 (+3,7 KB).
- **[Rspack retira o deja sin mantenimiento el contenedor MF 1.0]** → En Rspack 2.3.7 se exporta sin avisos de obsolescencia, pero su política de soporte a largo plazo no está verificada. El cargador y la config compartida aíslan la decisión: migrar a MF 2.0 o a import maps cambia el cargador y la config de build, no el código de los remotes.
- **[Un remote fallido deja un script roto y «Reintentar» no funciona]** → El cargador retira el `<script>` fallido y lo reinyecta con *cache-busting*. Lo cubre el escenario «Reintentar vuelve a cargar el remote sin recargar la página» con un test E2E.
- **[Los budgets iniciales son una estimación]** → 80 KB partía de una estimación. La sonda mínima de D2 mide 72,2 KB, de los que React y ReactDOM son unos 67 KB, y el shell real crecerá con el layout y los avisos. Si al medir sobra margen, se baja el límite en un cambio que modifique la spec, nunca en silencio.
- **[La trazabilidad por título se rompe si se reescribe un escenario]** → Es intencionado: cambiar el contrato obliga a tocar el test. El script señala el título exacto que falta.
- **[Dispositivos con WebView antiguo fuera de Baseline]** → Pregunta abierta (ver abajo). Si hace falta, se amplía el browserslist y se mide el coste en polyfills.
- **[La E2E sobre previsualización de producción alarga CI]** → Solo smoke tests, en paralelo con el resto de jobs y con los navegadores de Playwright cacheados.

## Migration Plan

No aplica: repo nuevo. Rollback = revertir el merge del cambio.

## Open Questions

- ¿Qué versión mínima de Chrome/WebView tienen los dispositivos en los que se usará? No cambia el enfoque, solo la configuración de browserslist.
