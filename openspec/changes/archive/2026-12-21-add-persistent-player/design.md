# Design

## Context

- **El audio hoy.** `EpisodeAudio` (`apps/mf-podcast/src/App.tsx`) pinta un `<audio controls preload="none">` dentro de la vista del episodio, con el aviso de add-audio-fallback si no carga. React lo crea y lo destruye con la vista.
- **Qué pasa al salir.** El elemento sale del documento y, según el estándar HTML, el navegador lo pausa si al llegar a un estado estable no está en ningún documento. Comprobado en Chromium 161: quitarlo lo pausa.
- **Remotes y shell.** Los remotes hablan con el shell por `packages/shell-api` (contextos de React compartidos como singleton). El shell es lo único que sigue montado entre rutas.
- **Una primera versión, descartada al probarla.** El shell movía el `<audio>` nativo entre la página del episodio y la barra (`moveBefore()` o `append()` en el mismo paso). Funcionaba, pero la persona, al probarla, pidió otra cosa: «yo quitaría el reproductor de debajo del título dejando solo el play como botón visible», con la barra abajo también en la página del episodio. Sin reproductor nativo en la página, no hace falta mover nada.

## Goals / Non-Goals

**Goals:**

- Que el audio no se corte al cambiar de vista.
- Un solo reproductor, la barra, igual en todas las vistas; en la página del episodio, solo el botón para empezar.
- Que no cueste nada en el arranque a quien no reproduce nada, y que no se descargue audio hasta pulsar reproducir.

**Non-Goals:**

- Cola, aleatorio, repetir, transcripción, salida de audio y volumen (ver propuesta).
- Recordar el episodio y el punto entre visitas.
- Velocidad de reproducción: la tenía el reproductor nativo. Si se echa de menos, cabe en la barra en otro cambio.

## Decisions

### D1. Un `<audio>` del shell, sin controles

El shell crea un único `<audio>` sin `controls` (no se ve) y lo deja en el documento toda la sesión, fuera de React. El contrato (`packages/shell-api`, aditivo) es `PlayerContext` con:

- `play(track)`: si es el episodio que suena, lo reanuda; si no, cambia el `src` y empieza. Solo entonces se descarga audio.
- `pause()`, `state(src)` (sin cargar, sonando o en pausa), `failed(src)` y `subscribe(listener)`.
- `visit(src)`: la página del episodio lo llama al montarse y llama a lo que devuelve al desmontarse (D4).

`useEpisodePlayer(track)` lo junta para la página: el estado, si ha fallado y `toggle()`. Sin `PlayerContext` (otro host, o el remote suelto en desarrollo) devuelve `null`, y la página pinta su `<audio controls>` de siempre.

**Alternativas**: mover el `<audio>` nativo entre la página y la barra (la primera versión: más código, y la persona prefirió no ver el reproductor nativo); un `<audio>` dentro de la vista (se desmonta con ella); un portal de React (el elemento sigue siendo de React y se destruye al desmontar la vista).

### D2. La página del episodio: un botón

Bajo el título y los datos del episodio, un único botón primario, «Reproducir», con su icono, como en las páginas de episodio de las apps de podcasts y en los diseños de Dribbble que se miraron (un botón grande junto al título; los controles, en el reproductor de abajo). Si ese episodio es el que suena, dice «Pausar». Es un `<button>` nativo de 44 px de alto con el estilo `.ic-button--primary` del design system, así que no añade CSS al shell.

### D3. La barra, de una fila y diferida

La barra es un componente del shell, fuera de `<main>` y fija abajo. Aparece al pulsar reproducir y se queda en todas las vistas hasta que se cierra. Su código, Media Session y sus estilos van en un chunk diferido (`lazy-player`) que se descarga la primera vez que suena un episodio. En el inicial solo van el contrato, el `<audio>` y saber cuándo descargar la barra.

