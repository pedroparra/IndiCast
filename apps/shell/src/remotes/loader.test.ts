import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SHARE_SCOPE = { react: {} };
vi.mock('./sharing', () => ({ initSharing: vi.fn(() => Promise.resolve(SHARE_SCOPE)) }));

const ENTRY = 'http://remote.test/remoteEntry.js';
const App: ComponentType = () => null;

function lastScript(): HTMLScriptElement {
  const scripts = document.head.querySelectorAll('script');
  const script = scripts[scripts.length - 1];
  if (!script) throw new Error('No se ha inyectado ningún <script>.');
  return script;
}

function fakeContainer(exposed: unknown) {
  return {
    init: vi.fn(() => Promise.resolve()),
    get: vi.fn(() => Promise.resolve(() => exposed)),
  };
}

async function importLoader() {
  vi.resetModules();
  return import('./loader');
}

describe('cargador de remotes', () => {
  beforeEach(() => {
    window.__INDICAST_REMOTES__ = { mf_catalog: ENTRY };
  });

  afterEach(() => {
    document.head.querySelectorAll('script').forEach((s) => {
      s.remove();
    });
    Reflect.deleteProperty(window, 'mf_catalog');
    delete window.__INDICAST_REMOTES__;
  });

  it('carga el módulo expuesto de un remote configurado', async () => {
    const { loadRemote } = await importLoader();
    const pending = loadRemote('mf_catalog', './App');

    const script = lastScript();
    expect(script.src).toBe(ENTRY);
    const container = fakeContainer({ default: App });
    Object.assign(window, { mf_catalog: container });
    script.dispatchEvent(new Event('load'));

    await expect(pending).resolves.toEqual({ default: App });
    expect(container.init).toHaveBeenCalledWith(SHARE_SCOPE);
    expect(container.get).toHaveBeenCalledWith('./App');
  });

  it('un remoteEntry.js que falla se puede reintentar', async () => {
    const { loadRemote } = await importLoader();

    const first = loadRemote('mf_catalog', './App');
    const failed = lastScript();
    failed.dispatchEvent(new Event('error'));
    await expect(first).rejects.toThrow('mf_catalog');
    expect(failed.isConnected).toBe(false);

    const second = loadRemote('mf_catalog', './App');
    const retry = lastScript();
    expect(retry).not.toBe(failed);
    expect(retry.src).toMatch(/^http:\/\/remote\.test\/remoteEntry\.js\?retry=\d+$/);
    Object.assign(window, { mf_catalog: fakeContainer({ default: App }) });
    retry.dispatchEvent(new Event('load'));

    await expect(second).resolves.toEqual({ default: App });
  });

  it('reutiliza el contenedor ya inicializado', async () => {
    const { loadRemote } = await importLoader();
    const container = fakeContainer({ default: App });

    const first = loadRemote('mf_catalog', './App');
    Object.assign(window, { mf_catalog: container });
    lastScript().dispatchEvent(new Event('load'));
    await first;
    await loadRemote('mf_catalog', './App');

    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    expect(container.init).toHaveBeenCalledTimes(1);
    expect(container.get).toHaveBeenCalledTimes(2);
  });

  it('falla con un error claro si el remote no está configurado', async () => {
    const { loadRemote } = await importLoader();
    await expect(loadRemote('desconocido', './App')).rejects.toThrow('desconocido');
  });

  it('falla si el remoteEntry.js no registra el contenedor', async () => {
    const { loadRemote } = await importLoader();
    const pending = loadRemote('mf_catalog', './App');
    lastScript().dispatchEvent(new Event('load'));
    await expect(pending).rejects.toThrow('mf_catalog');
  });
});
