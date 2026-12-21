import { navigate } from '@indicast/shell-api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPrediction, STORAGE_KEY, type Preparer } from './prediction';
import { createPreparer } from './preparer';

const T0 = Date.UTC(2026, 11, 21, 9, 0);

function memoryStorage(failing = false): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      if (failing) throw new DOMException('Bloqueado', 'SecurityError');
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
    clear: () => {
      items.clear();
    },
  };
}

/** Como la tabla de rutas: solo el detalle del podcast se prepara (y se aprende). */
const route = (path: string) =>
  /^\/podcast\/[^/]+$/.test(path) ? { remote: 'mf_podcast', name: 'mf-podcast', params: {} } : undefined;
const disposers: (() => void)[] = [];

/** Una predicción con el preparador de verdad conectado, como tras cargar `lazy-predict`. */
function create(storage = memoryStorage(), { attached = true } = {}) {
  const created = createPrediction({ storage, now: () => T0 });
  if (attached) connect(created);
  return created;
}

function connect({ model, store, changed, attach }: ReturnType<typeof createPrediction>) {
  const preparer = createPreparer({
    model,
    store,
    changed,
    data: {
      prefetch: () => Promise.resolve(),
      prefetchStats: () => ({ requests: 0, hits: 0, savedMs: 0, bytes: 0, unusedBytes: 0 }),
    },
    route,
    load: () => Promise.reject(new Error('No se usa')),
    now: () => T0,
  });
  disposers.push(preparer.dispose);
  attach(preparer);
}

async function goBack() {
  window.history.back();
  await new Promise((resolve) => setTimeout(resolve, 20));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  vi.unstubAllGlobals();
});

describe('predicción', () => {
  it('Abrir un destino tras una búsqueda enseña al predictor la búsqueda y el destino', async () => {
    const storage = memoryStorage();
    const { model } = create(storage);

    window.history.replaceState(null, '', '/?q=disgr');
    navigate('/podcast/1');
    await goBack();
    navigate('/podcast/1/episode/9');

    expect([...model.d]).toEqual([['/podcast/1', [1, T0]]]);
    expect([...model.q]).toEqual([['disgr\n/podcast/1', [1, T0]]]);
    // Queda en el dispositivo y otra predicción lo lee al arrancar.
    expect(storage.getItem(STORAGE_KEY)).toContain('disgr\\n/podcast/1');
    expect([...create(storage).model.d]).toEqual([...model.d]);
  });

  it('sin el preparador no aprende ni acumula nada: aprender llega con lazy-predict', () => {
    const storage = memoryStorage();
    const { model } = create(storage, { attached: false });

    navigate('/podcast/1');

    expect(model.d.size).toBe(0);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('avisa a quien escucha y lo frecuente sale del modelo', () => {
    const { prediction } = create();
    const listener = vi.fn();
    prediction.subscribe(listener);
    const before = prediction.version();

    navigate('/podcast/1');
    navigate('/');
    navigate('/podcast/1');

    expect(listener).toHaveBeenCalledTimes(2);
    expect(prediction.version()).not.toBe(before);
    expect(prediction.frequent(['/podcast/1', '/podcast/2'], 3)).toEqual(['/podcast/1']);
  });

  it('borrar vacía el historial, también el guardado', () => {
    const storage = memoryStorage();
    const { prediction } = create(storage);
    navigate('/podcast/1');
    navigate('/podcast/1');

    prediction.forget();

    expect(prediction.frequent(['/podcast/1'], 3)).toEqual([]);
    expect(create(storage).model.d.size).toBe(0);
  });

  it('con un almacenamiento que falla, el historial sigue en memoria', () => {
    const { prediction } = create(memoryStorage(true));
    navigate('/podcast/1');
    navigate('/podcast/1');
    expect(prediction.frequent(['/podcast/1'], 3)).toEqual(['/podcast/1']);
  });

  it('reenvía las señales al preparador cuando llega y le repite la última búsqueda', () => {
    const { prediction, attach } = create(memoryStorage(), { attached: false });
    prediction.intent('/podcast/1', 'press');
    prediction.anticipate('dis', ['/podcast/1']);
    prediction.anticipate('disg', ['/podcast/2']);

    const preparer: Preparer = { anticipate: vi.fn(), intent: vi.fn() };
    attach(preparer);
    prediction.intent('/podcast/3', 'focus');

    expect(preparer.anticipate).toHaveBeenCalledExactlyOnceWith('disg', ['/podcast/2']);
    expect(preparer.intent).toHaveBeenCalledExactlyOnceWith('/podcast/3', 'focus');
  });
});
