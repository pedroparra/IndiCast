# Design

## Context

Lo hecho por el rendimiento está en el README y en los `design.md` de cada cambio. La persona pidió verlo en la propia app, en `/rendimiento`. También pidió `/decisiones`, que se retiró antes de cerrar el cambio (D6).

Restricciones de partida:

- **Shell**: 81.378 B de 81.920 B; quedan 542 B.
- **Estilos**: el CSS inicial ocupa 2.651 B de 4 KB.
- **Lo que ya da el shell**: el cliente de datos llega a los remotes por `DataContext`, con `records()`, `stats()`, `warnings()` y `prefetchStats()`. No hace falta tocar `shell-api`.
- **Móvil**: pantalla de 360 px y teclado físico.

## Goals / Non-Goals

**Goals**

- La página de rendimiento, con datos vivos de la sesión.
- Que casi no cueste nada en el shell, y nada a quien no la abra.
- Que un fallo en ella no afecte a la consulta.

**Non-Goals**

- Enviar las métricas a un servidor.
- Proteger la página con un rol.
- Mostrar el tamaño del build medido por CI en vivo.

## Decisions

### D1. Un remote nuevo, `mf-insights`

La ruta va a un remote propio en el puerto 3004 (`mf_insights` en `remotes.config.js`), que se despliega por su lado.

- **Por qué**: lo que se diagnostica no debe poder romper lo que se consulta. Un remote aparte tiene su propio `RemoteBoundary`, su propio despliegue y su propio budget. Y demuestra que añadir un MFE es una entrada en la tabla de rutas y otra en `remotes.config.js`.
- **Descartado: chunks diferidos del shell.** La página sería un `import()` del shell, que no puede desplegarse sin desplegar el shell entero.
- **Descartado: dentro de `mf-catalog`.** Mezcla el diagnóstico con la consulta. Un error en la página tumbaría el catálogo, y su budget de 10 KB tendría que repartirse.

### D2. Navegación en una franja bajo la cabecera

`<nav aria-label="Secciones">` con Catálogo y Rendimiento, en una franja bajo la cabecera fija que se mueve con el scroll de la página.

- **Marca de la página actual**: `aria-current="page"` en el enlace de la página abierta. Se ve con una barra inferior de 3 px y texto en negrita, no solo con color. En el detalle de un podcast o de un episodio, Catálogo lleva `aria-current="true"` con la misma marca: no es la página abierta, pero es la sección (lo propuso el `a11y-reviewer`).
- **Foco por dentro del enlace**: la franja mide lo mismo que los enlaces, así que el halo de foco se pinta hacia dentro, como en las filas del catálogo. La franja se parte en dos líneas si no cabe, en vez de tener scroll horizontal: con `overflow-x: auto` recortaba el contorno de foco.
- **Cada enlace mide al menos 44 px** de alto. Son los `Link` del router: Tab y Mayús+Tab los recorren e Intro los abre.
- **Descartado: los enlaces dentro de la cabecera.** A 360 px no caben junto a la marca y al estado de la red (estimación con las fuentes de la cabecera: unos 224 px para marca y estado, más unos 176 para los dos enlaces).
- **Descartado: un menú desplegable con `popover`.** Para dos enlaces añade un paso y código que no hacen falta.
- **Descartado: hacer la franja fija.** La cabecera fija crecería de 56 a 100 px en una pantalla pequeña.

### D3. Datos de la sesión: el cliente de datos, leído cada 2 s mientras la página está visible

La página lee `records()`, `stats()`, `warnings()` y `prefetchStats()` del cliente que da `DataContext`.

- **Refresco**: un temporizador de 2 s que solo lee si `document.visibilityState` es `visible`.
- **Descartado: una suscripción global en el cliente de datos.** Pintaría al instante, pero costaría bytes en el shell inicial para una página de diagnóstico.
- **Sin peticiones propias**: la página no añade carga al backend.

### D4. Web Vitals con `web-vitals` 6.2.3 en un chunk diferido del remote

`onLCP`, `onCLS` y `onINP` con `reportAllChanges`, en `lazy-vitals` (budget de 4 KB).

- **Medido**: el paquete completo (`dist/web-vitals.js`) ocupa 3.336 B con el zlib 9 de Node, el que usa `pnpm size` (3.325 B con `gzip -9`). En el build, `lazy-vitals` mide 3.106 B: apenas se recorta, porque `onCLS` usa por dentro la medición de FCP. El budget se propuso en 3 KB, por debajo del paquete entero y sin medir; se subió a 4 KB al medirlo.
- **No hace falta cargarlo al arrancar**: la librería observa con `buffered`. Su README dice: «you do not need to load this library early in order to get accurate performance data».
- **Valoración**: la que calcula la propia librería (`rating`), con los umbrales oficiales.
- **Descartado: `PerformanceObserver` propio.** LCP y CLS son sencillos, pero el INP tiene matices: agrupar por interacción y descartar valores atípicos. La guía de Chrome lo desaconseja: «Calculating INP from the raw Event Timing API is complicated and has several nuances».
- **Descartado: la versión `attribution`.** Es más grande, y aquí solo se muestra el valor.
- **Descartado: medir en el shell.** Costaría en el arranque de todos los dispositivos para una página que se abre poco.
- **Sin soporte**: lo que el navegador no mide (CLS fuera de Chromium) se muestra como «sin medida».

### D5. JavaScript descargado: Resource Timing

