# Tasks

## 1. Budgets fiables

- [x] 1.1 Escribir primero el test de `size-report` con un `dist` que contiene restos de otro build y un `manifest.json`, y comprobar que falla: «Los restos de builds anteriores no cuentan en el budget».
- [x] 1.2 Activar `output.manifest` (sin prefijo) en shell y remotes y filtrar por `allFiles` en `scripts/size-report.ts` (D9). Verificar: el test de 1.1 pasa y `pnpm size` mide lo mismo con y sin restos en `dist`.

## 2. Paquete `packages/ui`

- [x] 2.1 Crear `packages/ui` (exports de elementos, estilos y tipos de JSX; tsconfig; proyecto de Vitest con jsdom). *Habilitador.* Verificar: `pnpm typecheck` y `pnpm test` pasan con el paquete vacío.
- [x] 2.2 Escribir primero los tests de tokens y registro, y comprobar que fallan: «Los colores del design system cumplen el contraste AA», «Registrar los componentes dos veces no falla» y «El contenido funciona antes de que carguen los componentes».
- [x] 2.3 Implementar `styles.css` (D2, D3), `contrast-pairs.json` y `defineElements()` con la marca `__INDICAST_UI__` (D4). Verificar: los tests de 2.2 pasan.
- [x] 2.4 Escribir primero los tests de `ic-search`, y comprobar que fallan: «Pulsar «/» lleva el foco al buscador», ««/» se escribe con normalidad dentro de un campo de texto» y «Una ráfaga de teclas terminada en Intro se distingue de la escritura manual».
- [x] 2.5 Implementar `ic-search` (D5). Verificar: los tests de 2.4 pasan.
- [x] 2.6 Escribir primero los tests de `ic-sortable-table`, y comprobar que fallan: «Ordenar una columna lo indica en su cabecera y lo anuncia» y «Ordenar conserva las filas existentes».
- [x] 2.7 Implementar `ic-sortable-table` (D6). Verificar: los tests de 2.6 pasan.
- [x] 2.8 Escribir primero los tests de `ic-cover`, `ic-relative-time` e `ic-network-status`, y comprobar que fallan: «Una portada que no carga muestra las iniciales», «La antigüedad se muestra en texto relativo y se actualiza sola», «Todas las antigüedades comparten un temporizador» y «El indicador de conexión cambia al perder la red». Incluir el contraste de las iniciales en los 360 tonos.
- [x] 2.9 Implementar los tres componentes (D7). Verificar: los tests de 2.8 pasan.
- [x] 2.10 Escribir los tipos de JSX para React (`@indicast/ui/react`). *Habilitador.* Verificar: un componente de prueba que usa las cinco etiquetas pasa `pnpm typecheck`.

## 3. Demostración sin framework

- [x] 3.1 Crear `packages/ui/demo` con Rsbuild (D8) y sus servidores `dev`/`preview` en el puerto 3009. *Habilitador.* Verificar: `pnpm --filter @indicast/ui dev` sirve la demo con los cinco componentes.
- [x] 3.2 Escribir los tests E2E sobre la demo: «Los componentes funcionan en una página sin framework», «Los controles miden al menos 44 px» y «El foco del teclado siempre es visible». Verificar: `pnpm e2e` los pasa.

## 4. Integración en el shell

- [x] 4.1 Escribir primero el test de `check-remote-shared` con un remote que empaqueta la marca del design system, y comprobar que falla: «Un remote no empaqueta el design system».
- [x] 4.2 Añadir la marca a la comprobación (D4). Verificar: el test de 4.1 pasa y `pnpm check:shared` sale limpio.
- [x] 4.3 Cargar los estilos en el arranque del shell y los componentes en el chunk diferido `lazy-ui` (D4). Rehacer la cabecera con `ic-header`, `ic-network-status` e `ic-progress` (D10). Verificar: en `pnpm dev` y `pnpm preview` la cabecera sigue la dirección C y el remote de prueba carga.
- [x] 4.4 Escribir el test E2E «El primer render no espera al design system», que retrasa la respuesta del chunk `lazy-ui`. Verificar: `pnpm e2e` lo pasa.

## 5. Budgets y CI

- [x] 5.1 Actualizar `.size-limit.json` (D9): inicial del shell sin `lazy-*`, `lazy-ui` ≤ 5 KB y CSS del shell ≤ 4 KB (8 KB en el plan inicial; ver 5.4). Anotar en CI «El design system cabe en su budget» y «Los estilos iniciales caben en su budget», y añadir al paso de remotes «Un remote no empaqueta el design system». Verificar: `pnpm size` pasa y muestra los tres budgets.
- [x] 5.2 Actualizar knip, el README y `docs/IA.md`. Pasar los subagentes `bundle-reviewer` y `a11y-reviewer` por el diff y aplicar o justificar sus hallazgos. Verificar: `pnpm knip` sale limpio y los veredictos quedan anotados en `docs/IA.md`.
- [x] 5.4 Aplicar los hallazgos de las revisiones (anotados en `docs/IA.md`):
  - bundle: `size-report` falla con un chunk `lazy-*` sin budget; marca del design system en cada clase y en el CSS; lint que impide a los remotes importar el código o los estilos del design system; CSS a 4 KB, justificado en D9; D4 corregido; `--json` con ruta absoluta.
  - accesibilidad: `scroll-padding` bajo la cabecera fija; atajo configurable (`shortcut`) con `aria-keyshortcuts` e ignorado dentro de una ráfaga; el campo queda con el código leído; foco del buscador con contorno de tinta; un `h1` por vista; contenido generado sin texto accesible; barra de carga oculta al árbol de accesibilidad cuando no carga y sin animación con movimiento reducido; foco al área tras «Reintentar»; demo con encabezados reales.
  - Verificar: los tests nuevos fallaban antes de cada corrección; el E2E del foco falla si se quita `scroll-padding`.
- [x] 5.3 Comprobación completa: lint, typecheck, test, size, check:shared, knip, spec:validate, e2e y `pnpm spec:coverage --change add-design-system`. Verificar: todo en verde.

## Workflow follow-up

- Archivar `add-design-system` y seguir con `add-data-layer`.
