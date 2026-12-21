# Tasks

## 1. Base del repo

- [x] 1.1 Crear `package.json` raíz (privado, `packageManager: pnpm@11.4.0`, `engines.node >=24`), `pnpm-workspace.yaml`, `turbo.json`, `.nvmrc`, `.editorconfig` y `.gitignore`. *Habilitador.* Verificar: `pnpm install --frozen-lockfile` termina sin avisos de peer dependencies.
- [x] 1.2 Crear `packages/config` con el `tsconfig` base estricto (D3). *Habilitador.* Verificar: `pnpm turbo run typecheck` pasa en un paquete vacío que lo extiende.
- [x] 1.3 Añadir `@fission-ai/openspec@2.4.1` como devDependency y el script `spec:validate`. *Habilitador.* Verificar: `pnpm spec:validate` pasa con `add-foundation`.

## 2. Trazabilidad escenario ↔ test

- [x] 2.1 Escribir primero los tests de `scripts/spec-coverage.ts` con specs y workflows de ejemplo, y comprobar que fallan: «Un escenario sin test bloquea el cambio», «Un paso de CI anotado cubre un escenario», «Comprobar la cobertura de un cambio antes de archivarlo» y títulos duplicados.
- [x] 2.2 Implementar `scripts/spec-coverage.ts` (D10) y el script `spec:coverage`. Verificar: los tests de 2.1 pasan y `pnpm spec:coverage --change add-foundation` lista los escenarios aún sin cubrir.

## 3. Lint, formato y hooks

- [x] 3.1 Escribir primero los tests con la API de ESLint y código de ejemplo, y comprobar que fallan: «Una llamada de red directa fuera de la capa de datos se rechaza» (incluido el caso permitido dentro de `packages/data`) e «Importar una librería vetada se rechaza» (el mensaje nombra la alternativa).
- [x] 3.2 Implementar en `packages/config` la config de ESLint (typescript-eslint, react-hooks 7, reglas restringidas, lista de vetadas) y Prettier (D4). Verificar: los tests de 3.1 pasan y `pnpm lint` sale limpio.
- [x] 3.3 Configurar lefthook (D8). *Habilitador.* Verificar: un commit con un error de lint se rechaza en local, con el paso documentado en el README.

## 4. Walking skeleton de microfrontends

- [x] 4.1 Crear `packages/shell-api` (contexto del shell y tipos) y `apps/mf-hello` con Rsbuild y el contenedor MF 1.0 (D2), que expone `./App`. El remote usa estado propio y lee el nombre de la app desde el contexto del shell. *Habilitador.* Verificar: `pnpm --filter @indicast/mf-hello build` genera `remoteEntry.js`.
- [x] 4.2 Escribir primero los tests unitarios del área de remote y comprobar que fallan: «Un error al renderizar un remote no tumba el shell», y que el botón «Reintentar» reinicia el área. Incluye los tests del cargador de remotes: un `remoteEntry.js` que falla se puede reintentar.
- [x] 4.3 Crear `apps/shell`: arranque asíncrono, `remotes.config.js` leído en runtime, cargador de remotes propio y área de remote con error boundary, `Suspense` y reintento (D2). Verificar: los tests de 4.2 pasan.
- [x] 4.4 Escribir los smoke tests de Playwright y hacerlos pasar contra la previsualización de producción: «El shell monta un remote disponible», «Cambiar la URL de un remote no requiere recompilar el shell», «Shell y remote comparten la misma instancia de la librería de UI», «Un remote que no responde muestra un aviso» y «Reintentar vuelve a cargar el remote sin recargar la página». Verificar: `pnpm e2e` en verde.
- [x] 4.5 Medir el runtime de Module Federation (gzip) y anotarlo en `design.md` (D2). Si supera 10 KB, parar y reabrir la decisión con una persona antes de seguir. Hecho el 2026-12-21: MF 2.0 superaba 10 KB (+35,6 KB en el host) y una persona eligió MF 1.0 (+3,7 KB). Verificar: las cifras quedan registradas en D2.

## 5. Budgets y análisis del bundle

