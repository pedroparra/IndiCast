# Proposal

## Why

En una app con microfrontends es habitual que haya peticiones que se repiten sin que nadie sepa de dónde vienen. Es lo esperable si cada equipo pide sus datos por su cuenta:
- dos MFEs que necesitan lo mismo lo piden dos veces;
- `StrictMode` de React monta dos veces cada componente en desarrollo;
- sin atribución, nadie puede decir qué MFE lanzó cada petición.

Con muchos usuarios a la vez, cada duplicado se multiplica sobre los backends compartidos.

El enunciado ya lo anticipa: el detalle de un podcast necesita su descripción, que solo viene en el top 100. El catálogo y el detalle piden, por tanto, el mismo recurso.

La regla de lint que prohíbe `fetch` fuera de `packages/data` ya existe desde `add-foundation`. Falta la capa de datos a la que obliga.

## What Changes

- **Nuevo paquete `packages/data`**: un cliente de datos que el shell crea una sola vez y comparte con todos los MFEs.
  - **Deduplicación**: las peticiones al mismo recurso que coinciden en el tiempo comparten una sola petición de red.
  - **Caché persistente** con antigüedad máxima por recurso (24 h para el enunciado), que sobrevive a recargas.
  - **Datos guardados mientras se refresca**: un recurso caducado se muestra con su antigüedad mientras se pide de nuevo.
  - **Sin conexión**: si la red falla, se siguen mostrando los últimos datos guardados, marcados como desactualizados. No se intenta la red sin conexión; al recuperarla, o al volver a la app tras un rato en segundo plano, se refresca lo caducado que esté en pantalla.
  - **Reintentos** con espera creciente y aleatoria (*backoff* con *jitter*) ante fallos transitorios, y tiempo máximo por petición.
  - **Peticiones condicionales** (`If-None-Match`) cuando el servidor da `ETag`.
  - **Atribución**:
    - cada petición queda registrada con el MFE que la lanzó, su resultado (red, caché, compartida, guardada o error) y su duración;
    - se señalan la misma URL pedida con claves distintas y las peticiones que no pasan por la capa de datos.
  - **Cabeceras de atribución** (`X-IndiCast-MFE`, `X-Request-Id`) solo para los orígenes que se configuren: los backends propios pueden trazar cada petición hasta su MFE. A iTunes no se le envían, porque obligarían a una petición CORS previa.
- **`@indicast/shell-api`**: el contrato gana el cliente de datos y un hook `useQuery`. El shell envuelve cada remote con su identidad, así que la atribución es automática: un MFE no tiene que declararla y no puede olvidarla.
- **El indicador de carga del enunciado**: la barra de la cabecera se activa mientras hay peticiones de red en curso, además de mientras se descarga un remote.
- **Lint**: los remotes no pueden importar el código de `@indicast/data` (solo sus tipos), así que ninguno puede crear su propia caché.
- **Memoria acotada** para sesiones largas: el registro de peticiones guarda solo las últimas y los datos que nadie muestra salen de memoria (siguen en el dispositivo).
- **Dependencias de runtime nuevas: ninguna.** Medidas con el Rspack del repo y React externo: TanStack Query 5.108.9 ocupa 9.963 B gzip y SWR 2.5.1, 5.353 B, sin persistencia ni atribución por MFE. La capa propia apunta a 3 KB con todo (ver `design.md`).

## Capabilities

### New Capabilities

- `data-access`: cómo se piden, comparten, cachean y atribuyen los datos de red. Cubre deduplicación, caché persistente con antigüedad, comportamiento sin conexión, reintentos, peticiones condicionales, atribución por MFE (también hacia el backend), el indicador de carga y la instancia única del cliente.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- Vistas del enunciado y router: `add-podcast-views`.
- Inspector de peticiones en pantalla y métricas en `/rendimiento`: `add-insight-pages`. Este cambio deja el registro y las estadísticas listos para mostrarse.
- *Service worker* y modo sin conexión del propio shell (HTML y JS): solo se cubren los datos.
- Escrituras (POST, PUT) y colas de sincronización: la app solo lee.
- Sincronización de la caché entre pestañas: en un móvil la app se usa en una sola.

## Impact

- **Código nuevo**: `packages/data` (cliente, almacenamiento persistente, registro de peticiones, vigilancia de peticiones sin atribuir) y sus tests.
- **Código modificado**:
  - `packages/shell-api`: cliente, `useQuery` e identidad del MFE;
  - `apps/shell`: crea el cliente, conecta el indicador de carga y la identidad de cada remote;
  - `packages/config/eslint/architecture.js`: importaciones prohibidas en remotes.
- **Dependencias de runtime**: ninguna nueva. El cliente entra en el JavaScript inicial del shell (budget de 80 KB, margen actual 6,6 KB). `design.md` estima su coste y la tarea de cierre lo mide.
