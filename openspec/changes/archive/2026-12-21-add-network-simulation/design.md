# Design

## Context

- **Peticiones de datos.** Todas pasan por el cliente de `packages/data`, que el shell crea una vez en `apps/shell/src/data.ts`. El cliente ya acepta `isOnline` como opción: si `isOnline()` es falso, no sale a la red y sirve lo guardado con su aviso, o el error si no hay nada guardado. Al recibir `online` en `window`, refresca lo caducado que está en pantalla.
- **Remotes.** Todas las cargas pasan por `loadApp` (`apps/shell/src/App.tsx`), tanto las de la ruta como las que adelanta la predicción. `RemoteArea` guarda un `lazy` por remote: un remote ya cargado no se vuelve a pedir.
- **Cabecera.** `<ic-network-status>` muestra «En línea» o «Sin conexión» según `navigator.onLine`, como mensaje de estado, con el icono de sin conexión.
- **Remotes y shell.** Un remote habla con el shell por `ShellContext` (`packages/shell-api`), que hoy solo lleva `appName`.
- **Margen.** Al proponer este cambio: shell inicial 361 B, CSS del shell 42 B, `mf-insights` 1.149 B. `slim-host-sharing` y `add-remote-loading-skeleton` dejaron el shell inicial con 3.137 B.

## Goals / Non-Goals

**Goals:**

- Ver, sin herramientas de desarrollo y también en un móvil, cómo responde la app a una red lenta y a quedarse sin conexión.
- Que no cueste nada con la simulación en «Normal»: ni peticiones ni espera.
- Que no se pueda olvidar activada.

**Non-Goals:**

- Frenar las portadas y el audio, que pide el navegador por su cuenta.
- Simular una velocidad de descarga, pérdida de paquetes o una conexión que va y viene.
- Un service worker: interceptaría también imágenes y scripts, pero es mucho más código y otro ciclo de vida que mantener para una herramienta de prueba.

## Decisions

### D1. El shell guarda el modo y envuelve lo que sale a la red

El modo (`'normal' | 'slow' | 'offline'`) vive en el shell, en dos piezas (D6): `apps/shell/src/network.ts`, en el arranque, lo lee de `sessionStorage`, avisa de cada cambio y descarga la simulación cuando hace falta; `apps/shell/src/simulation.ts`, en un chunk diferido, la hace. Entre las dos envuelven tres cosas:

- **Lo que el cliente de datos manda a la red.** El cliente gana una opción `through(send, signal)` (`packages/data`): cada petición pasa por ella justo antes de salir, con su señal de cancelación, y por defecto es `send()`. El shell le da su `through`: sin simulación descargada, llama a `send` al momento; con ella, pasa por su `gate`. «Sin conexión»: rechaza con un `TypeError`, como `fetch` sin red. «Lenta»: espera 3 s y después llama a `send`. La espera respeta la señal, así que el timeout de 10 s del cliente sigue mandando. El `fetch` sigue dentro de `packages/data`: el shell no lo toca ni lo envuelve.
- **El `isOnline` del cliente.** Falso en «Sin conexión». Así la capa de datos hace lo mismo que sin red de verdad: no sale, sirve lo guardado con su aviso y no reintenta en vano.
- **`loadApp`.** «Sin conexión»: rechaza, y el área del remote muestra su aviso con «Reintentar». «Lenta»: espera 3 s antes de cargar. Un remote que ya estaba cargado sigue funcionando, como en un navegador que se queda sin red con el código ya en memoria. **El remote del control (`mf-insights`) no pasa por la simulación**: si se recargara la pestaña en «Sin conexión» con la página del control abierta, no habría forma de volver a «Normal» sin borrar los datos del sitio. Al cargarlo, el shell descarga también la simulación, para que el control la tenga lista.

Con el modo en «Normal», las tres funciones llaman directamente a la original.

Al pasar de «Sin conexión» a otro modo, el shell emite `online` en `window`: la capa de datos refresca lo caducado que hay en pantalla, como cuando vuelve la red de verdad.

