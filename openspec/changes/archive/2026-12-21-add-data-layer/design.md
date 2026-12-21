# Design

## Context

- `add-foundation` dejó el lint que prohíbe `fetch` fuera de `packages/data`, pero ese paquete no existe todavía.
- `add-design-system` dejó en la cabecera una barra de carga que hoy solo sigue la descarga de remotes (`apps/shell/src/loading.ts`).
- **iTunes** (comprobado el 2026-12-21):
  - los dos endpoints responden con `access-control-allow-origin: *`, así que no hace falta proxy;
  - ninguno da `ETag` ni `Last-Modified`; el top 100 no da `cache-control` y el lookup, `max-age` de unas 22 h;
  - el top 100 pesa 193 KB (34 KB gzip) y el lookup de un podcast con 20 episodios, 58 KB (11,7 KB gzip);
  - el lookup no trae la descripción del podcast: solo la da el `summary` del top 100. El detalle necesita, por tanto, el top 100 que ya pidió el catálogo. Es un caso real de deduplicación entre MFEs.
- **Budget**: el JavaScript inicial del shell mide 73,4 KB de 80 KB. El cliente de datos va en él, porque la primera vista lo necesita de inmediato.

## Goals / Non-Goals

**Goals:**

- Una sola petición por recurso en curso, también entre MFEs y con `StrictMode`.
- Caché persistente con antigüedad máxima por consulta, que sirve sin red lo fresco y muestra lo caducado mientras se refresca.
- Comportamiento útil sin conexión y ante fallos: últimos datos guardados, marcados, y reintentos que no saturan el backend.
- Atribución de cada petición a su MFE, en el dispositivo y hacia los backends propios, y detección de peticiones que se saltan la capa.
- Un único cliente, creado por el shell, que los remotes no pueden duplicar.
- Coste: unos 3 KB gzip en el JavaScript inicial del shell, sin dependencias.

**Non-Goals:**

- Escrituras, mutaciones optimistas y colas de sincronización.
- *Service worker* y caché del propio shell.
- Paginación y consultas infinitas.
- Mostrar el registro en pantalla: lo hará `add-insight-pages`.

## Decisions

### D1. Capa propia sin dependencias, en `packages/data`

- **Qué**: `createDataClient(options)` devuelve el cliente. El shell crea uno al arrancar y lo comparte a través de `@indicast/shell-api`, que los remotes reciben como singleton de Module Federation.
- **Por qué**: lo que exige el enunciado y los objetivos del proyecto (deduplicación entre MFEs, persistencia de 24 h, atribución por MFE, detección de peticiones sueltas) no lo trae ninguna librería ligera.

| Alternativa | Coste gzip (medido con el Rspack del repo, React externo) | Por qué no |
| --- | --- | --- |
| TanStack Query 5.108.9 | 9.963 B, sin persistencia (9.753 B en la medición del revisor) | Más que todo el margen razonable. La persistencia y la atribución por MFE serían código propio encima. |
| SWR 2.5.1 | 5.353 B, sin persistencia (5.509 B con `use-sync-external-store` y `dequal`, en la medición del revisor) | Deduplica la petición en curso y trae reintentos y refresco al volver. Pero la persistencia, la antigüedad máxima por consulta, la atribución por MFE, ETag y la detección de peticiones sueltas serían código propio encima de esos 5,4 KB. |
| Capa propia | 3.045 B el cliente aislado; +3,3 KB en el budget inicial del shell con `useQuery` y la integración (73,4 → 76,7 KB; medido en la tarea 5.1) | Hace exactamente lo que piden las specs. |

Cómo se midió: cada alternativa, compilada en producción con el Rspack del repo, React como externo y un uso mínimo (un `useQuery` o un `useSWR`). La cifra es el gzip del resultado. El revisor de bundle repitió las medidas con un arnés propio; las diferencias de unos cientos de bytes vienen del arnés y no cambian la conclusión.

