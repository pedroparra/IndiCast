# Tasks

Cada escenario se implementa con el test primero, con el título exacto del escenario. Aprobación delegada (ver `docs/IA.md`).

## 1. Navegación (`packages/shell-api` y `apps/shell`)

- [x] 1.1 *Store* de ruta, `navigate`, `useRoute` y `Link` en `shell-api` (D2): «Un enlace interno cambia de vista sin recargar la página» y «Un enlace pulsado con una tecla modificadora no se intercepta» (unitarios, jsdom).
- [x] 1.2 `ViewTitle` (D3): «Al navegar, el foco pasa al título de la nueva vista» y «El título del documento nombra la vista» (unitarios), más un test de que la carga inicial no mueve el foco.
- [x] 1.3 Tabla de rutas y casado en el shell, con `RemoteArea` por remote y la vista «Página no encontrada» (D1, D2): unitario del casado y de la vista no encontrada.

## 2. Dominio (`packages/podcasts`)

- [x] 2.1 Paquete con `topPodcasts` y `podcastDetail(id)`, claves versionadas, normalización con guardas y entradas mal formadas descartadas (D4). Unitarios con muestras reales reducidas.
- [x] 2.2 Formatos y utilidades (D4, D5, D6): fecha, duración `h:mm:ss`, comparación sin tildes y `coverUrl`. Unitarios, incluida una URL que no sigue el patrón del CDN.

## 3. Remote `mf-catalog`

- [x] 3.1 Crear `apps/mf-catalog` (puerto 3001, `./App`, budget de 10 KB) y retirarlo de `mf-hello` en `remotes.config.js` (Migration Plan). Verificar: `pnpm build` y `pnpm size` en verde.
- [x] 3.2 Lista (D6): «La vista principal lista los podcasts con portada, título y autor» y «La vista principal dice cuándo se actualizaron sus datos» (unitarios con un cliente de datos de prueba).
- [x] 3.3 Filtro (D5): «Filtrar muestra solo las coincidencias y su número», «El filtro no distingue mayúsculas ni tildes» y «El número de resultados se anuncia sin mover el foco» (unitarios).
- [x] 3.4 Estilos de filas en `packages/ui` (D6), dentro de los 4 KB de CSS, con `content-visibility` emparejado con `contain-intrinsic-size`.

## 4. Remote `mf-podcast`

- [x] 4.1 Crear `apps/mf-podcast` (puerto 3002, `./App` con las dos subvistas, budget de 10 KB y budget diferido de 14 KB para `lazy-purify`). Delta de `performance-budget`: «El saneador diferido cabe en su budget y no cuenta en el del remote» (paso de CI anotado).
- [x] 4.2 Detalle de podcast (D8): «El detalle muestra la barra lateral y los episodios con fecha y duración», «Un podcast fuera del top 100 se muestra sin descripción» y «Un podcast que no existe se explica» (unitarios).
- [x] 4.3 Detalle de episodio (D8): «La barra lateral del episodio enlaza al detalle del podcast», «El reproductor no descarga audio hasta que se pulsa reproducir» (el atributo, en un unitario; la ausencia de descarga, en E2E) y «Un episodio que no existe se explica».
- [x] 4.4 Descripción saneada (D7): «La descripción interpreta su HTML de formato», «Un script o un manejador de eventos de la descripción no llega a la página», «Un enlace javascript: de la descripción no llega a la página» y «Una descripción en texto plano conserva sus saltos de línea» (unitarios por el camino de DOMPurify). Comprobar en Chromium si existe `setHTML` y anotarlo en D7.
- [x] 4.5 Estilos de la barra lateral, la tabla y la descripción en `packages/ui`, dentro de los 4 KB de CSS.

## 5. E2E y comprobación real