La predicción usa el mismo cliente y el mismo `loadApp`, así que con la red lenta también espera. Es justo lo que interesa ver: lo que se preparó a tiempo se abre al momento.

**Alternativas**: un service worker (Non-Goals); simular solo en el cliente de datos, sin `loadApp` (con «Sin conexión» se seguirían cargando remotes nuevos, que no es lo que pasaría); envolver `globalThis.fetch` (afectaría también a Sentry y a cualquier otro código, y es justo lo que la regla de no hacer `fetch` fuera de `packages/data` quiere evitar); o pasarle al cliente un `fetch` envuelto por el shell (el lint prohíbe nombrar `fetch` fuera de `packages/data`, y con razón: `through` solo deja decidir cuándo sale la petición, no cómo).

### D2. 3 s más por petición

Una espera fija y no una velocidad: es predecible y deja ver cada estado. 3 s bastan para ver el esqueleto con su brillo (dos pasadas en 3,6 s) y la barra de carga, y quedan lejos del timeout de 10 s, así que la petición acaba llegando. Con una velocidad simulada, el tiempo dependería del tamaño de cada respuesta y no se podría simular sin leer el cuerpo por trozos.

### D3. Dura lo que la pestaña

El modo se guarda en `sessionStorage` con la clave `indicast:red`, y el shell lo lee al arrancar. Sobrevive a una recarga, que es como se prueba un arranque sin red. No pasa a otras pestañas ni a la próxima visita. Con `localStorage`, alguien que lo activó para probar podría encontrarse la app «sin conexión» días después. Si `sessionStorage` no está disponible, el modo vive en memoria hasta recargar.

### D4. El control, en `/rendimiento`, con radios nativos

Un bloque a todo el ancho, «Probar con otra red», justo después de las cuatro respuestas: el sitio que le dejó `simplify-performance-page`.

- **Radios nativos en un `fieldset` con `legend`**, y la frase que explica los modos asociada al grupo con `aria-describedby`: quien llega con el tabulador oye qué hace cada opción y que se aplica al momento.
- **Sin el recuadro por defecto del `fieldset`**, con un `style` en el propio control y no en el CSS del shell: solo existe en esta página, y el CSS inicial lo descargan todos.
- **Radios nativos**: Guía `forms` de Modern Web Guidance: «Expose 2 to 5 mutually exclusive options as visible radio buttons when choices are fewer than six». Las flechas cambian de opción y el lector anuncia el grupo y la opción elegida sin JavaScript propio.
- **Cada opción es un `label.ic-row`** con su radio delante, como pide la guía. La clase ya existe: fila de más de 44 px, todo el ancho pulsable y el fondo al pasar el puntero. El único CSS nuevo resalta la fila cuando su radio tiene el foco del teclado, como las filas que son enlaces (`.ic-row:has(:focus-visible)`).
- **Se aplica al momento**, sin botón de confirmar. La guía pide no enviar un formulario al cambiar un radio, pero aquí no hay nada que enviar: es un ajuste de la pestaña que se deshace con otra flecha. Recorrer las opciones con las flechas pasa por «Lenta» de camino a «Sin conexión», y eso no tiene efectos que deshacer.
- **Debajo, una frase** dice qué hace cada modo, que dura lo que la pestaña y que las portadas y el audio no se frenan.
- **El remote lee y cambia el modo por `ShellContext`.** `ShellInfo` gana `network: () => Promise<{ mode(), set(mode), subscribe(listener) }>`: devuelve siempre la misma promesa, que descarga la simulación la primera vez. `mf-insights` la pasa a `use()` (React 19) y lee el modo con `useSyncExternalStore`. Si el shell no lo ofrece (otro host), el bloque no se pinta.

**Alternativas**: botones con `aria-pressed` y la clase `ic-button--primary` en el activo (cero CSS, pero un grupo de botones de alternar que se excluyen entre sí no es lo que el lector espera para una elección única); un `<select>` (esconde las opciones y no llega a 44 px sin estilos propios).