- [x] 5.1 Escribir primero un test con un archivo de ejemplo y un límite mínimo: «Un cambio que supera el budget se rechaza» (la salida indica app, tamaño y límite).
- [x] 5.2 Configurar size-limit para el shell (80 KB) y `mf-hello` (10 KB) con el script `size` (D6). Cubre «El shell cabe en su budget inicial», «Cada remote cabe en su budget» y «Un cambio dentro del budget informa del margen». Verificar: `pnpm size` muestra tamaño y margen de cada app.
- [x] 5.3 Escribir primero el test de `scripts/check-remote-shared.ts` con una salida de remote que incluye React, implementarlo y ejecutarlo sobre el build real: «Un remote no empaqueta las dependencias compartidas». Verificar: el test pasa y el build real no da avisos.
- [x] 5.4 Bloquear los paquetes duplicados en el build (plugin propio: Rsdoctor solo los informa como aviso, ver D6) y activar en CI el informe estático de Rsdoctor: «Un paquete duplicado en el bundle se rechaza» y «Cada build de CI publica el informe de bundle». Verificar: forzar un duplicado en local hace fallar el build y el informe aparece en `dist`.
- [x] 5.5 Configurar knip por workspace (D7): «Una dependencia sin usar bloquea el cambio». Verificar: `pnpm knip` sale limpio y detecta una dependencia añadida a propósito.

## 6. CI

- [x] 6.1 Crear `.github/workflows/ci.yml` (D9) con caché de pnpm, Turbo y Playwright, y las anotaciones `# @scenario:`: «Un error de tipos bloquea el cambio», «Una spec mal formada bloquea el cambio» y los escenarios de budgets, duplicados, informe, remote sin compartidos y dependencias sin usar. Verificar: `actionlint` sin errores y cada comando del workflow pasa en local. La ejecución real en GitHub queda para cuando el repo se publique.
- [x] 6.2 Verificar: `pnpm spec:coverage --change add-foundation` no informa de ningún escenario sin cubrir.

## 7. Configuración de Claude Code y documentación

- [x] 7.1 Crear `.claude/settings.json` con el hook `PostToolUse` (ESLint `--fix` + Prettier sobre el archivo editado) y la *allowlist* de scripts del repo (D12). *Habilitador.* Verificar: editar un archivo con un error autocorregible lo deja corregido.
- [x] 7.2 Crear los subagentes `.claude/agents/bundle-reviewer.md` y `.claude/agents/a11y-reviewer.md`. *Habilitador.* Verificar: lanzar `bundle-reviewer` sobre un diff que añade una dependencia pide su coste en KB, con el resultado anotado en `docs/IA.md`.
- [x] 7.3 Escribir el README: instalación, `dev` (sin minificar), `build` + `preview` (minificado), tests, E2E, `size`, `spec:validate`, `spec:coverage` y telemetría de OpenSpec. Verificar: los comandos funcionan tal cual desde un clon limpio.
- [x] 7.4 Completar la sección «Comandos» de `AGENTS.md` y empezar `docs/IA.md`: decisiones tomadas con ayuda de IA (por ejemplo, TS 7 descartado tras comprobar los peers) y errores de la IA detectados hasta ahora. Verificar: ambos documentos enlazan entre sí y con el README.

## 8. Comprobación de integración

- [x] 8.1 Desde un clon limpio: `pnpm install --frozen-lockfile`, `lint`, `typecheck`, `test`, `build`, `size`, `e2e`, `knip`, `spec:validate` y `spec:coverage --change add-foundation`. Verificar: todo en verde, sin `--legacy-peer-deps` ni overrides de peers.

## Workflow follow-up

- Revisión humana del cambio implementado y, después, `/openspec-archive-change add-foundation`.
- Tras archivar, CI pasa a comprobar la cobertura sobre las specs principales.
- Siguiente cambio previsto: `add-design-system` (dirección C · Utilitario).
- Cambio pedido después: `add-performance-page`, una ruta `/rendimiento` con datos medidos (budgets de bundle del informe de CI, deduplicación y caché de la capa de datos, Web Vitals del dispositivo) y las decisiones que los explican.
- Cambio pedido después: `add-decisions-page`, una ruta `/decisiones` que expone cada decisión técnica y su porqué (contexto, decisión, alternativas con su coste medido y consecuencias). Se genera en build a partir de las decisiones de los `design.md` archivados, sin parser de Markdown en el bundle, y `/rendimiento` enlaza a ella.
