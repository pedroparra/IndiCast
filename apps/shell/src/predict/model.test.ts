import { describe, expect, it } from 'vitest';
import { learn, normalize, prune, write } from './learn';
import { emptyModel, frequent, read, weight } from './model';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 21, 9, 0);

describe('modelo del predictor', () => {
  it('Lo que no se repite pierde peso y acaba caducando', () => {
    const model = emptyModel();
    learn(model, '/podcast/1', 'disgr', T0);

    const entry = model.d.get('/podcast/1');
    if (!entry) throw new Error('sin entrada');
    expect(weight(entry, T0 + 7 * DAY)).toBeCloseTo(0.5);

    expect(prune(model, T0 + 29 * DAY)).toBe(false);
    expect(model.d.has('/podcast/1')).toBe(true);
    expect(prune(model, T0 + 31 * DAY)).toBe(true);
    expect(model.d.size).toBe(0);
    expect(model.q.size).toBe(0);
  });

  it('El historial del predictor no crece sin límite', () => {
    const model = emptyModel();
    // 60 destinos y 120 búsquedas; el destino i se visita i + 1 veces.
    for (let i = 0; i < 60; i++) {
      for (let n = 0; n <= i; n++)
        learn(model, `/podcast/${String(i)}`, `busqueda ${String(i)} ${String(n % 2)}`, T0);
    }

    expect(model.d.size).toBe(50);
    expect(model.q.size).toBe(100);
    // Se conservan los de más peso: los diez menos visitados han salido.
    expect(model.d.has('/podcast/9')).toBe(false);
    expect(model.d.has('/podcast/10')).toBe(true);
    const saved = JSON.parse(write(model)) as { d: unknown[]; q: unknown[] };
    expect(saved.d).toHaveLength(50);
    expect(saved.q).toHaveLength(100);
  });

  it('suma visitas con decaimiento y asocia la búsqueda normalizada', () => {
    const model = emptyModel();
    learn(model, '/podcast/1', '  Disgr ', T0);
    learn(model, '/podcast/1', 'DISGR', T0 + 7 * DAY);
    learn(model, '/podcast/2', '', T0 + 7 * DAY);

    expect(weight(model.d.get('/podcast/1') ?? [0, 0], T0 + 7 * DAY)).toBeCloseTo(1.5);
    expect([...model.q.keys()]).toEqual(['disgr\n/podcast/1']);
    expect(normalize('  Música   Clásica ')).toBe('musica clasica');
  });

  it('lo frecuente exige al menos dos visitas recientes, entre los candidatos y de más a menos', () => {
    const model = emptyModel();
    for (const path of ['/podcast/1', '/podcast/1', '/podcast/2', '/podcast/3', '/podcast/3', '/podcast/3'])
      learn(model, path, '', T0);

    expect(frequent(model, ['/podcast/1', '/podcast/2', '/podcast/3'], 3, T0)).toEqual([
      '/podcast/3',
      '/podcast/1',
    ]);
    expect(frequent(model, ['/podcast/1', '/podcast/2'], 3, T0)).toEqual(['/podcast/1']);
    expect(frequent(model, ['/podcast/1', '/podcast/3'], 1, T0)).toEqual(['/podcast/3']);
    // Dos visitas de hace cuatro días ya no llegan.
    expect(frequent(model, ['/podcast/1'], 3, T0 + 4 * DAY)).toEqual([]);
  });

  it('lee lo que escribe y descarta lo que no entiende', () => {
    const model = emptyModel();
    learn(model, '/podcast/1', 'disgr', T0);
    expect(read(write(model))).toEqual(model);
    expect(read(null)).toEqual(emptyModel());
    expect(read('{"d":7}')).toEqual(emptyModel());
    expect(read('no es json')).toEqual(emptyModel());
  });
});
