/**
 * Aprendizaje del predictor (add-search-prediction, D2). Llega en `lazy-predict` con el
 * preparador: el primer render solo lee el historial (`model.ts`).
 */
import { weight, weightOf, type Model, type Stored, type Weights } from './model';

/** Por debajo, sale del historial: 4,3 vidas medias, unos 30 días sin visitas. */
const FORGOTTEN = 0.05;
const MAX_DESTINATIONS = 50;
const MAX_QUERIES = 100;

/** Como el filtro del catálogo, pero sin depender del dominio: minúsculas, sin tildes y sin espacios de más. */
export const normalize = (text: string): string =>
  text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

/**
 * Deja los `max` de más peso y quita lo caducado. `keep`, lo que se acaba de aprender, se queda
 * siempre: con el historial lleno, si no, nada nuevo podría entrar.
 */
function trim(weights: Weights, now: number, max: number, keep?: string): void {
  const kept = [...weights]
    .filter(([key]) => key !== keep)
    .sort(([, a], [, b]) => weight(b, now) - weight(a, now))
    .slice(0, keep ? max - 1 : max);
  const learned = keep && weights.get(keep);
  weights.clear();
  if (learned) weights.set(keep, learned);
  for (const [key, value] of kept) if (weight(value, now) >= FORGOTTEN) weights.set(key, value);
}

/** Quita lo caducado; `true` si había algo que quitar. */
export function prune(model: Model, now: number): boolean {
  const before = model.d.size + model.q.size;
  trim(model.d, now, MAX_DESTINATIONS);
  trim(model.q, now, MAX_QUERIES);
  return model.d.size + model.q.size < before;
}

const bump = (weights: Weights, key: string, now: number, max: number) => {
  weights.set(key, [weightOf(weights, key, now) + 1, now]);
  trim(weights, now, max, key);
};

/** Una visita a `destination`; con `query`, también la asociación de esa búsqueda con el destino. */
export function learn(model: Model, destination: string, query: string, now: number): void {
  bump(model.d, destination, now, MAX_DESTINATIONS);
  const wanted = normalize(query);
  if (wanted) bump(model.q, `${wanted}\n${destination}`, now, MAX_QUERIES);
}

const pack = (weights: Weights): Stored => [...weights].map(([key, [w, t]]) => [key, w, t]);

export const write = (model: Model): string => JSON.stringify({ d: pack(model.d), q: pack(model.q) });
