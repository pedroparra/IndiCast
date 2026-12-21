# Proposal

## Why

IndiCast arranca de cero y tiene que demostrar desde el primer commit tres garantías: microfrontends que no se rompen entre sí, un bundle vigilado y un proceso en el que la IA propone pero las máquinas verifican. Si la base no las fija antes de escribir vistas, cada cambio posterior las irá erosionando.

Además, la primera impresión de quien lo evalúe es clonar e instalar: la base tiene que instalar con `--frozen-lockfile`, compilar y pasar CI a la primera, sin forzar peer dependencies.

## What Changes

- Monorepo con pnpm workspaces y Turborepo; Node 24 y pnpm fijados.
- TypeScript 6 estricto con configuración compartida.
- **Walking skeleton de microfrontends**: un shell (host) y un remote de prueba con Rsbuild 2 y el contenedor de Module Federation 1.0 que trae Rspack (MF 2.0 se midió y se descartó por peso; ver `design.md`, D2). Comparten React como singleton y el shell muestra un fallback si el remote no carga. Sirve para validar la integración más arriesgada antes de construir nada encima.
- Lint con ESLint (typescript-eslint y react-hooks v7, que incluye las reglas del React Compiler) y reglas de arquitectura: prohibido `fetch` directo fuera de `packages/data` y prohibidas las librerías pesadas con alternativa nativa. Formato con Prettier.
- Vitest 5 como runner de tests en todo el monorepo.
- Smoke tests E2E con Playwright del walking skeleton: shell y remote reales en un navegador (un Android emulado, sobre el build de producción), para verificar la carga en tiempo de ejecución, la instancia compartida de React y el fallback.
- **Budgets de bundle** por app con size-limit; CI falla si se superan. Informe de Rsdoctor como artefacto de CI.
- knip para detectar dependencias, exports y archivos sin usar.
- Hooks de git con lefthook.
- GitHub Actions con caché de Turbo: lint, typecheck, tests, build, budgets, `openspec validate --strict` y **trazabilidad escenario ↔ test**.
- OpenSpec fijado como devDependency (2.4.1) con telemetría desactivada.
- Configuración de Claude Code versionada: hooks que comprueban cada edición y subagentes revisores de bundle y accesibilidad.
- README con instrucciones y `docs/IA.md` como registro honesto del uso de IA.

## Capabilities

### New Capabilities

- `micro-frontend-runtime`: cómo el shell descubre, carga y aísla los remotes; qué dependencias se comparten como singleton y qué ve el usuario si un remote falla.
- `performance-budget`: límites de tamaño por app y paquete, librerías vetadas por peso y el informe de bundle que acompaña cada build.
- `delivery-pipeline`: las comprobaciones que bloquean un cambio (en local y en CI), las reglas de arquitectura que vigila el lint y la trazabilidad entre escenarios de las specs y tests.

### Modified Capabilities

Ninguna: no hay specs previas.

## Impact

- **Código nuevo**: `apps/shell`, `apps/mf-hello` (remote de prueba, se retirará cuando exista el primer MFE real), `packages/config` (tsconfig, ESLint, config compartida de MF y budgets), `packages/shell-api` (contrato entre el shell y los MFEs), `scripts/spec-coverage.ts`, `.github/workflows/ci.yml`, `.claude/` (settings, agentes).
- **Dependencias de runtime** (las únicas que llegan al navegador):
  - `react` + `react-dom` 19: ~60 KB gzip, cargados **una sola vez** y compartidos por todos los MFEs. Alternativa considerada: Preact con `preact/compat` (~4 KB). Descartada porque el equipo usa React, el React Compiler y las APIs de React 19 no tienen equivalente garantizado, y compartido como singleton se paga una vez.
  - Contenedor de Module Federation 1.0 (incluido en Rspack) + cargador propio: +3,7 KB gzip en el shell y 4,3 KB de `remoteEntry.js` por remote, medidos el 2026-12-21. Alternativas medidas o consideradas:
    - Module Federation 2.0: +35,6 KB en el shell y 34,5 KB por remote (14,4 KB si el host presta el runtime). Descartado porque el shell no cabría en 80 KB.
    - Import maps + ES modules nativos: 0 KB de runtime, pero sin negociación de versiones, y React solo publica CommonJS.
- **Dependencias de desarrollo**: no llegan al bundle; se listan en `design.md`.

## Fuera de alcance

- Design system de Web Components (dirección visual C ya elegida): cambio `add-design-system`.
- Capa de datos (deduplicación, caché de 24 h, inspector de peticiones): cambio `add-data-layer`.
- Vistas del enunciado (catálogo, detalle de podcast, detalle de episodio) y mini-reproductor.
- Sentry y observabilidad.
- Suite E2E completa de las vistas, Lighthouse CI y modo offline/PWA.
- Despliegue y entornos de preview.
