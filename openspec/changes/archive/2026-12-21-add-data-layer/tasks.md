# Tasks

Cada escenario se implementa con el test primero, con el título exacto del escenario. Aprobación delegada (ver `docs/IA.md`).

## 1. Preparación

- [x] 1.1 Crear `packages/data` (sin dependencias de runtime; `exports` a `src/index.ts`) y los proyectos de Vitest `data` (node) y `shell-api` (jsdom). Verificar: `pnpm typecheck` y `pnpm test` pasan.
- [x] 1.2 Lint de remotes (D11): test «Un remote que importa el código de la capa de datos se rechaza» y regla con `allowTypeImports`. Marca `__INDICAST_DATA__` en `providedByShell`, con test en `check-remote-shared`. Verificar: tests en verde y `pnpm lint` limpio.

## 2. Cliente de datos (`packages/data`)

- [x] 2.1 Deduplicación (D3): «Dos microfrontends que piden el mismo recurso a la vez generan una sola petición».
- [x] 2.2 Persistencia (D4): «Un recurso pedido hace menos de su antigüedad máxima se sirve sin red» y «Si el almacenamiento se llena, se descartan los recursos más antiguos».
- [x] 2.3 Frescura (D5): «Mientras se refresca un recurso caducado, se muestran los datos guardados».
- [x] 2.4 Sin conexión (D5): «Sin conexión se muestran los últimos datos guardados», «Al recuperar la conexión o volver a la app se refrescan los recursos caducados en uso» y «Sin datos guardados ni conexión, el error se explica».
- [x] 2.5 Reintentos (D6): «Un fallo transitorio se reintenta con espera creciente y aleatoria» y «Un error del cliente no se reintenta», más tests del tiempo máximo y de `Retry-After`.
- [x] 2.6 Revalidación (D7): «Un recurso sin cambios se revalida sin volver a descargarlo».
- [x] 2.7 Atribución (D8): «Cada petición queda atribuida al microfrontend que la lanzó», «La misma URL pedida con claves distintas se señala», «El registro de peticiones no crece sin límite» y «Las peticiones a un backend propio llevan el microfrontend y un identificador».
- [x] 2.8 Peticiones sin atribuir (D9): test unitario con entradas de recursos simuladas y lista de exclusiones.
- [x] 2.9 Memoria (D13): las claves inactivas por encima de 20 salen de memoria y se vuelven a leer del dispositivo.

## 3. Contrato (`packages/shell-api`)

- [x] 3.1 `DataContext`, `MfeScope` y `useQuery` (D10): «Montar dos veces un componente no duplica la petición», con `StrictMode`. Más un test del error sin cliente.

## 4. Shell

- [x] 4.1 El shell crea el cliente, lo comparte, envuelve cada remote en `MfeScope` y conecta `onNetworkStart` a la barra de carga (D12): «La cabecera indica que hay datos cargando».
- [x] 4.2 E2E en Chromium: «Una petición hecha fuera de la capa de datos se señala», leyendo `__INDICAST_DATA__`.

## 5. Budget y cierre

- [x] 5.1 Medir el coste del cliente y `useQuery` en el JavaScript inicial del shell. **Parada explícita**: si pasa de 4 KB gzip, parar y revisar el diseño. Verificar: `pnpm size` en verde y la cifra anotada en `design.md`.
- [x] 5.2 knip, README (capa de datos y cómo consultar el registro en el dispositivo) y `docs/IA.md`. Pasar `bundle-reviewer` por el diff y aplicar o justificar sus hallazgos.
- [x] 5.3 Comprobación completa: todos los pasos de CI en local y `pnpm spec:coverage --change add-data-layer`. Verificar: todo en verde.

## Workflow follow-up

- Archivar `add-data-layer` y seguir con `add-podcast-views`.
