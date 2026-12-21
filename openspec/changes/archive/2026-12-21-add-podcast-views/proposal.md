# Proposal

## Why

Shell, design system y capa de datos ya existen, pero aún no hay ninguna vista del enunciado: ni el top 100, ni el detalle de podcast, ni el de episodio. Este cambio las construye como dos microfrontends reales, con navegación sin recargar. Así se pone a prueba lo que los cambios anteriores prometían: dos remotes que comparten una petición, budgets por remote y uso completo con teclado físico.

## What Changes

- **Navegación en el shell**: rutas sin `#` (`/`, `/podcast/{id}`, `/podcast/{id}/episode/{episodeId}`) con un router propio sobre la History API (unos 0,6 KB). `@indicast/shell-api` expone `Link`, `useRoute` y `navigate`, así que los remotes no empaquetan router. Al navegar, el foco pasa al título de la nueva vista y cambia el título del documento. Una ruta desconocida muestra «Página no encontrada».
- **Remote `mf-catalog`** (`/`): los 100 podcasts con portada, título y autor, y un filtro inmediato por título y autor. No distingue mayúsculas ni tildes, anuncia el número de resultados y lo guarda en la URL (`?q=`), así que volver de un detalle lo conserva.
- **Remote `mf-podcast`** (las dos rutas de detalle): barra lateral (portada, título, autor y descripción), tabla ordenable de episodios con fecha y duración, y detalle de episodio con su descripción en HTML saneado y el reproductor nativo, que no descarga audio hasta que se pulsa reproducir. Abrir un episodio desde su podcast no hace ninguna petición nueva.
- **Módulo de dominio `@indicast/podcasts`**: consultas de iTunes, normalización y tipos, que empaqueta cada remote que los usa. Cada clave de caché lleva versión de esquema (`itunes:top:v1`): dos remotes desplegados por separado nunca leen datos con la forma del otro.
- **Portadas a su tamaño**: las URLs del CDN de iTunes se normalizan a WebP al doble del tamaño mostrado. En una portada de muestra (comprobado el 2026-12-21), el PNG de 170 px que da el feed pesa 32.605 B y el WebP de 88 px que necesita una fila de 44 px, 4.698 B. Para las 100 portadas de la lista, unos 0,5 MB frente a unos 3,2 MB.
- **Antigüedad visible**: cada vista dice cuándo se actualizaron sus datos y lo marca si se muestran guardados sin conexión.
- **Se retira `mf-hello`**, el remote de prueba; su papel en los E2E lo toman los dos remotes nuevos.
- **Dependencia de runtime nueva: DOMPurify 3.5.1** (11,9 KB gzip en el build; la 3.5.2 se descarta por ser demasiado reciente, ver D7), solo para el saneado de HTML **en navegadores sin Sanitizer API** y en un chunk diferido con budget propio. Donde existe `Element.setHTML()` (Chromium reciente), no se descarga. Alternativa considerada: un saneador propio de 0,4 KB. Se descarta porque la seguridad no es sitio para código propio sin auditar.
- **Alternativas de router medidas** (Rspack del repo, React externo): React Router 8.5.5, 31.082 B gzip; wouter 3.13.0, 2.696 B. El router propio apunta a 0,6 KB: el shell solo tiene 3,3 KB de margen y aún falta Sentry.

Fuera de alcance:

- Monitorización de errores (`add-error-monitoring`) y las páginas `/rendimiento` y `/decisiones` (`add-insight-pages`).
- Transiciones animadas entre vistas, prefetch de la vista siguiente y paginación de episodios (el enunciado pide 20).
- Un proxy para CORS: iTunes responde con `Access-Control-Allow-Origin: *` (comprobado el 2026-12-21).

## Capabilities

### New Capabilities

- `client-routing`: navegación del shell sin recargar la página: rutas, enlaces, historial del navegador, foco y título al navegar, y la ruta desconocida.
- `podcast-catalog`: la vista principal con el top 100, el filtro inmediato y la lista ligera.
- `podcast-detail`: el detalle de podcast y el de episodio: barra lateral, episodios, descripción en HTML saneado, reproductor y datos compartidos con el catálogo.

### Modified Capabilities

- `performance-budget`: el saneador diferido entra con budget propio en el requisito «Budgets de carga diferida y de estilos».

## Impact

- `apps/shell`: router, tabla de rutas, vista «Página no encontrada», `remotes.config.js` y fallback de historial en desarrollo y en `preview`.
- `packages/shell-api`: `Link`, `useRoute` y `navigate`.
- Nuevos: `apps/mf-catalog`, `apps/mf-podcast` y `packages/podcasts`. Se retira `apps/mf-hello`.
- `packages/ui`: estilos del grid de portadas, barra lateral y descripción, dentro del budget de CSS (4 KB).
- `.size-limit.json`, `scripts/check-remote-shared.ts`, Playwright (iTunes simulado con datos de prueba reducidos), CI, README y `docs/IA.md`.
