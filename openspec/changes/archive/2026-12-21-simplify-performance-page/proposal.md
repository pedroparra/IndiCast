# Proposal

## Why

La persona que revisa la app lo ha dicho claro: «la página de rendimiento es muy compleja y me gustaría hacerla más entendible para que no fuera tan técnica». Hoy `/rendimiento` enseña siete bloques del mismo peso, y casi todos hablan en jerga: «MFE», «Compartida», «Fuera de la capa», `lazy-predict`, «Presupuestos de CI», «LCP · carga del contenido principal», «Module Federation 1.0». Quien no conoce el proyecto no sabe por dónde empezar ni qué cifra importa. Quien sí lo conoce tiene que leer tablas enteras para responder a preguntas sencillas: si va rápida, cuánto pesa, cuántas veces va a internet y si la predicción sirve de algo.

## What Changes

- **Un resumen arriba, en lenguaje llano.** Cuatro preguntas con su respuesta, cada una con una cifra grande y una frase:
  - «¿Va rápida?»: lo que tardó en verse el contenido principal, si la página se movió al cargar y lo que tarda en responder a un toque, cada cosa con su valoración (bueno, mejorable o malo).
  - «¿Cuánto pesa?»: el código descargado en esta visita y el límite que no puede pasar para arrancar.
  - «¿Cuánto usa internet?»: cuántos de los datos que ha necesitado la app no han salido a internet, porque ya estaban guardados o porque se aprovechó una petición igual en camino.
  - «¿Acierta la predicción?»: cuántas veces lo que preparó en segundo plano se abrió después, y cuánta espera ahorró.
- **«Qué hace la app para ir rápida»**, reescrito para que se entienda sin conocer las herramientas: qué hace cada medida y para qué sirve.
- **Un «Detalle técnico» plegado** (`<details>` nativo, sin JavaScript): las tablas de siempre (peticiones por MFE y por origen, JavaScript por pieza, límites de CI), los nombres técnicos de las medidas (LCP, CLS, INP) con su valor exacto y una leyenda de cada término. Quien quiera el dato exacto lo tiene a un toque.
- **Las peticiones duplicadas dejan de tener un bloque propio.** Solo aparecen, dentro del detalle técnico, si la capa de datos ha avisado de alguna. La capa sigue avisando también en la consola.
- En escritorio, las cuatro respuestas van de dos en dos. En móvil, una debajo de otra.

**Fuera de alcance**: el control para simular una red lenta o sin conexión, que irá en esta página con su propio cambio (`add-network-simulation`); el diseño ya le deja sitio, justo después del resumen. No cambia lo que se mide ni cómo, no hay datos nuevos y no se añaden peticiones.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `insight-pages`: «Página de rendimiento con datos de la sesión» y «Peso y Web Vitals medidos en el dispositivo» pasan a mostrar primero un resumen sin jerga y a dejar las cifras exactas en un detalle técnico plegado. Las peticiones duplicadas solo aparecen si las hay.
- `design-system`: el escenario de las dos columnas de `/rendimiento` pasa a hablar de las respuestas del resumen. El de las cifras alineadas en las tablas se comprueba con el detalle técnico desplegado.

## Impact

- **Código**: `apps/mf-insights/src/performance/Performance.tsx` y sus tests, `packages/ui/src/styles.css` (estilo de la cifra grande y del desplegable; sale `.ic-figures`, que deja de usarse), y los E2E de `insight-pages` y `desktop-layout`.
- **Dependencias**: ninguna.
- **Peso**: `mf-insights` tiene 2,2 KB de margen en su budget de 10 KB, y las frases completas pesan más que las etiquetas que sustituyen. Al CSS del shell le quedan 51 B tras `add-loading-feedback`: lo que se añada se compensa con lo que sale (`.ic-figures`) o se justifica un budget mayor. Las dos cosas se miden (`design.md`, Mediciones).
- **Peticiones**: ninguna nueva.
- **Para quien usa la app**: entiende en unos segundos cómo va la app en su dispositivo, sin saber qué es un MFE ni una Web Vital. El desplegable se abre con el teclado y el lector de pantalla lo anuncia como botón, con su estado.
