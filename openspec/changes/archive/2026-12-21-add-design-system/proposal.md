# Proposal

## Why

Las vistas del enunciado necesitan una base visual y de interacción común antes de escribirse. Si cada microfrontend resuelve por su cuenta la búsqueda, las tablas, las portadas o el estado de la conexión, el peso se multiplica por remote y la experiencia diverge. Además, se pidió demostrar que los componentes no dependen de un framework: un MFE escrito en otro framework tiene que poder usar exactamente los mismos.

De paso, al medir el shell apareció un fallo de la base: la caché de Turborepo restaura `dist` sin limpiarlo, y el budget puede contar archivos de builds anteriores.

## What Changes

- **Nuevo paquete `packages/ui`**: el design system de IndiCast en la dirección visual C («Utilitario»): alto contraste, filas densas, cifras tabulares y foco amarillo muy visible.
  - **Tokens y estilos en CSS** (colores, tipografía del sistema, espaciado, objetivos táctiles) y estilos de las piezas que no necesitan JavaScript: cabecera, barra de carga, listas, tablas, botones y avisos.
  - **Cinco Web Components sin librería**, en *light DOM*, que mejoran HTML nativo en vez de reimplementarlo:
    - `ic-search`: atajo «/» y detección de ráfagas de teclas terminadas en Intro (un código pegado o un dispositivo que teclea).
    - `ic-sortable-table`: ordenación accesible de una tabla.
    - `ic-cover`: portada con iniciales si la imagen no carga.
    - `ic-relative-time`: antigüedad del dato en texto relativo, con un único temporizador compartido.
    - `ic-network-status`: estado de la conexión.
  - Tipos de JSX para usarlos desde React sin adaptadores.
  - **Página de demostración en HTML puro**, sin React, que prueba la independencia del framework (`pnpm --filter @indicast/ui dev`).
- **El shell carga el design system una sola vez**: los estilos con el CSS inicial; los componentes, en un chunk diferido que no bloquea el primer render. Los remotes usan las etiquetas sin empaquetar el código, y la comprobación de remotes lo vigila.
- **Cabecera del shell** con la dirección C: título que enlaza al inicio, estado de la conexión y barra de carga.
- **Budgets**:
  - Se miden solo los archivos del build actual, según el manifiesto que genera Rsbuild; los restos de builds anteriores dejan de contar.
  - El código de carga diferida sale del budget inicial del shell y recibe uno propio.
  - Budget nuevo para los estilos iniciales.
- **Dependencias de runtime nuevas: ninguna.** Se midió Lit 3.3.3: 5,6 KB gzip solo la librería, más que el budget de todo el design system (5 KB). Los cinco componentes se escriben con las APIs del navegador (`customElements`, `ElementInternals`, `Intl`).

## Capabilities

### New Capabilities

- `design-system`: los componentes y estilos compartidos por todos los microfrontends. Cubre independencia del framework, mejora progresiva, uso con teclado físico y entrada rápida, accesibilidad (contraste y objetivos táctiles), alternativas sin conexión y la carga única desde el shell.

### Modified Capabilities

- `performance-budget`: el budget mide solo el build actual; el JavaScript de carga diferida queda fuera del budget inicial y recibe uno propio, igual que los estilos iniciales.

## Fuera de alcance

- Vistas del enunciado, router y capa de datos: cambios `add-data-layer` y `add-podcast-views`.
- Tema oscuro e internacionalización a otros idiomas: los textos por defecto están en español.
- Webfonts: se usa la tipografía del sistema (0 KB), con cifras tabulares.
- Animaciones de reordenación con *view transitions*: en móviles modestos se prioriza la respuesta inmediata.

## Impact

- **Código nuevo**: `packages/ui` (elementos, estilos, tipos de JSX, demo) y tests.
- **Código modificado**: `apps/shell` (carga del design system, cabecera), `scripts/size-report.ts` (manifiesto), `scripts/check-remote-shared.ts` y `packages/config/mf-shared.js` (marca del design system), `.size-limit.json`, `packages/config/eslint/architecture.js` (imports prohibidos en remotes), `playwright.config.ts` y la config de Rsbuild de shell y remotes (manifiesto).
- **Dependencias de runtime**: ninguna nueva.
- **Dependencias de desarrollo**: ninguna nueva; la demo usa el Rsbuild que ya está en el repo.