`performance.getEntriesByType('resource')` filtrado a scripts y agrupado por pieza.

- **Cómo se agrupa**: el origen de cada remote sale de `remotes.config.js`, como en la monitorización. Los `lazy-*` del shell se muestran aparte.
- **Columnas**: tamaño comprimido (`encodedBodySize`) y bytes por la red (`transferSize`). Cero por la red y tamaño conocido significa que vino de la caché.
- **Orígenes distintos**: el navegador da tamaño cero salvo que el servidor envíe `Timing-Allow-Origin`. Los remotes lo envían en desarrollo y en `preview` (`server.headers` de Rsbuild), y el despliegue debe hacer lo mismo. Sin la cabecera, la página lo dice.
- **Descartado: leer el informe de `pnpm size`.** Se genera después de todos los builds, y mostraría el build, no lo que ha descargado este dispositivo.

### D6. Las decisiones, fuera de la app

La persona pidió `/decisiones` y se implementó: 34 decisiones en `<details>`, cargadas en un chunk diferido (`lazy-decisions`, 11.729 B gzip de 14 KB), con un enlace por técnica desde `/rendimiento` y un `#id` que abría la decisión y le llevaba el foco. Pasaba sus tests unitarios y E2E.

Antes de cerrar el cambio, la persona decidió retirarla: leerá las decisiones en un documento Markdown local, generado a partir del mismo texto. La página de rendimiento explica cada técnica en una frase en lugar de enlazar a su decisión.

- **Qué se gana**: la app no lleva documentación para el equipo, y el remote pierde código, un chunk y su budget.
- **Qué se pierde**: el porqué de cada decisión ya no se lee desde la propia app. Sigue en los `design.md` de cada cambio, que citan sus mediciones.

### D7. Budgets de CI en la página: inyectados en el build desde `.size-limit.json`

El build lee `.size-limit.json` y lo inyecta con `source.define` como pares `[nombre, límite]`: los mismos límites que hace cumplir CI. Al lado, la página pone lo que ha descargado este dispositivo (D5).

- **Solo nombre y límite**: importar el JSON entero metía en el remote las rutas internas del repo y costaba 195 B gzip más (medido por el `bundle-reviewer`). Los tests reciben el mismo `define`.
- **Nunca desfasados**: `apps/mf-insights/turbo.json` añade `.size-limit.json` a las entradas del build. Sin eso, la caché de Turborepo servía el build anterior cuando solo cambiaban los budgets (comprobado con `turbo --dry=json`: el hash no cambiaba; ahora sí).

### D8. Estilos en el design system

La franja de navegación y las tablas y cifras de la página van en `packages/ui/src/styles.css`, dentro del budget de 4 KB de CSS. Los remotes no traen CSS propio: así lo decidió el design system.

### D9. Coste y parada

| Pieza | Budget | Parada |
| --- | --- | --- |
| Shell inicial: ruta y navegación | margen de 542 B | 300 B |
| `mf-insights` | 10 KB | — |
| `lazy-vitals` | 4 KB | — |

Si el shell crece más de 300 B, se para y se revisa la navegación.

### D10. Cómo se prueba

- **Unitarios del remote**: un cliente de datos falso, la medición de Web Vitals inyectada y las entradas de Resource Timing inyectadas.
- **Unitarios del shell**: la navegación marca la página actual y las rutas van a `mf_insights`.
- **E2E sobre el build de producción**:
  - el remote caído no tumba el catálogo;
  - en un navegador de verdad, la página da el tamaño del JavaScript de cada remote (que envían `Timing-Allow-Origin`), atribuye las peticiones del catálogo y mide el LCP.

## Risks / Trade-offs

- **`Timing-Allow-Origin: *` expone los tiempos de los scripts del remote a cualquier origen.**
  - Son archivos públicos.
  - En un despliegue real puede limitarse al origen del shell.
- **El refresco de 2 s rehace la página aunque no haya cambios.**
  - Son tablas pequeñas.
  - Si se nota en un móvil, se compara antes de pintar.

## Mediciones

Build de producción del 2026-12-21, gzip con `pnpm size`:

| Pieza | Antes | Después | Budget |
| --- | --- | --- | --- |
| Shell inicial | 81.378 B | 81.519 B (+141 B) | 81.920 B; parada en +300 B |
| CSS inicial | 2.651 B | 2.912 B (+261 B) | 4 KB |
| `mf-insights` (remoteEntry y chunks no diferidos) | — | 7.917 B | 10 KB |
| `lazy-vitals` | — | 3.106 B | 4 KB |

- **`lazy-vitals` apenas se recorta** frente al paquete completo (3.336 B): `onCLS` usa por dentro la medición de FCP. El budget se propuso en 3 KB sin medir y se subió a 4 KB al medirlo (D4).
- **Con `/decisiones`**, antes de retirarla (D6): el shell medía 81.532 B, el CSS 2.991 B, `mf-insights` 8.586 B y `lazy-decisions` 11.729 B.
- **`Timing-Allow-Origin`**: sin la cabecera en `mf-catalog`, el E2E «en un navegador de verdad» falla; con ella, pasa.
- **Tras las revisiones**: los budgets como pares inyectados (−195 B en el remote) y las secciones sin `aria-labelledby` dejan `mf-insights` en 7.917 B (antes 8.147 B). El shell sube 21 B por la marca de sección del catálogo (`aria-current=\"true\"`) y el CSS 12 B por el foco de la navegación y la alineación de las cabeceras.
