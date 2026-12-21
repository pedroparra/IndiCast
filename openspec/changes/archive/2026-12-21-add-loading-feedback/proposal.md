# Proposal

## Why

Mientras cargan los datos, el catálogo solo dice «Cargando podcasts…» y el detalle, «Cargando el podcast». La persona que revisó la app lo notó: «no veo skeletons cuando carga el catálogo». Con una red lenta, la página queda casi vacía durante segundos y, cuando llegan los datos, todo aparece de golpe y la página salta.

Además, la interfaz apenas tiene iconos: un chevron en las filas del catálogo, una flecha de texto en «Volver» y un cuadrado de color en el estado de la red. Buscar, reintentar o saber que no hay conexión se entiende peor de lo que podría.

## What Changes

- **Esqueletos.** Mientras carga el catálogo, en lugar de la lista se ven filas con su forma (número, portada, título y autor). Mientras carga un detalle, la barra lateral y la tabla de episodios, o el episodio, aparecen ya en su sitio. Con un brillo que recorre las formas, para que se vea que está cargando y no roto. Los marcadores no llegan al lector de pantalla ni reciben el foco; el título de la vista y el estado anuncian la carga como hasta ahora.
- **Iconos SVG ligeros** en el design system, embebidos en el CSS (sin peticiones) y del color del texto: «Volver» deja la flecha de texto, el buscador muestra una lupa, «Reintentar» lleva su icono y el estado «Sin conexión» de la cabecera muestra una señal tachada. Son decorativos: no cambian el nombre accesible de nada.
- **Un fundido corto** (150 ms) al aparecer el catálogo y los detalles, y transiciones breves al pasar el puntero por una fila. Con movimiento reducido no hay fundido ni brillo.
- **El CSS del shell sigue en su budget de 4 KB.** Iconos, esqueletos y fundido caben en los 792 B de margen que quedaban (ver design.md, Mediciones).

**Fuera de alcance**: el indicador de carga del audio y los iconos de reproducir y cerrar van en el cambio del reproductor que sigue sonando al cambiar de vista (`add-persistent-player`), que medirá lo que añada. La simulación de red lenta o sin conexión va en otro cambio. Tampoco hay esqueleto para `/rendimiento`, cuyos datos son locales y salen al instante.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `design-system`: nuevos requisitos «Iconos ligeros» (iconos SVG embebidos, del color del texto y ocultos al lector) y «Movimiento breve y opcional» (fundido y brillo cortos, sin ellos con movimiento reducido).
- `podcast-catalog`: nuevo requisito «Esqueleto mientras carga el catálogo».
- `podcast-detail`: nuevo requisito «Esqueleto mientras carga el detalle».

## Impact

- **Código**: `packages/ui/src/styles.css` (tokens de iconos, regla de iconos, esqueletos, fundido), `apps/mf-catalog/src/App.tsx` (filas de esqueleto y el icono de «Reintentar»), `apps/mf-podcast/src/App.tsx` (esqueleto del detalle y del episodio, icono de «Reintentar») y la demo del design system.
- **Dependencias**: ninguna. Los iconos son trazos propios en SVG de 24 × 24, sin librería de iconos.
- **Peso**: CSS del shell, de 3.304 B a algo menos de 4 KB gzip, dentro de su budget; se mide. `mf-catalog` y `mf-podcast` crecen unos cientos de bytes por el marcado del esqueleto (tienen 3,3 y 1,6 KB de margen). El JavaScript inicial del shell no cambia.
- **Por qué embebidos y no en archivos**: los iconos de «Sin conexión» y «Reintentar» aparecen justo cuando la red falla, y un archivo aparte podría no llegar entonces. Embebidos, llegan con el primer pintado y en una descarga que ya está en la caché (alternativas en design.md, D2).
- **Peticiones**: ninguna nueva.
- **Para quien usa la app**: con red lenta se ve desde el primer momento dónde irá cada cosa, y la página no salta cuando llegan los datos. Los iconos ayudan a reconocer las acciones sin leer, siempre junto a su texto.
