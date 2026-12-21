# Design

## Context

- El shell ocupa 73,1 KB gzip de 80, y casi todo es React y ReactDOM. Lo que entre en el JavaScript inicial compite con la capa de datos y el router, que llegan después.
- Los remotes tienen 10 KB cada uno: el design system no puede empaquetarse en cada uno.
- La dirección visual C («Utilitario») está fijada en los bocetos:
  - colores: tinta `#0B0D10`, papel `#FFFFFF`, lienzo `#ECEEF1`, líneas `#D5D9DF`, texto secundario `#4A5260`, foco y acento `#FFD21F`;
  - filas de 64 px, cifras en monoespaciada y barra de carga amarilla de 3 px;
  - atajo «/» para buscar.
- Guías de plataforma consultadas (modern-web-guidance): `web-components`, `custom-elements`, `sortable-table`, `dynamic-sort`, `defer-rendering-heavy-content`.
- jsdom, que usan los tests unitarios, no implementa `ElementInternals.states`, `moveBefore()` ni `setHTML()`. Comprobado con un script contra el jsdom del repo.

## Goals / Non-Goals

**Goals:**

- Un design system que cualquier MFE use con HTML estándar, sin adaptadores y sin descargarlo más de una vez.
- Que el primer render no dependa del JavaScript del design system.
- Cada garantía de accesibilidad comprobada por un test (contraste, objetivos táctiles, foco).

**Non-Goals:**

- Un catálogo exhaustivo de componentes: solo los que piden las vistas y aportan comportamiento. Lo puramente visual es CSS.
- *Server-side rendering* o Declarative Shadow DOM: la app es una SPA.

## Decisions

### D1. Web Components sin librería, en light DOM

- **Qué**: cinco *custom elements* escritos con las APIs del navegador:
  - `ic-search`, `ic-sortable-table`, `ic-cover`, `ic-relative-time` e `ic-network-status`;
  - en *light DOM*: envuelven HTML nativo (`<input>`, `<table>`, `<img>`) y le añaden comportamiento, sin reimplementarlo.
- **Por qué light DOM**:
  - el contenido es visible, operable y accesible antes de que llegue el JavaScript (mejora progresiva);
  - las asociaciones `label`/`id` y los formularios funcionan sin cruzar fronteras de sombra;
  - los estilos globales del design system se aplican sin JavaScript.
- **Por qué custom elements y no componentes de React**: la guía `web-components` lo reserva para «a design-system primitive shared across apps or frameworks», que es justo el caso. Un MFE en otro framework, o una página servida por backend, usa las mismas etiquetas. Lo que no tiene comportamiento (cabecera, listas, botones, avisos) se queda en clases CSS, como recomienda la misma guía.
- **Alternativas**:

  | Alternativa | Coste | Por qué no |
  | --- | --- | --- |
  | Lit 3.3.3 | **5,6 KB gzip** (5.756 B) solo la librería, medido con el Rspack del repo | Supera por sí sola el budget de todo el design system (5 KB). |
  | Shadow DOM | 0 KB | El contenido no se ve hasta que se registra el componente, y `label`/`aria-*` no cruzan la frontera de sombra. |
  | Componentes de React en un paquete compartido | 0 KB extra | Ata cada MFE a React y a su versión: contradice el objetivo. |
  | Stencil | Sin medir | Añade un compilador y un runtime propio para cinco componentes; no compensa. |

### D2. Estilos: tokens en CSS y capas en cascada

- `packages/ui/src/styles.css`, organizado en `@layer tokens, base, components` (Baseline desde 2022):
  - tokens como *custom properties*;
  - reset mínimo;
  - foco visible amarillo de 3 px;
  - piezas con prefijo `ic-` (`ic-header`, `ic-progress`, `ic-list`, `ic-row`, `ic-table`, `ic-button`, `ic-alert`, `ic-meta`, `ic-visually-hidden`).
