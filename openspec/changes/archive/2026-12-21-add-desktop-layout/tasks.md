# Tasks

## 1. Pruebas de layout

- [x] 1.1 Test primero: `e2e/desktop-layout.spec.ts` con un perfil de escritorio, con los cinco escenarios:
  - «En una pantalla ancha, el contenido se centra y la cabecera se alinea con él»;
  - «En una pantalla ancha, el catálogo reparte los podcasts en columnas sin cambiar su orden»;
  - «En una pantalla ancha, la página de rendimiento coloca sus bloques en dos columnas»;
  - «Las cifras de las tablas de rendimiento quedan bajo su cabecera»;
  - «Ninguna vista hace scroll horizontal entre 320 y 1920 px».

  Comprobar que fallan por el layout actual.

## 2. Columna de página y contenedor

- [x] 2.1 `--ic-page`, el `main` centrado, el relleno calculado de la cabecera y la navegación (D1), y `.remote-area` como contenedor (D2). Cubre el primer escenario.
- [x] 2.2 El detalle con container queries y sin relleno propio en ancho (D4).

## 3. Vistas

- [x] 3.1 Catálogo en columnas y buscador de 40rem como máximo (D3). Cubre el segundo escenario.
- [x] 3.2 `/rendimiento`: el contenedor `.ic-insights`, el bloque de budgets aparte, el texto a 70 caracteres, la valoración de las Web Vitals en su propia línea y la sombra de las tablas con más columnas (D5). Cubre el tercer escenario; el cuarto ya pasa desde `add-insight-pages` y lo sigue vigilando. Los unitarios de la página siguen pasando.
- [x] 3.3 Tipografía (D6).

## 4. Cierre

- [x] 4.1 Capturas a 360 y 1280 px de las cuatro vistas: el móvil no cambia salvo el ajuste de la navegación. Medir el CSS contra la parada de 3,5 KB (D7) y rellenar «Mediciones».
- [x] 4.2 Revisión de `a11y-reviewer` (orden de foco, objetivos táctiles y zoom). Aplicar o documentar cada hallazgo en `docs/IA.md`.
- [x] 4.3 README (Vistas y Estado) y `docs/IA.md`.
- [x] 4.4 CI local completo, con los E2E.