- Una fila de 64 px, menos del 12 % del alto de la ventana. Guía `content-first-noise-reduction`: «Keep every fixed or sticky bar under 12% of the viewport height. Use a single row».
- **En el móvil**: la portada, que dice de un vistazo qué suena al cambiar de vista (la persona la pidió al probarla en el móvil); el título y el podcast en dos líneas recortadas; «Retroceder 15 segundos», «Reproducir»/«Pausar» y «Cerrar el reproductor», de 44 px; arriba, una línea fina con el progreso, decorativa (`aria-hidden`). Avanzar no cabe: está en los controles del sistema. Retroceder sí, porque con un teclado físico no habría otra forma de volver atrás.
- **Desde 480 px** (container query) se suma «Avanzar 30 segundos», y **desde 768 px** el control de posición entre el título y los botones, con el tiempo transcurrido y el total a los lados. Es un `<input type="range">` nativo con su nombre («Punto del episodio») y un `aria-valuetext` en palabras («12 minutos y 3 segundos de 1 hora»), como pide la guía `slider`: «If the value requires a formatted label or unit, expose it in ordinary DOM content and update `aria-valuetext` when changed». El color sale de `accent-color` y `color-scheme: dark`, sin rehacer el control. Mientras tiene el foco, solo cambia cuando lo mueve la persona: si siguiera al audio, un lector de pantalla leería el punto cada segundo. Sin duración conocida (un directo), se desactiva.
- **Mientras carga** (hasta que suena por primera vez), en lugar del podcast dice «Cargando el audio…», y si no carga, «No se ha podido cargar el audio». Lo mismo se anuncia en una región `role="status"` que existe desde el principio. El botón «Reproducir» de la barra se describe con el título del episodio (`aria-describedby`): en la página de otro episodio hay dos botones con el mismo nombre.
- El título enlaza a la página del episodio con el `Link` de `shell-api`; todo el bloque de texto se puede pulsar (44 px).
- `<main>` reserva abajo el alto de la barra, y el desplazamiento del foco también (`scroll-padding`), para que no tape el final de la vista ni lo que tenga el foco.
- Al cerrar, el foco vuelve a donde estaba antes de entrar en la barra, sin saltar arriba de la vista; si ya no existe, al título de la vista. Nunca a `<body>`.
- **En una pantalla baja** (`height <= 25rem`: el móvil en horizontal, mucho zoom), la barra deja de estar fija y va al final de la página: con la cabecera, taparía media pantalla (WCAG 1.4.10).
- Los estilos van dentro del chunk (`import css from './bar.css?inline'`) y se aplican con una hoja construible (`document.adoptedStyleSheets`). Un `.css` diferido haría que el arranque del shell llevara el código que descarga hojas de estilo: medido, unos 430 B gzip. Y `?inline` pasa por css-loader, que mete su runtime en el chunk para devolver un texto: el shell lo trata como `asset/source` después de Lightning CSS (409 B gzip menos, medidos por `bundle-reviewer`).

**Alternativas**: el reproductor nativo dentro de la barra (necesita una segunda fila a 360 px: unos 110 px, el 15 % de la ventana); una barra arriba (compite con la cabecera fija); el control de posición también en el móvil (con 44 px de alto, la barra pasaría del 12 %).

### D4. Si la barra no llega

La barra se descarga al pulsar reproducir. Si la descarga falla, el audio suena mientras la página del episodio está abierta, con su botón para pausarlo. Al salir de la página (`visit`), el audio se para: sin barra, no habría con qué pararlo.

### D5. Los controles del sistema: Media Session

Al cargar la barra, el shell da a `navigator.mediaSession` el título, el podcast y la portada grande (512 px) del episodio que suena, y atiende `play`, `pause`, `seekbackward` (15 s) y `seekforward` (30 s). Si la API no existe, no se hace nada.

### D6. El aviso si el audio no carga

El aviso de add-audio-fallback sigue en la página del episodio, junto al botón: el shell guarda qué URL ha fallado y la página lo lee. En la barra, un error muestra «No se ha podido cargar el audio» en lugar del podcast.

## Risks / Trade-offs

- [Sin el reproductor nativo se pierden la velocidad y el volumen] → El volumen es del sistema; la velocidad queda fuera de alcance y anotada.
- [En el móvil no hay control de posición ni retroceder en la barra] → Avanzar está en la barra; retroceder y avanzar, en los controles del sistema; el punto exacto y retroceder, en pantallas más anchas.
- [El navegador bloquea la reproducción] → Siempre empieza con un botón que pulsa la persona.
- [La barra tapa contenido] → `<main>` reserva su alto; un E2E comprueba que el último elemento queda por encima.

## Mediciones

Build de producción, gzip, con `node scripts/size-report.ts` (2026-12-21), frente al commit anterior:

| Budget | Antes | Después | Límite |
| --- | --- | --- | --- |
| shell inicial | 79.110 B | 79.782 B (+672 B) | 81.920 B |
| `lazy-player` (la barra con sus estilos) | — | 2.747 B | 3.072 B |
| CSS del shell | 4.030 B | 4.032 B | 4.096 B |
| `mf-podcast` | 8.891 B | 9.130 B (+239 B) | 10.240 B |

Sin el runtime de css-loader, `lazy-player` bajó de 2.897 a 2.488 B, y las correcciones de `a11y-reviewer` (el aviso de carga, el foco al cerrar, el control de posición quieto con el foco) lo dejaron en 2.747 B. En el inicial quedan el contrato (`shell-api`), el `<audio>` y saber cuándo descargar la barra; el botón y su icono, en `mf-podcast`. Comprobado con un episodio real de iTunes a 360 y 1280 px, también abierto desde otro equipo de la red: el audio sigue sonando del episodio al catálogo sin pausas.

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio.
