# Design

## Context

- El shell usa `ModuleFederationPluginV1` solo con `shared` (`hostShared`), sin `remotes` ni `exposes` (add-foundation, D2): los remotes los carga `apps/shell/src/remotes/loader.ts`, que inyecta su `remoteEntry.js`, inicializa el share scope (`__webpack_init_sharing__`) y se lo pasa a `init`.
- Con `shared`, el plugin hace dos cosas en el host: **provee** cada dependencia en el share scope y la **consume** desde él, con el código que compara rangos de versiones y carga el módulo elegido. Ese consumo obliga a un límite asíncrono en la entrada (`import('./bootstrap')`) para negociar antes de evaluar React.
- Medido sobre el build de producción (gzip, nivel 9): la entrada `index.js` pesa 4.701 B, y el shell inicial, 81.552 B de un budget de 81.920 B.

## Goals / Non-Goals

**Goals:**

- Que el host no cargue código que no usa.
- Que React, el contrato del shell y la entrada se pidan a la vez.

**Non-Goals:**

- Cambiar los remotes o el cargador.
- Bajar el budget del shell: el margen es para `add-remote-loading-skeleton`, `add-network-simulation` y el reproductor persistente. Si al terminarlos sobra, se baja en un cambio que modifique la spec, como fija add-foundation.

## Decisions

### D1. El host solo provee: `ProvideSharedPlugin`

`apps/shell/rsbuild.config.ts` cambia `ModuleFederationPluginV1({ name: 'shell', shared })` por `rspack.sharing.ProvideSharedPlugin({ provides: hostProvides({ dev }) })`. `hostProvides` (`packages/config/mf-shared.js`) sale de las mismas claves que `hostShared`, cada una con `eager: true`: el shell ya las carga al arrancar.

El share scope queda igual: cada dependencia con su versión (React 19.3.1) y una fábrica que devuelve el módulo del propio host. Un remote que la consume recibe esa instancia, así que React y el contexto del shell siguen siendo uno. Los remotes siguen declarando `singleton` y la versión requerida: si un día el shell trajera otro React mayor, el remote fallaría en alto como hasta ahora.

**Alternativas**: dejar el plugin y bajar el peso por otro lado (no hay otra pieza de este tamaño que sobre); quitar la versión requerida de lo compartido (el plugin sigue cargando el código de consumo, y se pierde el aviso en los remotes).

### D2. Sin límite asíncrono en la entrada

Sin consumo no hay nada que negociar antes de evaluar React. `src/index.ts` importa `./bootstrap` directamente. `lib-react`, `lib-shell-api` y la entrada pasan a ser chunks iniciales que el HTML pide con `defer`, los tres a la vez. Antes, el navegador descargaba y ejecutaba la entrada, y solo entonces pedía React y el arranque.

### D3. `check:shared` vigila el host

`scripts/check-remote-shared.ts` gana `findHostSharingIssues`, que comprueba sobre `apps/shell/dist`:

- que la entrada registra cada dependencia de `hostShared` en el share scope (`name:"react"`, etc.);
- que no contiene `requiredVersion`, rastro de los datos con que el runtime de consumo elige versión;
- que el HTML pide `lib-react` y `lib-shell-api` con su propio `<script>`.

Si alguien vuelve a poner `shared` en el host, CI falla.

## Mediciones

Build de producción, gzip nivel 9, suma de los chunks iniciales del shell:

| Pieza | Antes | Después |
| --- | --- | --- |
| Entrada (`index.js`) | 4.701 B | ver total |
| Shell inicial | 81.552 B | 78.512 B (−3.040 B) |
| `lazy-ui`, `lazy-predict`, `lazy-monitoring` | 2.739, 1.533, 19.169 B | sin cambios |

Unos 2.270 B son el runtime de consumo. El resto es el chunk asíncrono del arranque, con su envoltorio y su carga, que desaparece con D2.

## Risks / Trade-offs

- [Un remote consume antes de que el host registre lo compartido] → El cargador llama a `__webpack_init_sharing__('default')` antes de cada `init`, igual que antes; con `eager`, el registro es síncrono.
- [El modo desarrollo] → `hostProvides({ dev: true })` añade `react/jsx-dev-runtime`, como `hostShared`.
- [Se pierde la comprobación de versión en el host] → En el host nunca la hubo de verdad: provee una sola versión y la consume él mismo. La comprobación que importa sigue en los remotes.

## Migration Plan

Sin migración: los remotes ya desplegados siguen funcionando, porque el share scope que reciben es el mismo. Para deshacerlo basta con revertir el cambio.