- El estado que solo afecta al estilo se expone con atributos (`data-state="failed"`, `offline`). La guía prefiere los estados personalizados (`:state()`), pero no da su estado Baseline y jsdom no los implementa.
- Los pares de color se declaran en `src/contrast-pairs.json`, y un test calcula su contraste a partir de los valores reales de `styles.css`.
- **Alternativas**:
  - CSS-in-JS: coste en runtime y en cada remote.
  - CSS modules por MFE: duplica estilos por remote.
  - Estilos dentro de cada componente: no se aplican hasta que hay JavaScript.

### D3. Tipografía del sistema, con cifras tabulares

- `system-ui` para el texto y `ui-monospace` para las etiquetas técnicas, con `font-variant-numeric: tabular-nums` para alinear cifras: 0 KB.
- **Alternativa**: IBM Plex Mono para las cifras, como en los bocetos (~12 KB woff2 según la nota del boceto; no medido). Un archivo más que descargar en cada dispositivo sin beneficio funcional.

### D4. Carga única desde el shell

- **Estilos**: el shell importa `@indicast/ui/styles.css` en su arranque. Van con el CSS inicial.
- **Componentes**: justo después de lanzar el primer render, el shell hace `import(/* webpackChunkName: "lazy-ui" */ '@indicast/ui')` y llama a `defineElements()`. La descarga va en paralelo al render y no lo bloquea: lo comprueba un E2E que retiene el chunk.
  - `defineElements()` es idempotente: comprueba `customElements.get()` antes de cada `define()`.
  - Al registrarse, el navegador «mejora» los elementos que ya estaban en la página.
- **Remotes**: usan las etiquetas y solo importan tipos (`import type`). Tres defensas, porque una sola se podía esquivar:
  - **Lint**: en `apps/*` salvo el shell, `@typescript-eslint/no-restricted-imports` rechaza importar el código de `@indicast/ui` (permite `import type`) y `@indicast/ui/styles.css`.
  - **Marca en el JS**: cada clase lleva `static brand = '__INDICAST_UI__'`, que el minificador no elimina. Antes la marca solo estaba en `defineElements()`, y un remote que importara una sola clase la esquivaba (794 B sin marca, medido por el revisor de bundle). `scripts/check-remote-shared.ts` la busca junto a las de `sharedMarkers`.
  - **Marca en el CSS**: un remote puede usar los tokens (`var(--ic-ink)`), pero no definirlos. El check busca `--ic-ink:` en los `.css` de cada remote.
- **Alternativas**:
  - Compartirlo por el *share scope* de Module Federation: solo sirve a consumidores de MF, y `customElements` ya es un registro global único.
  - Que cada MFE lo importe y lo registre: duplica bytes por remote y compite por registrar la misma etiqueta.

### D5. `ic-search`: atajo «/» y ráfagas de teclas

- **Atajo «/»**:
  - un `keydown` en `document`, añadido en `connectedCallback` y retirado en `disconnectedCallback` (la guía `custom-elements` recuerda que `connectedCallback` puede ejecutarse más de una vez);
  - se ignora si el foco está en un campo editable (`input`, `textarea`, `select`, `contenteditable`) o hay modificadores;
  - **se puede cambiar o desactivar** con el atributo `shortcut` (`shortcut="F2"`, `shortcut=""`), como exige WCAG 2.1.4 para los atajos de un carácter. El campo anuncia el atajo vigente con `aria-keyshortcuts`. Lo detectó la revisión de accesibilidad;
  - **dentro de una ráfaga no es el atajo**: si la tecla anterior llegó hace menos de `scan-max-interval` ms, «/» forma parte de una ráfaga (`AB/2026/CD`). Sin esta regla, el atajo robaba el foco a mitad de la ráfaga y se emitía `2026/CD`.
