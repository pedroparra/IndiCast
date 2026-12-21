# Design

## Context

- **Hoy.** `apps/mf-insights/src/performance/Performance.tsx` pinta siete bloques del mismo peso: «Peticiones» (tabla por MFE con seis orígenes), «Predicción de búsquedas» (cinco cifras), «Peticiones duplicadas», «JavaScript descargado» (tabla por pieza), «Presupuestos de CI» (tabla), «Web Vitals de esta carga» (tres cifras con sus siglas) y «Qué se ha hecho» (seis puntos con nombres de herramientas). Se actualiza cada 2 s mientras está a la vista.
- **Datos.** Todo sale del cliente de datos (`stats()`, `prefetchStats()`, `warnings()`), de Resource Timing y del chunk diferido `lazy-vitals`. Este cambio no toca de dónde salen: solo cómo se cuentan.
- **Estilos.** Los del panel (`.ic-insights`, `.ic-insight`, `.ic-figures`, `.ic-table--data`, `.ic-scroll`) viven en el CSS del shell, con 51 B de margen tras `add-loading-feedback`.
- **Guías.** Las de Modern Web Guidance `content-first-noise-reduction` y `accordion`.

## Goals / Non-Goals

**Goals:**

- Que alguien que no conoce el proyecto entienda en unos segundos cómo va la app en su dispositivo.
- Que quien quiera el dato exacto lo siga teniendo, a un toque.
- Ni una petición ni un dato nuevo; el mismo peso o menos.

**Non-Goals:**

- El control de red simulada (`add-network-simulation`), que irá en esta página.
- Gráficas. Con cuatro cifras, una frase dice más que un eje, y una librería de gráficas no cabe en el budget.

## Decisions

### D1. Cuatro preguntas con respuesta, arriba

Cada respuesta es un bloque `section.ic-insight` con la pregunta como `<h2>`, una cifra grande con su etiqueta, la valoración si la hay y una frase que la explica. Las preguntas son las que haría quien revisa la app:

| Pregunta | Cifra | Frase |
| --- | --- | --- |
| ¿Va rápida? | Lo que tardó en verse el contenido principal, en segundos con un decimal («0,4 s»), y su valoración. | Debajo, en una lista: si la página se movió al cargar («casi nada», «algo» o «mucho», según la valoración) y lo que tarda en responder a un toque, en ms, cada una con su valoración. |
| ¿Cuánto pesa? | El código descargado en esta visita, comprimido («111 KB»). | Para arrancar, la app no puede pasar de 80 KB; si un cambio se pasa, no se publica. Si hay archivos de otro servidor sin tamaño, «al menos» y una frase que lo dice. |
| ¿Cuánto usa internet? | «2 de 4», con la etiqueta «sin salir a internet». | Lo que ya estaba guardado en el dispositivo (hasta 24 horas) o lo que dos partes de la app pedían a la vez se sirve sin una petición nueva. |
| ¿Acierta la predicción? | «1 de 1», con la etiqueta «preparados que luego abriste». | Mientras buscas, la app prepara en segundo plano lo que sueles abrir después; la espera ahorrada y lo preparado sin usar. |

- **Sin datos todavía**, cada respuesta lo dice en vez de enseñar un cero: «Aún no ha pedido nada», «Aún no ha preparado nada: busca un podcast y ábrelo; la app aprenderá a prepararlo» y «sin medir todavía» para la respuesta a un toque, que solo existe tras tocar algo. Lo que el navegador no mide (CLS fuera de Chromium) dice «este navegador no lo mide».
- **La valoración** sigue siendo bueno, mejorable o malo, con los umbrales de web-vitals, como hoy.
- **Alternativa**: un número único («nota de rendimiento»). Habría que inventar cómo se combinan medidas que no se pueden sumar, y escondería justo lo que se quiere enseñar.

### D2. Las palabras

El resumen y «Qué hace la app para ir rápida» no usan términos técnicos. El test del resumen comprueba que no aparezcan MFE, prefetch, caché, LCP, gzip, chunk ni remote. Cada término tiene su equivalente:

| Término técnico (detalle) | En el resumen |
| --- | --- |
| MFE, remote | parte de la app |
| caché | guardado en el dispositivo |
| petición compartida | una petición igual que ya estaba en camino |
| prefetch | preparar en segundo plano |
| LCP | tardó en verse el contenido principal |
| CLS | la página se movió al cargar |
| INP | tarda en responder a un toque |
| gzip | comprimido |
| budget de CI | si un cambio se pasa, no se publica |

«Qué hace la app para ir rápida» explica cada medida por lo que consigue, sin nombrar la herramienta: cada sección se descarga aparte y cuando hace falta; un límite de peso que no se puede saltar; no pide dos veces lo mismo; adelanta lo que vas a abrir; componentes propios sin librerías; avisar de un error no cuesta nada hasta que hay uno. Los nombres (Module Federation, Web Components, Sentry) quedan en el README y en la documentación.

