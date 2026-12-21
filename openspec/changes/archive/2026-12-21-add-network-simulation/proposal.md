# Proposal

## Why

La persona que revisa la app lo ha pedido dos veces: «seria bueno poder ponerlo offline a mano para simularlo» y «poder hacer lenta la conexión de manera simulada para testear como funcionaria de forma sencilla». La app ya sabe comportarse sin red y con red lenta: sirve lo guardado, avisa de su antigüedad, reintenta, enseña esqueletos y la barra de carga. Pero para verlo hoy hay que abrir las herramientas de desarrollo del navegador, buscar el panel de red y acordarse de quitarlo después. En un móvil, ni eso.

## What Changes

- **Un control «Probar con otra red» en `/rendimiento`**, justo después del resumen, con tres opciones: «Normal», «Lenta (3 segundos más por petición)» y «Sin conexión». Son radios nativos en un `fieldset` con su `legend`, y el cambio se aplica al momento.
- **Lenta**: cada petición de datos y cada remote que aún no se había cargado esperan 3 s antes de salir. Se ven los esqueletos, la barra de carga de la cabecera y, si algo tarda, el aviso correspondiente.
- **Sin conexión**: las peticiones de datos fallan como sin red, la capa de datos sirve lo que tiene guardado con su aviso, y un remote que aún no se había cargado muestra su error con «Reintentar».
- **La cabecera lo dice**: el indicador de conexión pasa a «Red lenta (simulada)» o «Sin conexión (simulada)», anunciado como mensaje de estado, para no olvidar que está activa.
- **Dura lo que la pestaña**: se guarda en `sessionStorage`, así que sobrevive a una recarga (sirve para probar un arranque sin red) y no afecta a otras pestañas ni a la próxima visita.

**Fuera de alcance**: las portadas y el audio. Los pide el navegador por su cuenta, sin pasar por la capa de datos, así que la simulación no los frena ni los corta; la página lo dice. Para una simulación completa siguen estando las herramientas del navegador. Tampoco se simula una velocidad de descarga (bytes por segundo): una espera fija por petición es predecible y basta para ver cada estado.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `insight-pages`: nuevo requisito «Simular una red lenta o sin conexión».
- `design-system`: «Alternativas sin conexión» suma un escenario: el indicador de conexión dice cuándo la red es simulada.
- `performance-budget`: «Budgets de carga diferida y de estilos» suma el budget de la simulación de red.

## Impact

- **Código**: en el shell, `apps/shell/src/network.ts` guarda el modo y decide cuándo descargar la simulación, y `apps/shell/src/simulation.ts` (diferido) la hace: espera o rechaza lo que el cliente de datos manda a la red y la carga de remotes, y responde al `isOnline` del cliente. El cliente de datos (`packages/data`) gana la opción `through`; `ShellInfo` en `packages/shell-api` gana `network`; `<ic-network-status>` gana el atributo `simulated`; el control va en `apps/mf-insights`; tests unitarios y E2E.
- **Dependencias**: ninguna.
- **Peso**: la simulación va en un chunk diferido (`lazy-network`, con budget propio de 1 KB) que solo se descarga con un modo guardado o al abrir el control; en el shell inicial quedan el modo y cuándo descargarla. Al CSS del shell le quedan 42 B; lo único nuevo es quitar el borde por defecto del `fieldset`. El control vive en `mf-insights`, con 1,1 KB de margen. Todo se mide (`design.md`, Mediciones).
- **Peticiones**: ninguna nueva. Con la simulación en «Normal», el camino de cada petición es el de ahora.
- **Para quien usa la app**: puede ver en su propio móvil, sin herramientas, cómo responde la app a una red lenta o a quedarse sin conexión, y volver a la normalidad con un toque. El control funciona con teclado y lector de pantalla, y la cabecera recuerda que la red es simulada.