- **Ráfagas de teclas**: un dispositivo que teclea un código de una vez se comporta como un teclado muy rápido.
  - El componente guarda el instante (`performance.now()`) de cada tecla imprimible del `<input>`.
  - Al llegar Enter, si hay al menos `scan-min-length` caracteres (4 por defecto) y ningún intervalo supera `scan-max-interval` ms (35 por defecto), emite `ic-scan` con `detail.code`, que burbujea.
  - Además impide el Enter por defecto.
  - **El campo queda con exactamente el código recibido**, aunque hubiera texto escrito a mano antes: lo que ve la persona es lo que se busca. El valor se asigna con el setter nativo y se avisa con un evento `input`, para que React (o cualquier framework que controle el campo) se entere.
  - **Una ráfaga que empezó fuera del campo no se emite**: sería un código incompleto.
  - Los umbrales son atributos porque dependen del dispositivo.
- **React**: React 19 conecta la prop `onic-scan` como listener de `ic-scan`. Lo comprueba un test que renderiza los componentes con React (`packages/ui/src/react.test.tsx`).

### D6. `ic-sortable-table`: ordenación según la guía, con un listener delegado

- **Cabeceras**: botones dentro de `th scope="col"`.
  - `aria-sort` solo en la columna ordenada, nunca `none`.
  - `aria-description="Ordenable"` en los botones, si el consumidor no la pone.
  - El tipo de columna se declara con `data-type` (`number`, `date`, `text`).
- **Valores**: se comparan con `data-value` si existe, o con el texto de la celda; el texto, con `Intl.Collator('es', { numeric: true, sensitivity: 'base' })`.
- **Reordenación**: se mueven los `<tr>` existentes con `moveBefore()`, o con `append()` si no existe (guía `dynamic-sort`). Nunca se recrean.
- **Anuncio**: un único párrafo `role="status"`, visualmente oculto, creado una vez.
- **Desviación consciente**: la guía propone *invoker commands* (`commandfor`/`command`), Baseline solo desde el 2025-12-12. Su propio respaldo ya es un `click`. Un único `click` delegado en el elemento es equivalente, funciona en todo Baseline y no obliga a poner un `id` a la tabla.
- **Convivencia con frameworks**: el componente reordena el DOM. El framework que pinte las filas no debe volver a reordenarlas por su cuenta y, si cambian los datos, debe volver a montar la tabla (en React, con una `key` nueva). Es el contrato documentado del componente.
- **Sin *view transitions***: animar no aporta en un móvil modesto y la guía permite omitirlo.

### D7. `ic-cover`, `ic-relative-time` e `ic-network-status`

- **`ic-cover`**: envuelve un `<img>`.
  - Si la imagen falla (o ya había fallado al registrarse: `complete` con `naturalWidth` 0), pone `data-state="failed"`.
  - Calcula las iniciales a partir de `label` (hasta tres caracteres) y un tono a partir de un hash del título.
  - El fondo es `hsl(tono 45% 30%)` con texto blanco. Un test recorre los 360 tonos y comprueba un contraste ≥ 4,5:1.
- **`ic-relative-time`**: escribe un `<time datetime>` con `Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' })` y pone la fecha completa en `title`.
  - Todas las instancias se registran en un único `Set` con un `setInterval` de 30 s, que se crea con la primera y se detiene al irse la última.
  - Se refresca también al volver a la pestaña (`visibilitychange`).
- **`ic-network-status`**: lee `navigator.onLine` y los eventos `online`/`offline`.
  - Muestra el texto, con los rótulos configurables por atributo, refleja el atributo `offline` y pone `role="status"` si el consumidor no ha puesto otro rol.

### D8. Página de demostración sin framework

- `packages/ui/demo/`: HTML puro, más un script que llama a `defineElements()`, compilado con el Rsbuild del repo (puerto 3009).
- Los tests E2E la usan para los escenarios de independencia del framework, objetivos táctiles y foco.
- Como prueba adicional, comprueban que su JavaScript no contiene la marca de React.

### D9. Budgets fiables

