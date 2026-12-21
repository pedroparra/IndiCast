import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { providedByShell, sharedMarkers } from '@indicast/config/mf-shared';
import { describe, expect, it } from 'vitest';
import { findBundledShared, findHostSharingIssues } from './check-remote-shared.ts';

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'remote-shared-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

function runCli(root: string) {
  const result = spawnSync('node', ['scripts/check-remote-shared.ts', '--root', root], { encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

const CLEAN = 'var mf_catalog;(()=>{"use strict";/* contenedor */})();';

/** Un shell que provee sin consumir: registra lo compartido y lo pide desde el HTML. */
const HOST = {
  'apps/shell/dist/index.html':
    '<script defer src="/static/js/lib-react.1.js"></script><script defer src="/static/js/lib-shell-api.1.js"></script><script defer src="/static/js/index.1.js"></script>',
  'apps/shell/dist/static/js/index.1.js':
    's.initializeSharingData={scopeToSharingDataMapping:{default:[{name:"@indicast/shell-api"},{name:"react-dom"},{name:"react/jsx-runtime"},{name:"react"}]}}',
};
const WITH_REACT = `!function(){var e={${sharedMarkers.react}:{}};}();`;

describe('remotes sin dependencias compartidas', () => {
  it('Un remote no empaqueta las dependencias compartidas', () => {
    const clean = repo({
      ...HOST,
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      'apps/shell/dist/static/js/lib-react.1.js': WITH_REACT, // el shell sí provee React
    });
    expect(runCli(clean).status).toBe(0);

    const bundled = repo({
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      'apps/mf-catalog/dist/static/js/async/react.js': WITH_REACT,
    });
    const { status, output } = runCli(bundled);
    expect(status).toBe(1);
    expect(output).toContain('mf-catalog');
    expect(output).toContain('static/js/async/react.js');
    expect(output).toContain('react');
  });

  it('detecta también el renderizador y el contrato del shell', () => {
    const root = repo({
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      'apps/mf-catalog/dist/static/js/a.js': `x("${sharedMarkers['react-dom']}")`,
      'apps/mf-catalog/dist/static/js/b.js': `y.displayName="${sharedMarkers['@indicast/shell-api']}"`,
    });

    const { violations } = findBundledShared({ root });

    expect(violations.map((v) => v.dependency).sort()).toEqual(['@indicast/shell-api', 'react-dom']);
  });

  it('Ningún remote empaqueta el SDK de monitorización', () => {
    // La marca es el objeto global del SDK: sobrevive a la minificación (add-error-monitoring, D9).
    const root = repo({
      'apps/mf-podcast/dist/remoteEntry.js': CLEAN,
      'apps/mf-podcast/dist/static/js/async/sentry.js':
        'var t=globalThis.__SENTRY__=globalThis.__SENTRY__||{};',
      'apps/shell/dist/static/js/async/lazy-monitoring.js': 'globalThis.__SENTRY__={}', // el shell sí lo lleva
    });

    const { violations } = findBundledShared({ root });

    expect(violations).toEqual([
      { remote: 'mf-podcast', file: 'static/js/async/sentry.js', dependency: '@sentry/browser' },
    ]);
  });

  it('Un remote no empaqueta el design system', () => {
    const root = repo({
      ...HOST,
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      'apps/mf-catalog/dist/static/js/async/ui.js': `Reflect.set(globalThis,"${providedByShell['@indicast/ui']}",!0)`,
      // El shell sí lo incluye: es quien lo carga para todos.
      'apps/shell/dist/static/js/async/lazy-ui.js': `Reflect.set(globalThis,"${providedByShell['@indicast/ui']}",!0)`,
    });

    const { status, output } = runCli(root);

    expect(status).toBe(1);
    expect(output).toContain('mf-catalog');
    expect(output).toContain('@indicast/ui');
    expect(output).not.toContain('apps/shell');
  });

  it('detecta una copia del cliente de datos en un remote', () => {
    const root = repo({
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      'apps/mf-catalog/dist/static/js/a.js': `Reflect.set(globalThis,"${providedByShell['@indicast/data']}",x)`,
    });

    const { violations } = findBundledShared({ root });

    expect(violations.map((v) => v.dependency)).toEqual(['@indicast/data']);
  });

  it('detecta también los estilos del design system copiados en el CSS de un remote', () => {
    const root = repo({
      'apps/mf-catalog/dist/remoteEntry.js': CLEAN,
      // Usar los tokens está bien; definirlos es copiar los estilos del shell.
      'apps/mf-catalog/dist/static/css/ok.css': '.x{color:var(--ic-ink)}',
      'apps/mf-catalog/dist/static/css/copia.css': ':root{--ic-ink:#0b0d10}',
    });

    const { violations } = findBundledShared({ root });

    expect(violations).toEqual([
      { remote: 'mf-catalog', file: 'static/css/copia.css', dependency: '@indicast/ui/styles.css' },
    ]);
  });

  it('falla si no encuentra ningún remote compilado', () => {
    const { status, output } = runCli(repo({ 'apps/shell/dist/index.html': '' }));
    expect(status).toBe(1);
    expect(output).toContain('remoteEntry.js');
  });
});

describe('el shell provee lo compartido sin consumirlo', () => {
  it('El shell provee las dependencias compartidas sin el código para consumirlas', () => {
    expect(findHostSharingIssues({ root: repo(HOST) })).toEqual([]);

    // Con el runtime de consumo: datos de versión requerida en la entrada.
    const consuming = repo({
      ...HOST,
      'apps/shell/dist/static/js/index.1.js': `${HOST['apps/shell/dist/static/js/index.1.js']};F.consumes={react:{requiredVersion:"^19.0.0"}}`,
    });
    expect(findHostSharingIssues({ root: consuming })).toEqual([
      'la entrada del shell incluye el código para consumir dependencias compartidas (requiredVersion)',
    ]);

    // Sin registrar React, o con React pedido por la entrada y no desde el HTML.
    const missing = repo({
      'apps/shell/dist/index.html': '<script defer src="/static/js/index.1.js"></script>',
      'apps/shell/dist/static/js/index.1.js':
        's.initializeSharingData={scopeToSharingDataMapping:{default:[{name:"react"}]}}',
    });
    expect(findHostSharingIssues({ root: missing })).toEqual([
      'el shell no registra «react/jsx-runtime» en el share scope',
      'el shell no registra «react-dom» en el share scope',
      'el shell no registra «@indicast/shell-api» en el share scope',
      'el HTML del shell no pide lib-react a la vez que la entrada',
      'el HTML del shell no pide lib-shell-api a la vez que la entrada',
    ]);

    // Y el CLI falla con el motivo.
    const { status, output } = runCli(
      repo({
        ...HOST,
        ...{ 'apps/mf-catalog/dist/remoteEntry.js': CLEAN },
        'apps/shell/dist/static/js/index.1.js': 'requiredVersion',
      }),
    );
    expect(status).toBe(1);
    expect(output).toContain('share scope');
  });

  it('falla si no encuentra el build del shell', () => {
    expect(findHostSharingIssues({ root: repo({}) })).toEqual([
      'no hay build del shell: falta apps/shell/dist/index.html',
    ]);
  });
});
