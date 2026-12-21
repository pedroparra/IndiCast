# Proposal

## Why

La interfaz se diseñó para el móvil: 360 px, una columna. En un navegador de escritorio esa columna se estira de borde a borde. A 1280 px el catálogo es una lista de 1.248 px de ancho con el texto pegado a la izquierda. La cabecera, la navegación y el contenido empiezan cada uno en un margen distinto. Y en `/rendimiento` las tablas miden 1.248 px y el texto ocupa líneas de unos 1.100 px. La revisión de accesibilidad de `add-insight-pages` dejó para este cambio dos puntos más: en el móvil nada avisa de que la tabla de peticiones tiene más columnas (en Android la barra de scroll no se ve), y en escritorio las Web Vitals se parten en dos líneas.

La persona pidió que todo se vea bien también en la web, no solo en el móvil. Quien evalúe la prueba la abrirá primero en un portátil.

## What Changes

- **Una columna de página de 72rem (1.152 px) como máximo, centrada.** La cabecera y la navegación siguen de borde a borde, con su contenido alineado con esa columna.
- **Las vistas se adaptan a su contenedor, no al viewport**: el área de los remotes es un contenedor para container queries (`container-type: inline-size`) y cada vista decide su layout según el ancho que recibe.
- **Catálogo en columnas**: en un contenedor ancho, las filas de podcasts se reparten en columnas de 20rem como mínimo (tres a 1280 px), en el mismo orden que en el DOM. El teclado y el lector de pantalla las recorren igual que en el móvil. Las portadas no cambian de tamaño: no se descarga ni un byte más.
- **Detalle de podcast y de episodio**: la barra lateral y el contenido se alinean con la columna de la página en vez de sumar un margen propio.
- **`/rendimiento` como panel**: en un contenedor ancho, los bloques van en dos columnas. Las peticiones ocupan el ancho entero; la predicción y los duplicados, el JavaScript descargado y los budgets, y las Web Vitals y lo hecho van en parejas. El texto no pasa de unos 70 caracteres por línea, las Web Vitals no se parten y, en un contenedor estrecho, una sombra en el borde avisa de que una tabla tiene más columnas. Las cifras ya quedan bajo su cabecera desde la revisión de `add-insight-pages`; un escenario lo vigila a 1280 px.
- **Tipografía**: el título de cada vista crece con el viewport hasta 28 px (`clamp()`), y los títulos se reparten en líneas equilibradas (`text-wrap: balance`).
- **Sin JavaScript nuevo ni dependencias**: todo es CSS del design system, más un contenedor en el marcado de `/rendimiento`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `design-system`: un requisito nuevo, el layout en pantallas anchas (columna de página, catálogo en columnas, panel de rendimiento y ningún scroll horizontal de 320 a 1920 px).

## Fuera de alcance

- Portadas más grandes en escritorio: pedirían imágenes mayores y más bytes por fila.
- Un modo oscuro.
- Atajos de teclado o layouts distintos para el ratón: la interacción es la misma en todas las pantallas.
- Cambiar la vista móvil: a 360 px todo queda como estaba, salvo un ajuste de 4 px en el margen de la navegación para alinearla con la cabecera.

## Impact

- `packages/ui/src/styles.css`: columna de página, container queries, catálogo en columnas, detalle alineado, panel de rendimiento y tipografía.
- `apps/shell/src/styles.css`: el área de los remotes como contenedor.
- `apps/mf-insights/src/performance/Performance.tsx`: un contenedor para los bloques y el bloque de budgets aparte.
- `e2e/desktop-layout.spec.ts`: anchos de 320 a 1920 px.
- Documentación: README y `docs/IA.md`.
