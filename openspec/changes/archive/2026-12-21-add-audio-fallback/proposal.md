# Proposal

## Why

Al probar la app en local, el audio de un episodio no sonaba: el botón de reproducir quedaba gris, en 0:00, sin ninguna explicación. La causa estaba fuera de la app. El audio de ese podcast pasa primero por `verifi.podscribe.com`, un servicio que mide escuchas para anunciantes, y el navegador de la persona (Brave, con su protección contra rastreadores activa) lo bloquea: la lista pública EasyPrivacy tiene la regla `||podscribe.com^$third-party`. Con el dominio bloqueado, el `<audio>` falla con el error 4 (origen no admitido) y el reproductor nativo no dice nada.

Lo que sí es de la app es el silencio. Un control que no responde y no explica por qué deja a quien lo usa sin saber si es su red, su navegador o la app, y sin otra forma de llegar al audio.

## What Changes

- **Si el audio no se puede cargar, la vista lo dice** junto al reproductor, en un aviso que el lector de pantalla anuncia: «No se ha podido cargar el audio. Puede que un bloqueador de anuncios o la red lo impidan.»
- **Un enlace para abrirlo en otra pestaña**, con la misma URL. Abierto como página, el audio ya no es un recurso de terceros, así que las reglas `$third-party` como la de EasyPrivacy no lo bloquean. También sirve si el fallo es de la red y ha vuelto.
- **El aviso es de cada episodio**: al pasar a otro, desaparece.
- **Sin dependencias ni CSS nuevo**: reutiliza el aviso (`.ic-alert`) y el botón (`.ic-button`) del design system.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `podcast-detail`: el requisito «Detalle de episodio» añade qué pasa cuando el audio no se puede cargar, con un escenario nuevo.

## Fuera de alcance

- Quitar los intermediarios de medición de la URL (podscribe, podtrac y similares) para ir directo al archivo: rompe la medición de quien publica el podcast y depende de formatos de URL que cambian.
- Un reproductor propio: el nativo funciona con teclado y lector de pantalla y no pesa nada.
- Reintentar el audio automáticamente.
- Episodios sin URL de audio en los datos de iTunes.

## Impact

- `apps/mf-podcast/src/App.tsx`: el reproductor del episodio escucha el error del `<audio>` y muestra el aviso con el enlace.
- `apps/mf-podcast/src/App.test.tsx` y `e2e/podcast-views.spec.ts`: el aviso en jsdom y con un audio bloqueado de verdad en Chromium.
- `openspec/specs/podcast-detail/spec.md`: el requisito «Detalle de episodio».
- Peso: unos cientos de bytes en `mf-podcast`, que tiene 1,8 KB de margen.
- Documentación: README y `docs/IA.md`.
