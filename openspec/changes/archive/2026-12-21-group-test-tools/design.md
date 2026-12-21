# Design

## Context

- **Datos guardados.** El cliente de `packages/data` guarda cada consulta en memoria y en `localStorage` con el prefijo `indicast:data:v1:`, 24 h. No tiene forma de borrarlo todo.
- **Historial.** La predicción del shell lo guarda en `localStorage` (`indicast:predict:v1`) y expone `forget()` en `PredictionContext` (`packages/shell-api`). Hoy lo usa el botón «Borrar historial» de «Consultados a menudo», en el catálogo.
- **`/rendimiento`.** El remote `mf-insights` lee el cliente de datos por `DataContext` y la red simulada por `ShellContext`. Tras `add-network-simulation`, el bloque «Probar con otra red» va justo después del resumen.
- **Margen.** Shell inicial: 2.838 B. CSS del shell: 27 B. `mf-insights`: unos 1.000 B.

## Goals / Non-Goals

**Goals:**

- Todas las herramientas para probar la app, en un solo sitio.
- Poder probar una primera visita sin herramientas del navegador.

**Non-Goals:**

- Cambiar la duración de la caché (ver propuesta).
- Borrar el registro de peticiones, que es el diagnóstico de la sesión, ni las preferencias del navegador.

## Decisions

### D1. Un bloque «Probar la app» con tres partes

El bloque cambia de título, de «Probar con otra red» a «Probar la app», y suma dos partes debajo de la red. Cada una tiene su `<h3>`, una frase en lenguaje llano y su botón:

- **Datos guardados** → «Borrar datos guardados». La frase dice qué se guarda (el top 100 y los podcasts abiertos), cuánto tiempo y para qué.
- **Historial** → «Borrar historial». La frase dice que la app aprende de lo que se abre para prepararlo antes y para «Consultados a menudo».

Los `<h3>` dejan saltar de una parte a otra con el lector de pantalla. Los botones son `ic-button` y miden 44 px.

**Alternativas**: un desplegable aparte (esconde lo que se quiere probar); dejar «Borrar historial» también en el catálogo (dos sitios para lo mismo, y la petición es moverlo).

### D2. Respuesta sin mover el foco

Debajo de cada botón hay un `<p role="status">` vacío, con su línea reservada para que nada salte al llenarse. Al pulsar, se llena: «Datos guardados borrados» o «Historial borrado». Es visible y se anuncia, y el foco se queda en el botón. En el catálogo había que mover el foco porque el botón desaparecía con su sección; aquí el botón sigue en su sitio. Pulsar otra vez vacía el mensaje y lo vuelve a poner 100 ms después: con el mismo texto no habría cambio que anunciar, y parecería que el botón no hace nada. Con menos tiempo (un `requestAnimationFrame`), Chromium junta los dos cambios.

La red de la pestaña conserva su `fieldset`, y su leyenda lleva dentro el h3 «Red de esta pestaña»: así las tres partes salen al navegar por encabezados.

### D3. `clear()` en el cliente de datos

`DataClient` gana `clear()`:

- borra del almacenamiento todas las claves con su prefijo, y ninguna otra;
- saca de memoria las entradas sin suscriptores;
- las que tienen suscriptores conservan lo que muestran, pero quedan caducadas (`updatedAt: 0`), así que la siguiente consulta sale a la red;
- no cancela lo que está en curso: si llega después, se guarda como cualquier respuesta;
- no toca el registro de peticiones, las estadísticas ni los avisos.

Desde `/rendimiento` no hay ninguna vista de datos montada, así que en la práctica todo sale de memoria.

**Alternativas**: borrar `localStorage` entero (se llevaría el historial y la red simulada, que tienen su propio botón y su propio ciclo); recrear el cliente (lo comparten todos los MFEs por `DataContext`).

### D4. El catálogo pierde el botón

«Consultados a menudo» sigue igual, sin la acción. Se van con ella el estado `cleared`, el mensaje «Historial borrado» del catálogo y los estilos de la fila de título con acción (`.ic-meta--actions`), que solo usaba este botón. Como un MODIFIED no puede quitar un escenario, el requisito «Consultados a menudo» se sustituye por «Sugerencias de lo consultado a menudo», igual pero sin el botón, y su escenario de borrar pasa a `insight-pages`.

## Mediciones

2026-12-21, `pnpm size` (gzip), sobre `add-network-simulation`:

| Pieza | Antes | Después |
| --- | --- | --- |
| Shell inicial | 79.059 B | 79.108 B (+49 B, `clear()`; margen 2.812 B) |
| CSS del shell | 4.059 B | 4.030 B (−29 B, sin `.ic-meta--actions`; margen 66 B) |
| `mf-catalog` | 6.927 B | 6.859 B (−68 B) |
| `mf-insights` | 9.557 B | 9.965 B (+408 B; margen 275 B) |

Casi todo lo de `mf-insights` son las dos frases y los cuatro textos de los botones y sus mensajes. Le quedan 275 B: el siguiente cambio que toque este remote tendrá que medir con cuidado o recortar texto.

`useFrequent` (`shell-api`) sigue devolviendo `forget` aunque el catálogo ya no lo use: es contrato entre el shell y los remotes, y un `mf-catalog` desplegado antes de este cambio lo sigue leyendo.

## Risks / Trade-offs

- [Alguien borra los datos y la siguiente visita va más lenta] → Es lo que se quiere probar; la frase lo dice antes de pulsar.
- [Sin conexión simulada, borrar los datos deja el catálogo sin nada que enseñar] → Es lo que pasaría en una primera visita sin red: la app muestra su error con «Reintentar».
- [Quien buscaba «Borrar historial» en el catálogo no lo encuentra] → La frase de «Consultados a menudo» no lo menciona; el README y la página de rendimiento dicen dónde está.

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio.
