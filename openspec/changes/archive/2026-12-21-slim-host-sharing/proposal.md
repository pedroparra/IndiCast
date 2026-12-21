# Proposal

## Why

El shell inicial tiene 368 B de margen en su budget de 80 KB, y hay tres cambios en cola que necesitan sitio en el arranque: el esqueleto del catálogo mientras se descarga su remote, la simulación de red y el reproductor que sigue sonando al cambiar de vista. Midiendo qué hay en la entrada del shell aparece una pieza que no hace nada en el host: el runtime de Module Federation para *consumir* dependencias compartidas, con su código para comparar rangos de versiones. El shell no consume nada: es quien provee React y el contrato del shell, y su versión es la que hay. Los remotes no los carga el plugin, sino nuestro cargador (`apps/shell/src/remotes/loader.ts`).

## What Changes

- El shell provee las dependencias compartidas con `ProvideSharedPlugin` en lugar de `ModuleFederationPluginV1`: las registra en el share scope igual que antes, pero sin el código para consumirlas.
- Sin consumo no hay que negociar nada antes de evaluar React, así que la entrada del shell deja de cargar el arranque en un chunk asíncrono: `lib-react`, `lib-shell-api` y la entrada se piden a la vez desde el HTML.
- `pnpm check:shared` comprueba también el build del shell: que registra lo compartido, que no incluye el código de consumo y que su HTML pide React y el contrato del shell junto a la entrada.
- Los remotes no cambian: siguen consumiendo con `import: false` y la versión requerida.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `micro-frontend-runtime`: el requisito «Dependencias compartidas una sola vez» añade que el shell las provee sin el código para consumirlas, con un escenario nuevo.

## Impact

- **Código**: `apps/shell/rsbuild.config.ts`, `apps/shell/src/index.ts`, `packages/config/mf-shared.js` (`hostProvides`), `scripts/check-remote-shared.ts` y su test.
- **Dependencias**: ninguna; `ProvideSharedPlugin` viene con Rspack.
- **Peso**: el shell inicial baja de 81.552 B a 78.512 B gzip (−3.040 B). El budget sigue en 80 KB: el margen es para los tres cambios en cola.
- **Peticiones**: una menos en cadena al arrancar. Antes, la entrada tenía que ejecutarse para pedir el arranque; ahora todo se pide desde el HTML a la vez.
- **Para quien usa la app**: la primera pantalla llega antes, sobre todo con red lenta, y nada cambia en cómo se comportan el shell y los remotes.