- Las dos librerías tendrían además que compartirse como singleton por Module Federation para que la caché fuera una sola.

### D2. Consultas declarativas con clave, URL, antigüedad y normalización

```ts
interface Query<T> {
  key: string;      // identifica el recurso: misma clave, misma petición y misma caché
  url: string;
  maxAge: number;   // ms
  select: (raw: unknown) => T;  // normaliza la respuesta antes de guardarla
}
```

- Las definiciones de cada dominio viven en un módulo que importan todos los MFEs que las usan (en `add-podcast-views`, el de podcasts). Así, clave, URL y normalización coinciden por construcción.
- Si dos claves distintas piden la misma URL, el cliente avisa (D8): es la forma más habitual de duplicar peticiones sin darse cuenta.
- **Normalizar antes de guardar**: medido con respuestas reales, el top 100 pasa de 193 KB a 61 KB y el detalle de un podcast, de 58 KB a 24 KB. Ocupa menos en el dispositivo y se parsea antes al arrancar.

### D3. Deduplicación por petición en curso

- Un `Map` de clave a promesa. Mientras una petición está en curso, cualquier otra consulta con la misma clave se une a ella y queda registrada como `shared`.
- `StrictMode` ejecuta dos veces el efecto de `useQuery`: el segundo encuentra la petición en curso y no sale otra.

### D4. Persistencia en `localStorage`, normalizada y con desalojo

- **Formato**: una entrada por clave, `indicast:data:v1:<clave>` → `{ d: datos, t: obtenidoEn, e: etag?, u: url }`.
- **Lectura perezosa**: cada clave se lee y parsea la primera vez que se pide, no todas al arrancar.
- **Lleno**: si `setItem` lanza `QuotaExceededError`, se borran las entradas más antiguas (por `t`) de una en una y se reintenta. Si no cabe ni sola, se queda solo en memoria y la petición no falla.
- **Cambio de forma**: cambiar `select` obliga a cambiar la clave (`top-podcasts@2`). Las entradas viejas no se vuelven a leer y salen primero cuando falta espacio.

| Alternativa | Por qué no |
| --- | --- |
| IndexedDB | Asíncrona: el primer render no podría pintar los datos guardados y mostraría un estado de carga aunque estén en el dispositivo. Más código. Sería la opción para catálogos de miles de elementos. |
| Cache API | Guarda `Response` crudas: no se pueden normalizar y también es asíncrona. |
| Solo memoria | Se pierde al recargar y el enunciado pide 24 h. |

### D5. Estados, frescura y comportamiento sin conexión

```ts
interface QueryState<T> {
  data: T | undefined;
  updatedAt: number | undefined;  // cuándo se obtuvieron los datos
  fetching: boolean;              // petición de red en curso
  stale: boolean;                 // caducados o sin poder refrescarse
  error: DataError | undefined;   // puede convivir con datos guardados
}
```

- **Fresco** (`edad < maxAge`): se sirve sin red (`cache`).
- **Caducado**: se muestran los datos con `stale: true` y se pide a la red. Si la respuesta llega, se sustituyen; si falla, se quedan con el error al lado (`stale`).
- **Sin conexión** (`navigator.onLine === false`): no se intenta la red. Con datos guardados, `stale` y error `offline`; sin ellos, error `offline`.
- **Refresco al volver**: al recibir `online`, o `visibilitychange` a visible, se piden de nuevo las claves caducadas que tienen suscriptores. Solo esas. Un móvil que pasa horas en el bolsillo refresca al encenderse lo que está en pantalla, y nada más.
- **Errores en español**, con su tipo para que la vista decida qué mostrar: `offline`, `network`, `timeout`, `http` (con el código) y `format`.

### D6. Reintentos con *backoff* exponencial y *jitter*

