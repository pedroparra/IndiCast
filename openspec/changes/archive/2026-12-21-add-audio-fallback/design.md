# Design

## Context

El detalle de un episodio pinta un `<audio controls preload="none">` nativo con la URL que da iTunes (`episodeUrl`). Muchas de esas URLs pasan por intermediarios de medición antes de llegar al archivo: el episodio que falló iba de `verifi.podscribe.com` a `traffic.libsyn.com` y de ahí a `content.libsyn.com`, con dos redirecciones. Medido el 2026-12-21:

- Con curl y en Chromium, el audio carga y suena (206, `audio/mpeg`, 128 kbps).
- Bloqueando `podscribe.com` en Chromium (como hace Brave con EasyPrivacy, regla `||podscribe.com^$third-party`), el `<audio>` queda en pausa, en 0:00, con `error.code === 4`, y la página no muestra nada.

El fallo de un `<audio>` se notifica con el evento `error` del propio elemento cuando la URL de `src` no se puede cargar, ni decodificar, o el formato no se admite. Con `preload="none"` no hay carga, y por tanto no hay error, hasta que se pulsa reproducir.

## Goals / Non-Goals

**Goals:**

- Que un audio que no carga se explique y tenga una salida.
- Que el aviso se anuncie sin quitarle el foco a nadie.
- Ningún coste en el dispositivo salvo los bytes del aviso.

**Non-Goals:**

- Averiguar la causa exacta: el navegador no la expone (el `MediaError` dice «no admitido» tanto para un bloqueo como para un formato raro).
- Reportar el fallo a Sentry.

## Decisions

### D1. El evento `error` del `<audio>`, en un componente propio

`EpisodeView` pasa el reproductor a un componente `EpisodeAudio` que guarda en su estado la URL que falló (`failedSrc`). El aviso se muestra si `failedSrc === audioUrl`: al cambiar de episodio la URL es otra y el aviso desaparece sin un efecto que lo reinicie.

- **Descartado: comprobar la URL con un `fetch` antes de pintar el reproductor.** Descargaría audio sin que nadie lo pida (contra D8 de `add-podcast-views`), pasaría fuera de la capa de datos y además fallaría por CORS en servidores que sí sirven el audio a un `<audio>`.
- **Descartado: un `<source>` con un `onerror` por fuente.** Solo hay una URL; con `src` el evento llega al propio `<audio>`.

### D2. Un aviso con `role="alert"`, sin mover el foco

El aviso es un `.ic-alert.ic-alert--danger` con `role="alert"` justo debajo del reproductor. Guía «accessibility» de Modern Web Guidance: para un fallo de una API, la urgencia es crítica y toca «`assertive` (or `role="alert"`)». El foco se queda en el reproductor, que es donde está quien pulsó reproducir. El enlace es lo siguiente en el orden de tabulación.

- **Descartado: llevar el foco al aviso**, como hace el aviso de fallo de carga de la vista. Allí el contenido que tenía el foco desaparece; aquí el reproductor sigue en su sitio, y mover el foco desorientaría a quien solo quería escuchar.

### D3. Un enlace a la misma URL, en otra pestaña

`<a class="ic-button" href={audioUrl} target="_blank" rel="noopener noreferrer">Abrir el audio en otra pestaña</a>`. Abierta como página, la URL del audio es de primera parte, así que las reglas `$third-party` de las listas de bloqueo no se aplican, y el navegador usa su propio reproductor. El texto ya dice que se abre en otra pestaña. Con `.ic-button` mide 44 px de alto.

- **Descartado: quitar el intermediario de la URL** (`verifi.podscribe.com/rss/p/<destino>` → `https://<destino>`). Rompe la medición de quien publica, cada intermediario tiene su formato y cambian sin aviso.

### D4. El texto no culpa a nadie

«No se ha podido cargar el audio. Puede que un bloqueador de anuncios o la red lo impidan.» Nombra las dos causas probables sin afirmar ninguna: el navegador no distingue un bloqueo de un corte de red.

### D5. Sin Sentry

Un bloqueador o una red caída no son errores de la app. Con muchos dispositivos, enviarlos taparía los errores de verdad. Si hiciera falta medirlos, irían al registro de la capa de datos, no a la monitorización de errores.

### D6. Cómo se prueba

- **Unitario (jsdom)**: se dispara el evento `error` en el `<audio>` y se comprueban el aviso, su `role`, el enlace, y que al pasar a otro episodio desaparece.
- **E2E (Chromium)**: las URLs de audio de los datos simulados se bloquean con `route.abort('blockedbyclient')`, el mismo error que da un bloqueador, y se pulsa reproducir con el ratón.

## Risks / Trade-offs

- **El enlace puede fallar igual** si lo que bloquea es la red o un filtro de contenidos que también corta la navegación. El aviso ya dice que puede ser la red.
- **Un audio que falla a mitad** (la red se corta escuchando) también dispara `error` y muestra el aviso. Es lo deseable: el reproductor se habría quedado parado sin explicación.

## Mediciones

Build de producción del 2026-12-21, gzip con `pnpm size`:

| Pieza | Antes | Después | Budget |
| --- | --- | --- | --- |
| `mf-podcast` | 8.426 B | 8.576 B (+150 B) | 10 KB |
| CSS inicial del shell | 3.250 B | 3.260 B (+10 B: el aviso alineado con el reproductor) | 4 KB |
| Shell inicial (JavaScript) | 81.518 B | 81.518 B | 81.920 B |

Capturas a 360 y 1280 px con el audio bloqueado: el aviso queda bajo el reproductor, alineado con sus bordes, y el enlace mide 44 px de alto. A 360 px el texto del enlace ocupa dos líneas.

No se pasó el `a11y-reviewer`: el aviso reutiliza `.ic-alert` y `.ic-button`, ya revisados, y los tests comprueban el `role`, el nombre del enlace y que el foco no se mueve.
