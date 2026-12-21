/**
 * Modelo del predictor (add-search-prediction, D2): frecencia con decaimiento exponencial.
 * Cada visita suma 1 y el peso se reduce a la mitad cada semana; basta guardar `[peso, fecha]`.
 *
 * Aquí solo lo que necesita el primer render: leer el historial y las sugerencias. Aprender y
 * podar llegan después, con el preparador (`learn.ts`, en `lazy-predict`).
 */

const HALF_LIFE = 7 * 24 * 60 * 60 * 1000;
/** «Al menos dos visitas recientes» (D9). */
const FREQUENT = 1.5;

export type Weight = readonly [w: number, t: number];
export type Weights = Map<string, Weight>;
/** Cómo se guarda: `[clave, peso, fecha]`. */
export type Stored = [key: string, w: number, t: number][];

/** Destinos y asociaciones «búsqueda\ndestino». */
export interface Model {
  readonly d: Weights;
  readonly q: Weights;
}

export const emptyModel = (): Model => ({ d: new Map(), q: new Map() });

export const weight = ([w, t]: Weight, now: number): number => w * 2 ** ((t - now) / HALF_LIFE);

export const weightOf = (weights: Weights, key: string, now: number): number => {
  const found = weights.get(key);
  return found ? weight(found, now) : 0;
};

/** Los candidatos con al menos dos visitas recientes, de más a menos peso. */
export function frequent(model: Model, candidates: readonly string[], limit: number, now: number): string[] {
  return candidates
    .map((path) => [path, weightOf(model.d, path, now)] as const)
    .filter(([, w]) => w >= FREQUENT)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([path]) => path);
}

const unpack = (stored: Stored): Weights => new Map(stored.map(([key, w, t]) => [key, [w, t]]));

/** Lo guardado, o un modelo vacío si falta o no se entiende. */
export function read(raw: string | null): Model {
  try {
    const { d, q } = JSON.parse(raw ?? '') as { d: Stored; q: Stored };
    return { d: unpack(d), q: unpack(q) };
  } catch {
    return emptyModel();
  }
}
