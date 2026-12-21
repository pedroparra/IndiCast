# Proposal

## Why

Lo que se ha hecho por el rendimiento solo se puede ver hoy leyendo el README y los `design.md` de cada cambio. Quien evalúa la prueba no puede comprobarlo en la propia app. En un móvil tampoco hay herramientas de desarrollo a mano para ver si la caché acierta o si alguien duplica peticiones.

La persona pidió una ruta sobre lo hecho para mejorar el rendimiento. Al shell le quedan 542 B de margen.

También pidió una ruta con las decisiones técnicas y su porqué. Se implementó y se probó, y antes de cerrar el cambio la persona decidió retirarla: leerá las decisiones en un documento Markdown local (D6).

## What Changes

- **Un remote nuevo, `mf-insights`** (puerto 3004), con la página de rendimiento. Se despliega por su lado como los demás, y si cae, el resto de la app sigue.
- **`/rendimiento`**, con datos vivos de esta sesión en este dispositivo:
  - **Predicción**: prefetch, aciertos, tiempo ahorrado y bytes sin usar (`prefetchStats`).
  - **Capa de datos**: peticiones por MFE y por origen (red, caché, compartida, guardada, error, sin atribuir) y los avisos de peticiones duplicadas con los MFEs que las lanzaron.
  - **Web Vitals de esta carga**: LCP, CLS e INP con su valoración, medidos con `web-vitals` en un chunk diferido del remote. No cuesta nada en el shell.
  - **JavaScript descargado por cada pieza** en este dispositivo (Resource Timing), junto a los budgets que CI hace cumplir.
  - **Qué se ha hecho**: cada técnica con lo que consigue, en una frase.
- **Nueva dependencia de runtime, solo en el remote: `web-vitals` 6.2.3.** El paquete completo ocupa 3.336 B gzip (zlib 9 de Node, como `pnpm size`) y se importan solo `onLCP`, `onCLS` y `onINP`. La alternativa más ligera, un `PerformanceObserver` propio, sirve para LCP y CLS, pero calcular el INP a mano es lo que la guía de Chrome desaconseja. Va en un chunk diferido con budget de 4 KB.
- **Navegación bajo la cabecera**: Catálogo y Rendimiento, con la página actual marcada (`aria-current="page"`).
- **Coste en el shell**: una ruta y dos enlaces, con una parada en 300 B. El resto va en el remote.

## Capabilities

### New Capabilities

- `insight-pages`: la página de rendimiento (qué muestra, de dónde sale cada dato y cómo se navega a ella).

### Modified Capabilities

- `performance-budget`: la medición de Web Vitals tiene budget propio como pieza diferida del remote.

## Fuera de alcance

- Enviar las Web Vitals a un servidor: se muestran, no se envían (sería el siguiente paso con `fetchLater`).
- Proteger `/rendimiento` con un rol: aquí no hay usuarios.
- Mostrar el tamaño medido del build en vivo: depende de un informe que se genera después de todos los builds. Se muestran los límites que hace cumplir CI.
- Un menú desplegable para la navegación: con dos enlaces cortos caben en 360 px.
- Las decisiones técnicas dentro de la app (D6).

## Impact

- `apps/mf-insights`: remote nuevo (código, tests y configuración de Rsbuild y Module Federation).
- `apps/shell`:
  - ruta `/rendimiento`;
  - navegación en `Header.tsx`;
  - `public/remotes.config.js`.
- `packages/ui`: estilos de la navegación y de la página, dentro del budget de CSS.
- `.size-limit.json`, `playwright.config.ts` y `knip.json`.
- `e2e/insight-pages.spec.ts`.
- Documentación: README, `docs/IA.md`.
