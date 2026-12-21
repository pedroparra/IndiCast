# Design

## Context

- `RemoteArea` (`apps/shell/src/remotes/RemoteArea.tsx`) envuelve cada remote en un `Suspense`. Su fallback, `RemoteLoading`, pinta un `ViewTitle` con el rótulo de la ruta y un `<p role="status">` con «Cargando {rótulo}…», y enciende la barra de carga de la cabecera.
- El catálogo, mientras espera sus datos, pinta: un `section.ic-panel` con su `ViewTitle` y el `<ic-search>`, una fila `.ic-meta` con el estado «Cargando podcasts…» y una `ol.ic-list.ic-skeleton` con doce filas (`add-loading-feedback`, D1).
- Shell inicial con 3.408 B de margen tras `slim-host-sharing` (con 361 B cuando se propuso este cambio); CSS del shell con 42 B.

## Goals / Non-Goals

**Goals:**

- Que la primera pantalla del catálogo tenga forma desde el primer instante, también con red lenta.
- Que al llegar el remote nada cambie de sitio.

**Non-Goals:**

- Esqueletos del shell para las rutas del detalle (ver Proposal).
- Compartir el marcado del esqueleto entre el shell y el remote.

## Decisions

### D1. La ruta declara su esqueleto; `RemoteLoading` lo pinta

La tabla de rutas (`routes.tsx`) gana un campo opcional `loading` con lo que se pinta mientras llega el remote. Solo lo tiene la ruta del catálogo. `RemoteLoading` pinta `loading` si existe y, si no, el aviso de ahora. La barra de carga de la cabecera se enciende igual en los dos casos.

**Alternativas**: un esqueleto genérico para todas las rutas (en el detalle tendría la forma equivocada y saltaría al llegar el remote); dejar que cada remote exponga su esqueleto (el remote es justo lo que no ha llegado todavía).

### D2. El mismo armazón que el catálogo, con sus clases

- **El título** es el del catálogo, «Top 100 de podcasts de música», y no el rótulo de la ruta: con otro texto, a 360 px uno ocupa una línea y el otro dos, y todo lo de debajo saltaría. Es un `ViewTitle`, así que recibe el foco al navegar y nombra el documento, como ahora.
- **El hueco del buscador** es un `<ic-search>` con su etiqueta y un `.ic-field` vacío, dentro de un contenedor `aria-hidden` e `inert`. Tiene la forma exacta del buscador sin una regla de CSS nueva. Sin `<input>` dentro, el componente no hace nada: el atajo «/» y el toque en el recuadro no encuentran campo. No hay un campo falso que se coma lo que se teclea; el de verdad llega con el remote.
- **La fila de estado** es `.ic-meta` con `<p role="status">Cargando podcasts…</p>`, el mismo texto que el catálogo.
- **Las filas** son las doce del esqueleto del catálogo, con las mismas clases, pero quietas (`animation: none` en línea). El brillo del catálogo empieza de cero cuando llega su remote; si el armazón brillara también, con red lenta habría movimiento hasta 7 s seguidos, más de los 5 s de WCAG 2.2.2. Así solo brilla el del catálogo, 3,6 s como mucho.
- **El hueco del buscador va atenuado** (`opacity: 0.6`): sin atenuar era idéntico al campo de verdad y parecía que se podía escribir. Funciona también con colores forzados, a diferencia de cambiar el color del borde.

El marcado se repite en el shell y en el remote (unos 100 B en cada uno). Un E2E compara las posiciones del título y de la primera fila antes y después de llegar el remote, así que si uno cambia sin el otro, falla.

**Alternativas**: compartirlo desde `@indicast/shell-api` (el contrato entre shell y remotes no debe saber cómo es el catálogo); un hueco de buscador hecho con huesos (no hay un hueso de 52 px sin CSS nuevo, y al CSS le quedan 40 B).

### D3. Peso

Se mide el shell inicial antes y después y se anota abajo.

**Mediciones** (2026-12-21, gzip nivel 9, sobre el build con `slim-host-sharing`): shell inicial de 78.512 B a 78.783 B (+271 B, con los huesos quietos y el hueco atenuado de la revisión de accesibilidad). CSS del shell sin cambios (4.054 B). El remote del catálogo no cambia. Es más de los «unos 100 B» que estimaba D2: el armazón entero, con el buscador, la fila de estado y la lista, comprime peor que solo las filas; queda cerca de los ≈300 B de la propuesta.

## Risks / Trade-offs

- [El esqueleto del shell y el del catálogo se desincronizan] → El E2E de posiciones falla si se mueven.
- [Se toca el hueco del buscador y no pasa nada] → Va atenuado, así que no parece un campo, y dura lo que tarda en llegar el remote. Con red lenta, la barra de carga de la cabecera dice que algo está llegando (con colores forzados no se ve: es anterior a este cambio y queda anotado en `docs/IA.md`).

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio.
