# Proposal

## Why

La persona que revisa la app lo ha visto al usarla: «cuando salgo del episodio se para la musica. Me gustaria un reproductor que se mantuviese mientras busco otro capitulo». Después compartió una captura de un reproductor de podcasts que se queda abajo en todas las secciones, con la portada, el título, el podcast y los controles, y propuso adaptar algo de él. Hoy el `<audio>` vive dentro de la vista del episodio, en el remote `mf-podcast`. Al cambiar de ruta, React desmonta la vista, el elemento sale del documento y el navegador para el audio.

## What Changes

- **El audio pasa al shell.** Un único elemento `<audio>` del shell, sin controles a la vista, que sigue sonando al cambiar de vista.
- **La página del episodio solo tiene un botón «Reproducir».** La persona lo pidió al probar la primera versión, con una captura: «yo quitaría el reproductor de debajo del título dejando solo el play como botón visible». El botón pasa a «Pausar» si ese episodio es el que suena. No se descarga audio hasta pulsarlo.
- **El reproductor es una barra abajo**, de una sola fila, que aparece al pulsar reproducir y se queda en todas las vistas, también en la del episodio:
  - el título del episodio (enlace a su página) y el nombre del podcast;
  - reproducir o pausar, retroceder 15 s y avanzar 30 s;
  - cerrar, que para el audio y quita la barra;
  - donde cabe, la portada y un control de posición con el tiempo transcurrido y el total; en el móvil, una línea fina con el progreso.
- **Reproducir otro episodio para el anterior**: suena uno cada vez.
- **Los controles del sistema** (pantalla de bloqueo, notificaciones, auriculares) muestran el episodio y su portada, y responden a reproducir, pausar, retroceder y avanzar (Media Session API).
- Si el audio no carga, el aviso con «Abrir el audio en otra pestaña» sigue apareciendo, ahora junto al botón.

**Fuera de alcance**, de la captura: aleatorio, repetir, cola de reproducción, transcripción, AirPlay y volumen. Una app de consulta no necesita cola, y el volumen y la salida de audio son del sistema. Tampoco se recuerda el episodio entre visitas.

## Capabilities

### New Capabilities

- `audio-player`: el audio que sigue sonando al cambiar de vista, su barra y los controles del sistema.

### Modified Capabilities

- `performance-budget`: «Budgets de carga diferida y de estilos» suma el budget del reproductor.
- `podcast-detail`: «Detalle de episodio» cambia el reproductor nativo por el botón «Reproducir».

## Impact

- **Código**: en el shell, un módulo con el `<audio>` y una barra diferida; en `packages/shell-api`, el contrato para que un remote reproduzca un episodio y sepa cómo está; en `apps/mf-podcast`, el botón en lugar del `<audio>`; tests unitarios y E2E.
- **Dependencias**: ninguna. Media Session y el control de posición (`<input type="range">`) son del navegador.
- **Peso**: en el shell inicial, el `<audio>` y saber cuándo descargar la barra; la barra, Media Session y sus estilos van en un chunk diferido con budget propio, que se descarga la primera vez que suena un episodio. Se mide.
- **Peticiones**: ninguna nueva. El audio se descarga al pulsar reproducir, como ahora.
- **Para quien usa la app**: puede seguir escuchando mientras busca otro episodio u otro podcast, y controlar el audio desde cualquier sección o desde el sistema.
