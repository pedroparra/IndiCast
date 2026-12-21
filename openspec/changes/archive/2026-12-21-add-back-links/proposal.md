# Proposal

## Why

En el detalle de un episodio no hay ningún control para volver: la persona que lo revisó lo dijo así, «no hay botón para ir atrás». Hoy solo se puede volver con el Atrás del navegador o pulsando el título del podcast en la barra lateral, algo que no se reconoce como «volver». En el detalle de podcast pasa lo mismo con el catálogo: la pestaña «Catálogo» de la navegación lleva allí, pero sin el filtro con el que se llegó.

## What Changes

- Arriba del detalle de podcast, un enlace «Volver al catálogo»; arriba del detalle de episodio, «Volver al podcast».
- Volver deja la vista anterior como estaba. Si la persona llegó desde la vista de destino, el enlace vuelve por el historial: la URL recupera su `?q=` o su `?sort=`, la vista aparece en la posición en que se dejó, el foco va al enlace que se abrió y no se añade ninguna entrada al historial.
- Si no hay una vista de la app detrás (se entró por la URL directa, desde otra pestaña o desde un marcador), el enlace lleva a su destino sin salir de la app, y el Atrás del navegador devuelve a la página de entrada.
- Sigue siendo un `<a href>` con la URL del destino: ⌘ o Ctrl + clic lo abre en otra pestaña, se puede copiar y un lector de pantalla lo anuncia como enlace.
- `Link` de `@indicast/shell-api` gana una prop opcional `back`. El cambio es aditivo: los remotes compilados antes siguen funcionando igual.
- Los enlaces de los estados «no encontrado» también vuelven por el historial cuando pueden; el de «Podcast no encontrado» pasa de «Volver al inicio» a «Volver al catálogo».

**Fuera de alcance**: migas de pan con toda la jerarquía, el gesto de deslizar para volver y las transiciones entre vistas (tendrán su propio cambio). Tampoco cambia la pestaña «Catálogo» de la navegación, que sigue llevando al catálogo sin filtro.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `client-routing`: nuevo requisito «Enlaces para volver»: un enlace que vuelve por el historial cuando la vista anterior es su destino y, si no, navega a él sin salir de la app.
- `podcast-detail`: nuevo requisito «Volver desde el detalle»: el detalle de podcast enlaza de vuelta al catálogo y el de episodio al podcast, conservando la vista anterior tal como estaba.

## Impact

- **Código**: `packages/shell-api/src/router.ts` (prop `back` de `Link` y la ruta de procedencia guardada en cada entrada del historial), `apps/mf-podcast/src/App.tsx` (los dos enlaces y el `BackLink` de «no encontrado») y `packages/ui/src/styles.css` (`.ic-back`).
- **Dependencias**: ninguna nueva.
- **Peso**: `shell-api` va en el JavaScript inicial del shell, al que le quedan 409 B de margen en su budget de 80 KB; se estima en menos de 100 B gzip y se mide. El CSS tiene unos 830 B de margen; el estilo del enlace añade del orden de 100 B. `mf-podcast` crece unas decenas de bytes y tiene 1,6 KB de margen.
- **Peticiones**: ninguna nueva. Volver por el historial reutiliza lo que ya está en la caché, igual que el Atrás del navegador.
- **Para quien usa la app**: un control visible y con nombre claro para volver, con objetivo táctil de 44 px y foco visible, que no obliga a recorrer otra vez la lista ni a rehacer el filtro o el orden.