### D5. La cabecera dice que la red es simulada

`<ic-network-status>` gana el atributo `simulated`, con `slow` u `offline`, que pone el shell desde `Header`. `Header` lee el modo de `network.ts` con `useSyncExternalStore`: el modo guardado desde el primer render, sin esperar a la simulación, y cada cambio después:

- `slow`: «Red lenta (simulada)», sin el atributo `offline`.
- `offline`: «Sin conexión (simulada)», con `offline`, para que salga el icono que ya existe.
- Sin el atributo, todo sigue como ahora. Si la red de verdad se cae, gana «Sin conexión»: es la situación más grave.

Los rótulos se pueden cambiar con `slow-label` y `simulated-offline-label`, como los de ahora. El elemento vive en el chunk diferido `lazy-ui` (5 KB de budget, 2,7 KB usados).

### D6. Peso

- **Shell inicial**: este cambio se dio 200 B de los 361 B de margen, y con todo en el inicial costaba 328 B. Por eso la espera, el rechazo y la persistencia van a un chunk diferido (`lazy-network`, budget de 1 KB) que solo se descarga si la pestaña guarda un modo o al abrir `/rendimiento`. En el inicial quedan el modo guardado, la suscripción para la cabecera, `through` e `isOnline`. `simulation.ts` no importa nada de `network.ts`: si lo hiciera, el bundler no podría unir `network.ts` a la entrada y el inicial pagaría 38 B por el módulo suelto.
- **Si la descarga falla**, `loadNetwork` resuelve sin simulación y sigue devolviendo esa misma promesa: lo que sale a la red sale por el camino de siempre y el control no se pinta. Volver a pedirla en cada render haría que `use()` entrara en bucle.
- **CSS del shell**: solo el resaltado de la fila enfocada. Se mide.
- **`mf-insights`**: el bloque del control y su frase.
- **`lazy-ui`**: dos rótulos y un atributo en `<ic-network-status>`.

## Mediciones

2026-12-21, gzip nivel 9, sobre el build con `slim-host-sharing` y `add-remote-loading-skeleton`:

| Pieza | Antes | Después |
| --- | --- | --- |
| Shell inicial | 78.783 B | 79.059 B (+276 B; margen 2.861 B) |
| `lazy-network` (nuevo) | — | 534 B de 1 KB |
| CSS del shell (`pnpm size`) | 4.054 B | 4.059 B (+5 B; margen 37 B) |
| `mf-insights` (`pnpm size`) | 9.091 B | 9.557 B (+466 B; margen 683 B) |
| `lazy-ui` | 2.739 B | 2.799 B (+60 B) |

El inicial cuesta 276 B y no los 200 B que se daba D6: la suscripción de la cabecera y el modo guardado, que antes ponía el atributo desde el chunk diferido tocando el DOM, ahora van en el inicial para que la cabecera lo pinte con React desde el primer render. Hay margen de sobra tras `slim-host-sharing`. Las revisiones quitaron 38 B (un import de `simulation.ts` a `network.ts`) y añadieron 12 B (que una descarga fallida no deje la pestaña sin red).

## Risks / Trade-offs

- [Alguien deja la simulación activa y cree que la app no funciona] → La cabecera dice «(simulada)» en todas las vistas, y el modo desaparece al cerrar la pestaña.
- [Las portadas y el audio siguen cargando «sin conexión»] → La página lo dice debajo del control. Las portadas ya guardadas por el navegador saldrían igual sin red de verdad.
- [La espera envuelve el camino de cada petición] → En «Normal» se llama directamente a la original; un test comprueba que no hay espera.
- [Un remote que hable con otro host no tiene `network`] → El bloque no se pinta.
- [Recargar en «Sin conexión» con `/rendimiento` abierta] → Su remote no pasa por la simulación (D1), así que el control siempre se puede usar para volver a «Normal».

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio; la clave de `sessionStorage` desaparece sola al cerrar la pestaña.
