# Proposal

## Why

En una app de consulta, casi todo el tiempo de espera está entre «elijo» y «veo». En IndiCast, abrir un podcast cuesta una petición de 13–15 KB comprimidos (80 KB de JSON, medido el 2026-12-21) y, la primera vez, el código del remote del detalle. Las personas repiten mucho sus búsquedas y vuelven una y otra vez a los mismos destinos. Este cambio aprende esa repetición en el propio dispositivo y prepara el resultado probable antes de que se abra. Así el detalle aparece sin esperar a la red, y sin que la predicción cargue el backend compartido.

## What Changes

- **Un predictor en el shell, en el dispositivo**. Aprende de cada navegación hacia un destino que merece prepararse (el detalle de un podcast) y de la búsqueda que llevó a él. El modelo es frecencia con decaimiento exponencial (vida media de 7 días) y asociaciones «búsqueda → destino». Es acotado: 50 destinos y 100 asociaciones, y lo que no se repite caduca en unos 30 días. No guarda lo que se escribe y no lleva a ningún sitio, y nada sale del dispositivo.
- **Tres niveles de señal, del más fiable al menos fiable**:
  1. **Intención**: pulsar un enlace (antes de soltarlo) o detenerse en él con el foco (300 ms) prepara su destino. Un toque en pantalla cuenta como especulativo: también así empieza un scroll por la lista.
  2. **Búsqueda**: tras una pausa de 400 ms, se prepara el destino si la búsqueda deja un único resultado (un texto que llega entero de una vez) o si una búsqueda parecida ya llevó a él (cuota estimada de al menos el 60 %).
  3. **Historial**: con el buscador vacío, se preparan los dos destinos más consultados si cada uno tiene al menos el 30 % de la cuota.
- **Prefetch acotado**:
  - Por la capa de datos, con `priority: 'low'` y sin reintentos.
  - Nunca sin conexión ni con la app oculta. Con ahorro de datos o red 2G, solo lo que se pulsa con ratón o lápiz.
  - Como mucho 8 prefetch especulativos seguidos, de uno en uno, y uno más por minuto: la app puede pasar horas abierta.
  - Lo habitual son 1 o 2 prefetch, que además sustituyen a la petición que la vista habría hecho después.
  - Cancelación al cambiar de búsqueda o de vista.
  - Los del historial esperan entre 1 y 5 s al azar, para que muchos dispositivos que abren la app a la misma hora no pidan a la vez.
  - Lo que sigue fresco en caché no se vuelve a pedir.
- **Preparar = código y datos**:
  - Contrato nuevo y aditivo: cada remote puede exportar, junto a su vista, qué datos necesita cada ruta (`queries(params)`). El shell descarga el remote y pide esos datos atribuidos a ese remote.
  - Un remote ya preparado se pinta sin aviso de carga.
  - Un remote que no declara datos se prepara solo con su código, y un fallo al preparar no afecta a la vista actual.
- **Capa de datos**:
  - `prefetch()`: prioridad baja y sin reintentos.
  - El fallo no se ve salvo que una vista ya espere esa petición, y entonces la vista hace su petición normal.
  - El indicador de carga solo se enciende si una vista se une al prefetch.
  - Métricas por sesión: prefetch, aciertos, tiempo ahorrado, bytes y bytes sin usar. Se consultan desde la depuración remota (`__INDICAST_DATA__.prefetch()`) y las mostrará `/rendimiento`.
- **Catálogo**:
  - Con el buscador vacío, la sección «Consultados a menudo» muestra hasta 3 podcasts con al menos dos visitas recientes.
  - Lleva un botón «Borrar historial», pensado para los dispositivos compartidos.
  - Las sugerencias se leen de forma síncrona: aparecen con la lista y no la desplazan.
- **`@indicast/shell-api`**:
  - `PredictionContext`, `useFrequent`, `useAnticipate` y `onNavigate`.
  - `Link` avisa de la intención al pulsarse o recibir el foco.
  - Todo es aditivo: un remote compilado contra la versión anterior sigue funcionando.
- **Peso**:
  - Ninguna dependencia nueva.
  - Lo que hace falta para pintar va en el chunk inicial del shell: el modelo, el contexto y los cambios de la capa de datos. El objetivo es crecer como mucho 1,2 KB gzip, para dejar margen a Sentry.
  - El preparador (umbrales, planificación, red, budget) llega después del primer render, en un chunk diferido con budget propio de 3 KB gzip.
- **Documentación destacada**:
  - Una sección propia en el README.
  - La decisión completa en `design.md`.
  - `/decisiones` y `/rendimiento` (cambio `add-insight-pages`) la mostrarán con las métricas en vivo.

Dependencias de runtime nuevas: ninguna. Alternativas descartadas:

- Un modelo de aprendizaje automático: necesita una librería de inferencia y datos de entrenamiento que aquí no existen. Con 100 destinos y búsquedas repetitivas, la frecuencia con decaimiento ya capta la señal.
- La Prompt API del navegador (no existe en los móviles).
- Speculation Rules (no sirven en una SPA).
- `<link rel="prefetch">` (se salta la capa de datos y no se puede medir).
- Un Service Worker propio. Ver `design.md`.

Fuera de alcance:

- Popularidad compartida entre dispositivos («lo más consultado hoy»): necesita backend.
- Historial por usuario: no hay inicio de sesión. Con inicio de sesión, la clave llevaría el usuario y se borraría al cerrar sesión.
- Predicción dentro del detalle (abrir un episodio ya no hace peticiones) y prefetch de imágenes o audio.
- Ajustar los umbrales con datos reales: aquí quedan fijos y se miden. Ajustarlos necesita la telemetría de `add-error-monitoring` o una propia.
- Las páginas `/decisiones` y `/rendimiento` (`add-insight-pages`).

## Capabilities

### New Capabilities

- `search-prediction`: el predictor del shell. Aprende en el dispositivo, combina las señales de intención, búsqueda e historial y prepara destinos con un prefetch acotado.

### Modified Capabilities

- `data-access`: requisitos nuevos de prefetch sin competir con las vistas y de métricas de prefetch. El indicador de carga no se enciende con un prefetch que nadie espera.
- `micro-frontend-runtime`: requisito nuevo de preparación de un remote antes de abrirlo: el código y los datos que declara.
- `podcast-catalog`: requisito nuevo «Consultados a menudo», con el historial borrable.
- `performance-budget`: el preparador diferido entra con budget propio en «Budgets de carga diferida y de estilos».

## Impact

- `apps/shell`:
  - `src/predict/`: modelo, contexto y preparador diferido;
  - `RemoteArea`: remotes ya preparados;
  - tabla de rutas: rutas que se preparan;
  - `bootstrap`: carga diferida del preparador;
  - `loader`: tipo del módulo de un remote con `queries`.
- `packages/shell-api`: `PredictionContext`, `useFrequent`, `useAnticipate`, `onNavigate` e intención en `Link`.
- `packages/data`: `prefetch()`, `prefetchStats()`, marca de prefetch y bytes en el registro, y `priority` en `fetch`.
- `apps/mf-podcast`: exporta `queries`. `apps/mf-catalog`: «Consultados a menudo», «Borrar historial» y aviso de los candidatos.
- `.size-limit.json` (`lazy-predict`), Playwright (predicción de punta a punta), README, `docs/IA.md`.
