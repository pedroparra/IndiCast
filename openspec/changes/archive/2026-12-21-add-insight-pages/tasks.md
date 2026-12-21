# Tasks

## 1. Remote `mf-insights`

- [x] 1.1 Crear `apps/mf-insights` con la configuración de los otros remotes:
  - puerto 3004 y contenedor `mf_insights`;
  - comparte React, `shell-api` y el design system con el shell;
  - `server.headers` con `Timing-Allow-Origin`.

  Darlo de alta en `remotes.config.js`, en los `webServer` de Playwright, en `knip.json` y en los budgets: 10 KB y `lazy-vitals` 4 KB. Trabajo habilitante; cubre en CI «La medición de Web Vitals cabe en su budget y no cuenta en el del remote».
- [x] 1.2 Test primero: «La ruta de rendimiento la sirve el remote mf-insights». Después, la ruta en `apps/shell/src/routes.tsx`.

## 2. Navegación

- [x] 2.1 Test primero: «La navegación enlaza Catálogo y Rendimiento y marca la página actual». Después, la franja en `Header.tsx` y sus estilos en `packages/ui` (D2, D8). Medir el shell contra la parada de 300 B (D9).

## 3. Página de rendimiento

- [x] 3.1 Tests primero, con un cliente de datos falso:
  - «La página de rendimiento muestra las peticiones de la sesión por MFE y por origen»;
  - «La página de rendimiento muestra los prefetch y sus aciertos»;
  - «La página de rendimiento muestra las peticiones duplicadas con los MFEs que las lanzaron».

  Después, las tablas (D3).
- [x] 3.2 Test primero: «Los datos de la página de rendimiento se actualizan solos mientras está visible». Después, el refresco cada 2 s con la visibilidad (D3).
- [x] 3.3 Test primero, con las entradas inyectadas: «La página de rendimiento muestra el JavaScript descargado por cada pieza». Después, la agrupación de Resource Timing y los budgets importados de `.size-limit.json` (D5, D7).
- [x] 3.4 Test primero, con la medición inyectada: «Las Web Vitals se muestran con su valoración y, sin soporte del navegador, se dice». Después, `lazy-vitals` con `web-vitals` 6.2.3 (D4).

## 4. Decisiones fuera de la app

- [x] 4.1 La página `/decisiones` se implementó con tests primero (texto, `<details>`, enlace `#id`, chunk diferido) y se retiró por decisión de la persona (D6):
  - el texto pasa a un documento Markdown local, generado a partir de `data.ts`;
  - se quitan la ruta, el enlace de la navegación, el código, sus tests, sus estilos y el budget `lazy-decisions`;
  - «Qué se ha hecho» explica cada técnica en una frase en vez de enlazar a su decisión.

## 5. E2E

- [x] 5.1 `e2e/insight-pages.spec.ts` sobre el build de producción:
  - «Si el remote de la página de rendimiento no carga, el catálogo sigue funcionando»;
  - en un navegador de verdad, la página da el tamaño del JavaScript de cada remote, atribuye las peticiones del catálogo y mide el LCP.

## 6. Cierre

- [x] 6.1 README (vistas, puertos, «Probarlo en local», estado) y `docs/IA.md`. Rellenar «Mediciones» en el diseño.
- [x] 6.2 Revisiones de `bundle-reviewer` (nueva dependencia y nuevo remote) y `a11y-reviewer` (navegación y página) sobre el diff. Aplicar o documentar cada hallazgo y anotarlo en `docs/IA.md`.
- [x] 6.3 CI local completo: lint, typecheck, tests, budgets, knip, `check:shared`, specs y E2E.
