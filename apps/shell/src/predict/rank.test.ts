import { describe, expect, it } from 'vitest';
import { learn } from './learn';
import { emptyModel } from './model';
import { shares } from './rank';

const T0 = Date.UTC(2026, 11, 21, 9, 0);
const candidates = (n: number) => Array.from({ length: n }, (_, i) => `/podcast/${String(i)}`);

describe('cuota estimada de cada candidato', () => {
  it('un único candidato tiene siempre el 100 %', () => {
    expect(shares(emptyModel(), '8400000000017', ['/podcast/7'], T0)).toEqual([['/podcast/7', 1]]);
  });

  it('suaviza: una visita entre 30 resultados no basta, dos búsquedas iguales que llevaron al mismo sí', () => {
    const once = emptyModel();
    learn(once, '/podcast/0', '', T0);
    expect(shares(once, 'd', candidates(30), T0)[0]?.[1]).toBeCloseTo(1.1 / 4);

    const twice = emptyModel();
    learn(twice, '/podcast/0', 'disgraceland', T0);
    learn(twice, '/podcast/0', 'disgraceland', T0);
    const [top] = shares(twice, 'dis', candidates(30), T0);
    expect(top?.[0]).toBe('/podcast/0');
    expect(top?.[1]).toBeCloseTo(8.1 / 11);
  });

  it('la asociación cuenta en las dos direcciones del prefijo y solo para su destino', () => {
    const model = emptyModel();
    learn(model, '/podcast/1', 'disgr', T0);
    const boosted = (query: string) => shares(model, query, ['/podcast/1', '/podcast/2'], T0)[0];

    // «dis» es el principio de «disgr»; «disgraceland» lo continúa; «song» no tiene nada que ver.
    expect(boosted('dis')?.[1]).toBeCloseTo(4.1 / 4.2);
    expect(boosted('Disgraceland')?.[1]).toBeCloseTo(4.1 / 4.2);
    expect(boosted('song')?.[1]).toBeCloseTo(1.1 / 1.2);
  });
});