- **Manifiesto**: shell y remotes generan `dist/manifest.json` (`output.manifest` de Rsbuild, sin prefijo). `size-report` descarta cualquier archivo de `dist` que no esté en su `allFiles`. Turborepo restaura su caché encima de `dist` sin limpiarlo, así que este filtro es lo único que garantiza medir el build actual.
- **Carga diferida**: lo que el shell carga después del primer render se nombra `lazy-<pieza>`.
  - El budget inicial excluye `static/js/async/lazy-*.js`.
  - Cada pieza diferida tiene budget propio: `lazy-ui` ≤ 5 KB.
  - `size-report` falla si un chunk `lazy-*` de cualquier build no lo cuenta ningún budget: una pieza diferida nueva no puede quedarse sin medir.
- **CSS**: todo el CSS del shell que no sea `lazy-*` ≤ 4 KB. Mide 2,1 KB; el límite deja margen para el doble y no más, porque el CSS inicial bloquea el primer render (el JS diferido, no). La propuesta inicial decía 8 KB sin justificarlo; lo señaló la revisión de bundle.

### D10. Cabecera del shell

- Usa `ic-header`:
  - el título «INDICAST» enlaza a `/`;
  - a la derecha, `ic-network-status`;
  - debajo, la barra `ic-progress`, que de momento solo se activa mientras carga un remote. La capa de datos la alimentará en su cambio.
- **El `h1` lo pone cada vista**, no el shell: es quien sabe de qué trata la página («Top 100», el nombre del podcast). La marca es un enlace, no un encabezado. Un E2E comprueba que el shell con un remote montado tiene un único `h1`.
- **La cabecera fija no tapa el foco**: `html { scroll-padding-block-start }` reserva su altura al hacer scroll hacia el elemento enfocado (WCAG 2.4.11). El E2E del foco recorre la página hacia delante y hacia atrás en una pantalla baja y comprueba con `elementFromPoint` que nada lo tapa; sin esa regla, falla.
- **Foco**: contorno de tinta más halo amarillo sobre fondo claro; contorno amarillo sobre la cabecera oscura (13:1). El buscador lo dibuja en su contenedor (`.ic-field:focus-within`), con el mismo patrón.
- **Tras «Reintentar»**, el foco pasa al área del remote (`tabIndex={-1}`) en lugar de perderse en `<body>`.

## Risks / Trade-offs

- **[Un framework reordena filas que el componente ya movió]** → Contrato documentado en D6: no reordenar por fuera y volver a montar la tabla con datos nuevos. Las vistas lo prueban.
- **[Los umbrales de ráfaga no encajan con el dispositivo real]** → Son atributos configurables. Pregunta abierta (ver abajo).
- **[Otro equipo define una etiqueta con el mismo nombre]** → Prefijo `ic-`. `defineElements()` no sobrescribe una etiqueta ya definida, pero si la definió otro código con otra clase, gana la primera: hay que coordinar el prefijo entre equipos.
- **[CSS global que un MFE pisa]** → Capas en cascada y prefijo `ic-`. Los MFEs no traen CSS global propio.
- **[Ventana sin mejoras mientras llega `lazy-ui`]** → Buscar, leer la lista y la tabla funcionan sin él. Solo el atajo, la detección de ráfagas y la ordenación esperan a que llegue el chunk.

## Migration Plan

No aplica: el shell es el único consumidor actual. Rollback = revertir el cambio.

## Open Questions

- ¿Con qué cadencia envían los caracteres los dispositivos que teclean un código de una vez? Solo afecta a los valores por defecto de `scan-max-interval`.
- ¿Esos dispositivos envían eventos de teclado con `key` real? Si uno integrado (por ejemplo, vía IME) envía `key === "Unidentified"`, la detección basada en `keydown` no lo vería y habría que escuchar también `beforeinput`/`input`. Necesita un dispositivo real.
- ¿Tienen tecla «/» todos los teclados físicos? Si no, el atajo se cambia con `shortcut`.