- Se reintentan los errores de red, los tiempos agotados, los 5xx y los 429. Los demás 4xx, no.
- Hasta 2 reintentos (3 intentos). La espera del intento `n` es `min(4 s, 500 ms · 2ⁿ)` multiplicado por un factor aleatorio entre 0,5 y 1 (*equal jitter*): cada espera es mayor que la anterior y varía entre dispositivos.
- Si el servidor manda `Retry-After`, la espera es la mayor de las dos. Si pasa de 10 s, no se reintenta y se sirve lo guardado.
- Tiempo máximo por intento: 10 s, con `AbortController`.
- Si se pierde la conexión entre intentos, se deja de reintentar.
- **Por qué *jitter***: cuando vuelve la red tras un corte, muchos dispositivos reintentan a la vez. Sin aleatoriedad, todas lo harían en el mismo milisegundo.

### D7. Peticiones condicionales solo a orígenes propios

- Si una entrada guardada tiene `ETag`, al refrescarla se envía `If-None-Match`. Un `304` renueva `t` sin descargar ni normalizar de nuevo.
- Solo a orígenes propios: `If-None-Match` no es una cabecera «segura» de CORS, así que hacia otro origen obligaría a una petición previa (*preflight*). Además, iTunes no da `ETag`.

### D8. Atribución

- **Identidad del MFE**: el shell envuelve cada remote en `<MfeScope name="…">` (en `shell-api`) al montarlo. `useQuery` la lee del contexto, así que el remote no la declara. Fuera de un remote, la identidad es `shell`.
- **Registro**: cada consulta deja una entrada `{ id, at, mfe, key, url, source, status?, duration, attempts }`, con `source` entre `network`, `cache`, `shared`, `stale`, `error` y `unattributed`.
  - Es un búfer circular de 200 entradas. Las estadísticas por MFE se cuentan aparte y no se pierden.
  - Peticiones evitadas = `cache` + `shared` + `stale`.
- **Aviso de URL duplicada**: si una URL llega con dos claves distintas, se registra un aviso con la URL, las claves y sus MFEs, y sale por `console.warn`.
- **Hacia el backend**: a los orígenes propios (por defecto, `location.origin`; configurable) se envían `X-IndiCast-MFE` y `X-Request-Id` (`crypto.randomUUID()`, el mismo `id` del registro).
  - En un backend de otro origen, hay que permitir esas cabeceras en `Access-Control-Allow-Headers`.
  - A iTunes no se le envían.
- **Diagnóstico en el dispositivo**: el cliente expone `globalThis.__INDICAST_DATA__` con `records()`, `stats()` y `warnings()`. Se puede consultar con la depuración remota de Chrome sin instalar nada. El nombre sirve también de marca para `check:shared` (D11).

### D9. Peticiones fuera de la capa de datos

- Un `PerformanceObserver` de tipo `resource` (con `buffered: true`, así que no se pierde lo anterior a su creación) mira las entradas con `initiatorType` `fetch`, `xmlhttprequest` o `beacon`.
- El cliente cuenta cuántas veces espera cada URL: suma una antes de cada intento y cada entrada del navegador resta una. Una entrada con contador a cero es una petición que no pasó por la capa y se registra como `unattributed`, con su URL.
- Las URLs que no son de datos y salen por `fetch` legítimamente se excluyen con `ignoreUnattributed(patrón)`: por ejemplo, el envío de errores de Sentry en `add-error-monitoring`.
- **Comprobado en Chromium** (2026-12-21): las peticiones fallidas y las abortadas también dejan entrada, con estado 0. Por eso un intento fallido no descuenta su URL a mano: lo descuenta su propia entrada. El código suponía lo contrario hasta que una sonda lo desmintió; un test lo fija.
- Los scripts de los remotes (`initiatorType: script`) y las imágenes no cuentan.

### D10. `useQuery` en `shell-api`

```ts
function useQuery<T>(query: Query<T>): QueryState<T> & { refresh: () => void };
```

