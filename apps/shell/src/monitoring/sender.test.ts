import { createDataClient, type DataClient, type RequestRecord, type ResourceEntry } from '@indicast/data';
import { createTransport, type Event } from '@sentry/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Navigation } from './monitor';
import { start } from './sender';

const DSN = 'https://clave@sentry.invalid/1';
const REMOTES = {
  mf_catalog: 'http://localhost:3001/remoteEntry.js',
  mf_podcast: 'http://localhost:3002/remoteEntry.js',
};

/** El SDK de verdad, con un transporte que guarda los eventos en vez de enviarlos. */
interface Setup {
  sampleRate?: number;
  navigations?: Navigation[];
  records?: RequestRecord[];
  data?: Pick<DataClient, 'records' | 'ignoreUnattributed'>;
}

function sender({
  sampleRate = 1,
  navigations = [],
  records = [],
  data = { records: () => records, ignoreUnattributed: () => undefined },
}: Setup = {}) {
  const events: Event[] = [];
  const bodies: string[] = [];
  const transport = (options: Parameters<typeof createTransport>[0]) =>
    createTransport(options, (request) => {
      bodies.push(String(request.body));
      const lines = String(request.body).split('\n');
      lines.forEach((line, i) => {
        if (line.includes('"type":"event"')) events.push(JSON.parse(lines[i + 1] ?? '{}') as Event);
      });
      return Promise.resolve({ statusCode: 200 });
    });
  const created = start(
    { dsn: DSN, environment: 'test', release: '1.0.0', sampleRate },
    { navigations, data },
    { transport, remotes: REMOTES },
  );
  const sent = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return events;
  };
  return { ...created, sent, bodies };
}

/** Un error con una pila de Chromium: primero el marco más reciente. */
function thrown(...frames: string[]) {
  const error = new Error('boom');
  error.stack = ['Error: boom', ...frames.map((frame) => `    at ${frame}`)].join('\n');
  return error;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('envío', () => {
  it('Un error global se atribuye al remote que sirve su código', async () => {
    const s = sender();
    // Falla dentro de React, que sirve el shell, pero el culpable es el remote.
    s.send({
      error: thrown(
        'renderWithHooks (http://localhost:3000/static/js/lib-react.1a2b.js:1:100)',
        'Podcast (http://localhost:3002/static/js/async/expuesto.3c4d.js:1:50)',
        'main (http://localhost:3000/static/js/index.5e6f.js:1:10)',
      ),
      level: 'error',
    });
    // Sin marcos de ningún remote: el shell.
    s.send({
      error: thrown('bootstrap (http://localhost:3000/static/js/index.5e6f.js:1:10)'),
      level: 'error',
    });

    const [remote, shell] = await s.sent();
    expect(remote?.tags?.mfe).toBe('mf-podcast');
    expect(shell?.tags?.mfe).toBe('shell');
  });

  it('el MFE que sabe el origen manda sobre la pila', async () => {
    const s = sender();
    s.send({
      error: thrown('x (http://localhost:3002/static/js/async/expuesto.js:1:1)'),
      level: 'error',
      mfe: 'mf-catalog',
    });
    s.send({
      error: 'La URL https://itunes.example/top.json se pide con dos claves.',
      level: 'warning',
      mfes: ['mf-catalog', 'mf-podcast'],
    });
    s.send({
      error: 'Fuera de la capa de datos.',
      level: 'warning',
      context: { url: 'http://localhost:3001/static/js/otra.json', keys: [] },
    });

    const [explicit, duplicate, unattributed] = await s.sent();
    expect(explicit?.tags?.mfe).toBe('mf-catalog');
    expect(duplicate).toMatchObject({ level: 'warning', tags: { mfe: 'mf-catalog + mf-podcast' } });
    expect(duplicate?.message).toContain('https://itunes.example/top.json');
    expect(unattributed?.tags?.mfe).toBe('mf-catalog');
  });

  it('Los envíos de la monitorización no cuentan como peticiones fuera de la capa de datos', () => {
    let observe: (entries: readonly ResourceEntry[]) => void = () => undefined;
    const data = createDataClient({
      storage: null,
      expose: false,
      observeResources: (callback) => {
        observe = callback;
        return () => undefined;
      },
    });
    // Antes de que el SDK envíe nada, la capa de datos ya excluye el origen del DSN (D5).
    sender({ data });

    observe([
      { name: 'https://sentry.invalid/api/1/envelope/?sentry_key=clave', initiatorType: 'fetch' },
      { name: 'https://sentry.invalid.otro.example/datos.json', initiatorType: 'fetch' },
    ]);

    expect(data.records().map((r) => r.url)).toEqual(['https://sentry.invalid.otro.example/datos.json']);
    data.dispose();
  });

  it('Un evento lleva las navegaciones y peticiones previas, sin búsquedas', async () => {
    window.history.replaceState(null, '', '/podcast/1?q=cliente-secreto');
    const s = sender({
      navigations: [
        { path: '/', at: 1_000 },
        { path: '/podcast/1', at: 3_000 },
      ],
      records: [
        {
          id: 'a',
          at: 2_000,
          mfe: 'mf-podcast',
          key: 'podcast:1',
          url: 'https://itunes.example/lookup?id=1&term=cliente-secreto',
          source: 'network',
          status: 200,
          duration: 120,
          attempts: 1,
        },
      ],
    });

    s.send({ error: new Error('tras navegar'), level: 'error' });

    const [event] = await s.sent();
    expect(event?.breadcrumbs?.map((b) => [b.category, b.message])).toEqual([
      ['navigation', '/'],
      ['data', 'network podcast:1'],
      ['navigation', '/podcast/1'],
    ]);
    expect(event?.breadcrumbs?.[1]?.data).toMatchObject({
      mfe: 'mf-podcast',
      status: 200,
      duration: 120,
      url: 'https://itunes.example/lookup',
    });
    expect(event).toMatchObject({ environment: 'test', release: '1.0.0' });
    // Nada de lo que se buscó ni de la persona.
    expect(JSON.stringify(event)).not.toContain('cliente-secreto');
    expect(event?.user).toBeUndefined();
  });
});

describe('peticiones', () => {
  it('al ocultarse la página no envía informes de eventos descartados: una avalancha no suma peticiones', async () => {
    const { send, sent, bodies } = sender({ sampleRate: 0 });
    send({ error: new Error('descartado por el muestreo'), level: 'error' });
    await sent();

    const visibility = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
      await sent();
    } finally {
      // Devuelve el valor del prototipo.
      Reflect.deleteProperty(document, 'visibilityState');
      if (visibility) expect(document.visibilityState).toBe('visible');
    }

    expect(bodies).toEqual([]);
  });

  it('un aviso de petición fuera de la capa llega sin MFEs y se atribuye por su URL', async () => {
    const { send, sent } = sender();
    send({
      error: 'La URL se pide fuera de la capa de datos.',
      level: 'warning',
      mfes: [],
      context: { url: 'http://localhost:3002/static/data.json?q=secreto', keys: [] },
    });
    const [event] = await sent();
    expect(event?.tags?.mfe).toBe('mf-podcast');
  });
});
