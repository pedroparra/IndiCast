# IndiCast

La prueba técnica «Podcaster»: el top 100 de podcasts de iTunes, el detalle de cada podcast y de cada episodio.

**En producción: <https://indicast-delta.vercel.app>.** El shell y cada remote están publicados por separado en Vercel, cada uno en su URL ([cómo se publica](#publicarlo-en-vercel)).

Qué hace la app:

- **[Catálogo](#vistas)**: el top 100 con un filtro inmediato por título y autor, que no distingue mayúsculas ni tildes y se guarda en la URL.
- **[Detalle de podcast y de episodio](#vistas)**: la tabla de episodios, ordenable por fecha y duración, y cada episodio con su botón «Reproducir» y su descripción saneada.
- **[Un reproductor que no se corta](#vistas)**: el episodio sigue sonando mientras se busca otro, con una barra abajo en todas las vistas y los controles del sistema (pantalla de bloqueo, auriculares).
- **[Con mala conexión o sin ella](#capa-de-datos)**: lo descargado se guarda 24 h en el dispositivo, se muestra sin red con un aviso y se refresca al volver la conexión.
- **[Predicción de búsquedas](#predicción-de-búsquedas)**: la app aprende en el dispositivo qué se consulta y prepara el detalle probable antes de que se abra, sin multiplicar la carga del backend.
- **[Monitorización de errores](#monitorización-de-errores)**: Sentry solo se descarga cuando hay un error que enviar, y cada evento dice qué microfrontend falló.
- **[Página de rendimiento](#página-de-rendimiento)**: en la propia app y sin jerga, si va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción, medido en el dispositivo. Las cifras exactas, en un desplegable.

Cómo está construida:

- **[Microfrontends que no se rompen entre sí](#diez-cosas-que-probar)**: un shell carga los remotes en tiempo de ejecución, y si un remote cae no arrastra a los demás.
- **[El peso del bundle como restricción](#comandos)**: budgets gzip que CI hace cumplir en cada cambio, no una optimización para después.

El enunciado de partida está en [`docs/enunciado.md`](docs/enunciado.md); qué hace cada archivo, en [`docs/archivos.md`](docs/archivos.md); cómo se ha usado la IA, en [`docs/IA.md`](docs/IA.md); y las reglas para personas y agentes, en [`AGENTS.md`](AGENTS.md).

## Capturas

El mismo código en escritorio y en el móvil: cada vista se adapta al ancho que recibe. Tomadas el 21 de diciembre de 2026 del build de producción (`pnpm preview`), con datos reales de iTunes, a 1280 × 800 y a 360 × 740.

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/escritorio-catalogo.webp" alt="Catálogo en escritorio: el buscador y los podcasts en tres columnas, numerados del 01 en adelante, con portada, título y autor."></td>
    <td width="50%"><img src="docs/capturas/escritorio-podcast.webp" alt="Detalle de un podcast en escritorio: el enlace «Volver al catálogo» arriba, barra lateral con portada y descripción, y la tabla de episodios con fecha y duración."></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/escritorio-episodio.webp" alt="Detalle de un episodio en escritorio: el enlace «Volver al podcast» arriba, título, fecha y duración, el botón «Pausar» y la descripción; abajo, la barra del reproductor con la portada, el título, el control de posición y sus botones."></td>
    <td><img src="docs/capturas/escritorio-rendimiento.webp" alt="Página de rendimiento en escritorio: cuatro respuestas de dos en dos, cada una con una cifra grande (¿Va rápida?, ¿Cuánto pesa?, ¿Cuánto usa internet? y ¿Acierta la predicción?), el bloque «Probar la app» con la red de la pestaña (Normal, Lenta y Sin conexión) y los botones «Borrar datos guardados» y «Borrar historial», la lista «Qué hace la app para ir rápida» y el desplegable «Detalle técnico», cerrado."></td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%"><img src="docs/capturas/movil-catalogo.webp" alt="Catálogo en el móvil, en una sola columna."></td>
    <td width="25%"><img src="docs/capturas/movil-podcast.webp" alt="Detalle de un podcast en el móvil: el enlace «Volver al catálogo», la cabecera del podcast y la tabla de episodios debajo."></td>
    <td width="25%"><img src="docs/capturas/movil-episodio.webp" alt="Detalle de un episodio en el móvil: el enlace «Volver al podcast», la cabecera del podcast, el título y el botón «Pausar»; abajo, la barra del reproductor con la portada, el título y sus botones."></td>
    <td width="25%"><img src="docs/capturas/movil-rendimiento.webp" alt="Página de rendimiento en el móvil: las respuestas una debajo de otra, con su cifra grande y una frase que la explica."></td>
  </tr>
</table>

## Estado

Terminada y en producción: las tres vistas del enunciado, más el reproductor persistente, el modo sin conexión, la predicción, la monitorización y la página de rendimiento.

- **Tres remotes y un shell**, publicados por separado, con React compartido.
- **77,9 KB gzip de JavaScript inicial** en el shell, React incluido, y menos de 10 KB por remote.
- **Más de 300 tests unitarios** y E2E con Playwright en un Android emulado.
- **Cada escenario de las specs tiene su test**, y CI falla si falta alguno.

El porqué de cada decisión, con sus alternativas y mediciones, está en el `design.md` de cada cambio, en [`openspec/changes/archive/`](openspec/changes/archive/).

## Vistas

| Ruta                         | Remote        | Qué tiene                                                                 |
| ---------------------------- | ------------- | ------------------------------------------------------------------------- |
| `/`                          | `mf-catalog`  | El top 100 con filtro inmediato y «Consultados a menudo»                  |
| `/podcast/{id}`              | `mf-podcast`  | Portada, autor, descripción y tabla de episodios ordenable                |
| `/podcast/{id}/episode/{id}` | `mf-podcast`  | Descripción saneada y botón «Reproducir»                                  |
| `/rendimiento`               | `mf-insights` | Cómo va la app en este dispositivo y controles para probarla con mala red |
| En todas                     | shell         | Cabecera, navegación, aviso de conexión y barra del reproductor           |

- **Al volver, todo sigue como estaba**: el filtro, el orden, el scroll y el foco.
- **De 320 a 1920 px** sin scroll horizontal, con container queries.
- **Accesible**: teclado completo, foco gestionado al navegar y objetivos táctiles de 44 px.
- **Ligera**: router propio, portadas WebP a su tamaño y chunks diferidos para lo que no hace falta al arrancar.

Límites conocidos: iTunes solo devuelve los 20 episodios más recientes, no ofrece transcripciones y no marca el idioma de los textos.

## Capa de datos

`packages/data` es el único sitio desde el que se hacen peticiones; una regla de lint lo garantiza.

- Deduplica: dos MFEs que piden lo mismo comparten una sola petición.
- Guarda 24 h en el dispositivo, funciona sin conexión y refresca en segundo plano.
- Reintenta con esperas aleatorias, para no saturar el backend cuando vuelve la red.
- Registra cada petición con el MFE que la lanzó. Se consulta en la consola con `__INDICAST_DATA__.stats()` y `__INDICAST_DATA__.records()`.

## Predicción de búsquedas

La app aprende qué podcasts se consultan más y prepara el código y los datos del destino probable antes de que se abra.

- Se activa al pulsar o enfocar un enlace, al buscar y con el historial.
- Limita las peticiones especulativas y respeta el ahorro de datos.
- Todo se queda en el dispositivo y se puede borrar desde `/rendimiento`.

## Monitorización de errores

- Recoge los errores desde antes del primer render y los atribuye al MFE que falló.
- El SDK de Sentry solo se descarga si hay un error que enviar.
- No envía datos del usuario ni lo que se escribe en el buscador.
- Se configura por entorno en `/monitoring.config.js`, sin recompilar. Sin DSN, como viene en el repo, no envía nada.

## Página de rendimiento

`/rendimiento` responde sin jerga a cuatro preguntas: si va rápida, cuánto pesa, cuánto usa internet y si acierta la predicción. También permite simular una red lenta o sin conexión y borrar los datos guardados o el historial. Las cifras exactas están en un desplegable: peticiones por MFE, JavaScript por pieza y Web Vitals.

## Probarlo en local

Necesitas **Node 24** y **pnpm 11.4.0** (`corepack enable` lo activa).

```sh
pnpm install --frozen-lockfile
pnpm dev       # desarrollo, sin minificar
pnpm preview   # build de producción, minificado
```

Abre <http://localhost:3000>. Los remotes se sirven en los puertos 3001, 3002 y 3004. Para abrirla desde un móvil de la misma red: `pnpm preview -- --host 0.0.0.0`.

### Publicarlo en Vercel

```sh
pnpm deploy:vercel   # necesita `vercel login`
```

Publica cada remote en su proyecto y, después, el shell con las URLs de todos. Un remote se puede actualizar o revertir sin tocar el shell.

### Diez cosas que probar

1. **Tirar un remote**: arranca solo el shell (`pnpm --filter @indicast/shell dev`). La cabecera sigue y el área del remote ofrece «Reintentar».
2. **Cambiar la URL de un remote** en `apps/shell/dist/remotes.config.js`, con `pnpm preview` en marcha: basta con recargar.
3. **Escuchar y navegar**: reproduce un episodio y busca otro podcast. El audio no se corta.
4. **Filtrar y volver**: filtra, abre un podcast y vuelve. El filtro y el foco siguen en su sitio.
5. **Usar solo el teclado**: «/» lleva al buscador.
6. **Simular una red lenta o sin conexión** en `/rendimiento` y seguir navegando.
7. **Ver la predicción**: escribe el nombre completo de un podcast, espera medio segundo y ábrelo. Aparece sin esperar.
8. **Comprobar que no se repiten peticiones**: abre un podcast por su URL, ve al catálogo y ejecuta `__INDICAST_DATA__.records()`. El top 100 se pidió a la red una sola vez.
9. **Estrechar la ventana**: el catálogo pasa de tres columnas a una sin recargar.
10. **Ver el design system sin React**: `pnpm --filter @indicast/ui dev`, en <http://localhost:3009>.

## Comandos

| Comando                                | Qué hace                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm dev` / `build` / `preview`       | Desarrollo, build de producción y previsualización                             |
| `pnpm lint` / `typecheck` / `format`   | ESLint con reglas de arquitectura, TypeScript estricto y Prettier              |
| `pnpm test`                            | Tests unitarios con Vitest                                                     |
| `pnpm e2e`                             | E2E de Playwright (la primera vez: `pnpm exec playwright install chromium`)    |
| `pnpm size`                            | Budgets gzip: shell ≤ 80 KB, remotes ≤ 10 KB, design system ≤ 5 KB, CSS ≤ 4 KB |
| `pnpm check:shared`                    | Ningún remote empaqueta React, `shell-api` ni el design system                 |
| `pnpm knip`                            | Dependencias, exports y archivos sin usar                                      |
| `pnpm spec:validate` / `spec:coverage` | Specs válidas y con un test por escenario                                      |

## Cómo se trabaja

Con [OpenSpec](AGENTS.md): cada cambio empieza con una propuesta que una persona aprueba, se implementa con el test primero y deja las specs al día en `openspec/specs/`. Los hooks de git pasan lint y formato en cada commit, y tipos y tests en cada push. La configuración de Claude Code, con sus revisores de peso y accesibilidad, está versionada en `.claude/`.

## Estructura

```
apps/shell          host: layout, cargador de remotes, reproductor y avisos de fallo
apps/mf-catalog     remote del catálogo
apps/mf-podcast     remote del detalle de podcast y de episodio
apps/mf-insights    remote de la página de rendimiento
packages/config     configuración compartida y plugins de build
packages/shell-api  contrato entre el shell y los MFEs: contexto, useQuery y router
packages/data       capa de datos
packages/podcasts   consultas de iTunes, formatos y datos de prueba
packages/ui         design system: Web Components sin librería
scripts/            budgets, cobertura de specs, comprobación de remotes y despliegue
e2e/                E2E de Playwright, con iTunes simulado
openspec/           specs y cambios
docs/               enunciado, qué hace cada archivo, uso de la IA y capturas
```