- `useSyncExternalStore` sobre el estado de la clave: el cliente sustituye el objeto de estado en cada cambio, así que la instantánea es estable.
- Un efecto llama a `ensure(query, mfe)` al montar y al cambiar la clave.
- `refresh()` fuerza la red (para un botón «Actualizar»), con deduplicación igualmente.
- Sin cliente en el contexto, lanza un error en español que explica que solo funciona dentro del shell.
- `shell-api` importa de `@indicast/data` solo tipos.

### D11. Un solo cliente: lint y marca

- **Lint**: la regla de remotes de `add-design-system` (`@typescript-eslint/no-restricted-imports` en `apps/*` salvo el shell) añade `@indicast/data` con `allowTypeImports`.
- **`check:shared`**: `__INDICAST_DATA__` entra en `providedByShell`. Si aparece en un remote, es que lleva su propia copia del cliente.

### D12. Indicador de carga

- Opción `onNetworkStart: () => () => void`: el cliente la llama al empezar cada petición de red y llama a la función devuelta al terminar.
- El shell le pasa `beginLoading` de `loading.ts`, que ya sigue la descarga de remotes. Las respuestas desde la caché no la activan.

### D13. Memoria acotada

- El registro es circular (D8).
- Cuando una clave se queda sin suscriptores, pasa a una lista de inactivas. Si hay más de 20, la más antigua sale de memoria; sigue en `localStorage` y se vuelve a leer si alguien la pide.
- Una sesión de horas abriendo podcasts no acumula todo lo visto.

## Risks / Trade-offs

- **[Lectura síncrona de `localStorage` en el hilo principal]** → Por clave y perezosa: unos 61 KB para el top 100. Si un dominio necesitara megas, iría a IndexedDB (D4).
- **[Cuota de `localStorage` de unos 5 MB]** → Datos normalizados y desalojo de lo más antiguo. Caben unos cien detalles de podcast.
- **[El budget del shell]** → Objetivo de 3 KB. **Parada explícita**: si el cliente y `useQuery` pasan de 4 KB gzip, se para y se revisa qué sacar a un chunk diferido. **Medido: +3,3 KB** en el budget (por encima del objetivo y por debajo de la parada). El shell queda en 76,7 KB de 80 KB. Lo que se descarga de verdad es algo menos: +3,1 KB y 76,2 KB, porque el budget cuenta también el chunk de reserva de `shell-api`, que el navegador no pide (comprobado en Chromium por el revisor). Se deja contado: es la estimación prudente y su nombre no es estable. Los cambios siguientes deben caber en 3,3 KB, con el router como pieza principal (≤ 1 KB) y Sentry diferido.
- **[Falsos positivos de peticiones sin atribuir]** → Contador por URL, no un simple «¿la conozco?»: un duplicado de una URL legítima también se detecta. Lista de exclusiones para los envíos que no son datos.
- **[Un MFE podría envolverse en otro `MfeScope`]** → La atribución es automática, no a prueba de mala fe: protege del olvido, no de un equipo que quiera falsearla. Para eso está la revisión de código.
- **[Datos caducados que se muestran como frescos durante un instante]** → El estado leído del dispositivo se marca como caducado al llamar a `ensure`, justo después del primer render. La antigüedad se muestra siempre con `ic-relative-time`.

## Migration Plan

No aplica: no hay consumidores todavía. El shell crea el cliente y lo conecta a la barra de carga. Las vistas lo usarán en `add-podcast-views`. Rollback = revertir el cambio.

## Open Questions

- ¿Qué antigüedad máxima tiene sentido para datos que cambian a menudo? La decide cada consulta; el ejemplo de podcasts usa 24 h por el enunciado.
- ¿Los backends propios dan `ETag` y `Retry-After`? Si no, D7 no aporta y se puede quitar (118 B gzip, medido), y aceptar `Retry-After` solo en segundos ahorraría 21 B. Se mantienen: los dos son HTTP estándar y su ahorro no compensa perderlos donde sí se usen.
