import type { Query } from '@indicast/data';
import type { ComponentType } from 'react';
import { initSharing } from './sharing';

/**
 * Cargador de remotes sobre el contenedor de Module Federation 1.0 (design.md, D2).
 *
 * 1. Inyecta el <script> del remoteEntry.js configurado en /remotes.config.js.
 * 2. Inicializa el share scope para que el remote use el React del shell.
 * 3. Pide el módulo expuesto al contenedor.
 *
 * Si la descarga falla, el siguiente intento inyecta el script de nuevo con un
 * parámetro que evita la caché, sin recargar la página.
 */
export interface RemoteModule {
  default: ComponentType;
  /**
   * Datos que necesita cada ruta del remote, para prepararla antes de abrirla
   * (add-search-prediction, D7). Opcional: sin él, el remote se prepara solo con su código.
   */
  queries?: (params: Readonly<Record<string, string>>) => readonly Query<unknown>[];
}

interface Container {
  init(shareScope: unknown): Promise<void> | void;
  get(module: string): Promise<() => unknown>;
}

const containers = new Map<string, Promise<Container>>();
const failures = new Map<string, number>();

function entryUrl(name: string): string {
  const url = window.__INDICAST_REMOTES__?.[name];
  if (!url) throw new Error(`El remote «${name}» no está en remotes.config.js.`);
  const retries = failures.get(name) ?? 0;
  return retries === 0 ? url : `${url}${url.includes('?') ? '&' : '?'}retry=${retries}`;
}

function injectScript(src: string, name: string): Promise<HTMLScriptElement> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      resolve(script);
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`No se ha podido descargar el remote «${name}» (${src}).`));
    };
    document.head.append(script);
  });
}

async function startContainer(name: string): Promise<Container> {
  const src = entryUrl(name);
  const script = await injectScript(src, name);
  const container = (window as unknown as Record<string, Container | undefined>)[name];
  if (!container) {
    script.remove();
    throw new Error(`${src} no ha registrado el contenedor «${name}».`);
  }
  await container.init(await initSharing());
  return container;
}

function getContainer(name: string): Promise<Container> {
  let container = containers.get(name);
  if (!container) {
    container = startContainer(name);
    containers.set(name, container);
    container.catch(() => {
      containers.delete(name);
      failures.set(name, (failures.get(name) ?? 0) + 1);
    });
  }
  return container;
}

export async function loadRemote(name: string, module: string): Promise<RemoteModule> {
  const container = await getContainer(name);
  const factory = await container.get(module);
  return factory() as RemoteModule;
}
