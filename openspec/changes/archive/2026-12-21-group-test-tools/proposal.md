# Proposal

## Why

La persona que revisa la app lo ha pedido: «el boton de borrar historial lo pondria en el mismo sitio donde podamos ajustar la cache y similar la velodicad de internet». Hoy cada herramienta de prueba vive en un sitio: la red simulada, en `/rendimiento`; «Borrar historial», en el catálogo, encima de la lista; y los datos guardados no se pueden borrar desde la app. Para probar una primera visita, con la caché vacía, hay que abrir las herramientas del navegador y borrar los datos del sitio.

## What Changes

- **Un bloque «Probar la app» en `/rendimiento`**, en el sitio de «Probar con otra red», con tres partes:
  - la red de esta pestaña, como hasta ahora;
  - «Borrar datos guardados»: vacía los podcasts y el top 100 que la app guarda 24 h para abrir sin esperar y sin conexión;
  - «Borrar historial»: vacía lo que la predicción ha aprendido. Es el mismo botón que hoy está en el catálogo.
- Cada botón dice lo que ha hecho con un mensaje de estado, visible y anunciado, y deja el foco donde estaba.
- **El catálogo pierde el botón**: «Consultados a menudo» sigue igual, sin la acción.
- **El cliente de datos gana `clear()`**: borra lo que guarda, en memoria y en el dispositivo, y nada más.

**Fuera de alcance**: cambiar la duración de la caché. Las 24 h son un requisito de la app (`data-access`), no un ajuste para probar; para ver qué pasa con datos caducados basta con borrarlos y simular «Sin conexión».

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `insight-pages`: nuevo requisito «Borrar lo guardado en el dispositivo».
- `podcast-catalog`: «Consultados a menudo» se sustituye por «Sugerencias de lo consultado a menudo», igual pero sin el botón.
- `data-access`: nuevo requisito «Borrar los datos guardados».

## Impact

- **Código**: `packages/data` (`clear()` en el cliente y en su tipo), `apps/mf-insights/src/performance/Performance.tsx` (el bloque), `apps/mf-catalog/src/App.tsx` (sin el botón), los estilos de la fila con acción en `packages/ui/src/styles.css` (se quitan), tests unitarios y E2E.
- **Dependencias**: ninguna.
- **Peso**: `clear()` va en el shell inicial (le quedan 2,8 KB). `mf-insights` gana dos botones y sus mensajes (le queda 1 KB). `mf-catalog` y el CSS del shell bajan. Se mide.
- **Peticiones**: ninguna nueva. Después de borrar, la siguiente visita pide sus datos, como la primera vez.
- **Para quien usa la app**: en una sola página puede probar una primera visita, una red lenta o sin conexión y una predicción desde cero, sin herramientas del navegador.