### D3. El detalle técnico, en un `<details>` nativo

Guía `content-first-noise-reduction`: «Put long or rarely needed content (specs, FAQs, fine print) in a `details` element. It starts closed, and its `summary` works with the keyboard and screen readers without JavaScript». Dentro, con un `<h3>` cada una: las peticiones por MFE y por origen, con una leyenda de cada origen; la predicción con sus cinco cifras; el JavaScript por pieza; los límites que hace cumplir CI; las tres medidas con sus siglas y su valor exacto; y, si los hay, los avisos de peticiones duplicadas.

- **El `<summary>` dice «Detalle técnico» y no lleva encabezado dentro.** Guía `accordion`: «Do not put headings inside `summary`. JAWS and TalkBack expose `summary` as a button and drop any heading inside it». Para que se encuentre al navegar por encabezados, el bloque lleva antes un `<h2>` visible, «Las cifras exactas».
- **React no controla `open`.** Sin la prop, cada repintado de 2 s deja el desplegable como lo dejó la persona.
- **Marcador nativo**, sin icono propio ni animación: abrir es instantáneo y no cuesta CSS. La animación de la guía usa `::details-content` e `interpolate-size`, que no son Baseline ampliamente disponibles.
- **Objetivo táctil.** El `<summary>` mide al menos 44 px y tiene el foco visible del design system.
- **Alternativas**: una página aparte para el detalle (otra ruta y otra carga por algo que vive en el mismo sitio) o pestañas (necesitan JavaScript y esconden el resumen al cambiar).

### D4. Las peticiones duplicadas, solo si las hay

Sin avisos, el apartado no aparece: «Ninguna en esta sesión» era un bloque entero para decir que no pasa nada, y no es algo que la app haga sino algo que vigila. Si la capa de datos avisa, el detalle técnico lo muestra con la URL y los MFEs. La capa sigue escribiendo el aviso en la consola, como hasta ahora.

### D5. Distribución

`.ic-insights` ya es una rejilla de dos columnas en un contenedor ancho. Las cuatro respuestas caen de dos en dos, en el orden en que se leen. «Qué hace la app para ir rápida» y el detalle técnico ocupan el ancho entero (`ic-insight--wide`). El control de red simulada irá justo después del resumen, a todo el ancho. En móvil, todo en una columna.

### D6. Estilos

- Una cifra grande (`.ic-answer`): la tipografía monoespaciada de las cifras, a 32 px, con su etiqueta debajo en texto normal.
- El `<summary>` del detalle (`.ic-details > summary`): 44 px de alto, en negrita, con el cursor de mano.
- Sale `.ic-figures`, que deja de usarse: la predicción del detalle pasa a una tabla, como el resto.
- Se mide al cerrar y se anota abajo.

## Mediciones

Build de producción, gzip, con `pnpm size` (`reports/size.json`). «Antes» es el build con `add-loading-feedback` ya aplicado:

| Pieza | Antes | Después | Diferencia | Budget |
| --- | --- | --- | --- | --- |
| `mf-insights` | 7.992 B | 9.095 B | +1.103 B | 10 KB (margen 1.145 B) |
| CSS inicial del shell | 4.045 B | 4.054 B | +9 B | 4 KB (margen 42 B) |
| JavaScript inicial del shell | 81.558 B | 81.552 B | −6 B | 80 KB (margen 368 B) |

Los 1.103 B de `mf-insights` son sobre todo texto: las cuatro respuestas, sus estados sin datos y «Qué hace la app para ir rápida», con frases completas. El CSS casi no crece porque sale `.ic-figures`. Cada grupo del detalle técnico reutiliza `.ic-insight` para separarse del siguiente con una línea, sin reglas nuevas.

Tras la revisión de accesibilidad, `mf-insights` pasó de 8.822 B a 9.095 B (+273 B). Eso incluye decir si el navegador no mide una cifra, las unidades sin abreviar en las frases con `Intl.NumberFormat` (`unitDisplay: 'long'`) y el prefijo «Valoración:». El CSS bajó 2 B (`line-height: 1.5` en el `<summary>`).

## Risks / Trade-offs

- [Simplificar puede perder matices: «casi nada» en lugar de 0,03] → El valor exacto sigue en el detalle técnico, a un toque.
- [Quien ya conocía la página busca las tablas arriba] → El `<h2>` «Las cifras exactas» y el desplegable están al final, visibles sin abrir nada; la página es corta.
- [El texto sin jerga puede volver a llenarse de términos con el tiempo] → El test del resumen falla si aparecen.

## Migration Plan

Sin migración. Para deshacerlo basta con revertir el cambio.