- [x] 5.1 Datos de prueba de iTunes generados (`e2e/fixtures/itunes.ts`) y Playwright con los servidores de los dos remotes y la copia de `mf-catalog` en el 3003. Migrar los E2E que usaban `mf-hello` y retirar `apps/mf-hello` (Migration Plan).
- [x] 5.2 E2E de navegación: «Atrás y adelante del navegador cambian de vista», «Abrir directamente la URL de un episodio muestra su detalle», «Navegar entre dos vistas del mismo remote no lo descarga de nuevo» y «Una ruta desconocida muestra una página no encontrada».
- [x] 5.3 E2E del catálogo: «Volver de un detalle conserva el filtro», «Una ráfaga de teclas terminada en Intro filtra la lista», «Las portadas lejos de la pantalla no se descargan al abrir la vista» y «Cada portada se pide al tamaño en que se muestra».
- [x] 5.4 E2E de datos compartidos: «Abrir un episodio desde su podcast no genera peticiones» y «El catálogo y el detalle comparten la petición del top 100», leyendo `__INDICAST_DATA__`.
- [x] 5.5 Comprobación manual con iTunes real contra `pnpm preview`, con un script de Playwright en el scratchpad: las tres vistas se pintan con datos reales y las portadas redimensionadas cargan.

## 6. Budget y cierre

- [x] 6.1 Medir. **Paradas explícitas**: si el shell sube más de 1,2 KB o un remote pasa de 10 KB, parar y revisar. Verificar: `pnpm size` y `pnpm check:shared` en verde, con las cifras anotadas en `design.md`.
- [x] 6.2 knip, README (vistas, cinco cosas que probar, estructura) y `docs/IA.md`. Pasar `bundle-reviewer` y `a11y-reviewer` y aplicar o justificar sus hallazgos.
- [x] 6.3 Comprobación completa: todos los pasos de CI en local y `pnpm spec:coverage --change add-podcast-views`. Verificar: todo en verde.

## 7. Hallazgos de la revisión de accesibilidad

El `a11y-reviewer` rechazó la primera versión con tres hallazgos de gravedad alta. Cada arreglo, con su test primero.

- [x] 7.1 Buscador: el campo manda y la URL le sigue con retraso, y al momento antes de abrir un podcast (D5). Verificar: «Muchas ráfagas de teclas seguidas no bloquean el buscador», con la protección de Chromium activada, y los unitarios del retraso.
- [x] 7.2 Volver atrás: posición y enlace guardados en el historial, restauración antes de pintar, un `lazy` por remote y hueco reservado exacto en la lista (D3). Verificar: «Volver atrás devuelve el foco al enlace que se abrió», unitario y E2E.
- [x] 7.3 Títulos de la tabla en varias líneas (D8). Verificar: «Los títulos de los episodios se leen completos en una pantalla estrecha» a 360 px.
- [x] 7.4 Gravedad media: `key` de la tabla por episodios, aviso de datos guardados en una región viva con «Reintentar», título en la carga y el error del detalle con traspaso del foco, y `focusViewTitle` para los «Reintentar». Verificar: «Datos nuevos iguales no deshacen el orden de la tabla» y los unitarios de cada vista.
- [x] 7.5 Menores: enlaces de vuelta con forma de botón, «Volver a» en el enlace de la barra lateral, ruta «Detalle del episodio», fecha y duración etiquetadas, reproductor antes de la descripción, una sola región de estado en el catálogo, «Borrar filtro» y aviso de enlace externo. Verificar: unitarios de cada vista y E2E de la descripción.
- [x] 7.6 Volver a medir. Se disparó la parada del shell; se recortó y se aceptó el resto, justificado en «Mediciones».

## 8. Segunda revisión de accesibilidad

El `a11y-reviewer` aprobó con cambios los arreglos del grupo 7 y encontró ocho problemas nuevos.

- [x] 8.1 Orden de la tabla en la URL, pintado por React antes de restaurar el foco; duración desconocida al final en los dos sentidos (D8). Verificar: «Volver de un episodio conserva el orden de la tabla» y los unitarios del orden.
- [x] 8.2 Título propio en la carga y el fallo del área de remote (D3). Verificar: unitarios de `RemoteArea`.
- [x] 8.3 Reintentos: el foco se queda en el botón, «Reintentando…», y un nuevo fallo se anuncia; el foco va al título solo si el aviso desaparece con él dentro. Verificar: unitarios de las dos vistas.
- [x] 8.4 Antigüedad y aviso de datos guardados en el episodio, guiones en los títulos de la tabla y flecha visible en los enlaces externos. Verificar: unitario del episodio.
- [x] 8.5 Volver a medir y anotar; documentar el límite conocido de la revalidación con episodios nuevos.

## Workflow follow-up

- Archivar `add-podcast-views` y seguir con `add-error-monitoring`.
