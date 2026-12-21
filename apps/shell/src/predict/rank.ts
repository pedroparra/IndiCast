/**
 * Probabilidad estimada de que se abra cada candidato con la búsqueda actual (add-search-prediction,
 * D2). Va en el chunk diferido: solo la necesita el preparador.
 */
import { normalize } from './learn';
import { weight, weightOf, type Model } from './model';

/** Suavizado aditivo: cuantos más candidatos, más evidencia hace falta. */
const ALPHA = 0.1;
/** Una asociación es evidencia directa para esta búsqueda; la frecuencia, solo el punto de partida. */
const ASSOCIATION = 3;

/** `[destino, cuota]` de cada candidato, de más a menos probable. */
export function shares(
  model: Model,
  query: string,
  candidates: readonly string[],
  now: number,
): [path: string, share: number][] {
  const wanted = normalize(query);
  const boost = new Map<string, number>();
  if (wanted) {
    for (const [key, value] of model.q) {
      const [stored = '', destination = ''] = key.split('\n');
      // Se está escribiendo una búsqueda conocida, o se ha escrito más de lo que se escribió.
      if (stored.startsWith(wanted) || wanted.startsWith(stored)) {
        boost.set(destination, (boost.get(destination) ?? 0) + weight(value, now));
      }
    }
  }
  const scores = candidates.map(
    (path) => [path, weightOf(model.d, path, now) + ASSOCIATION * (boost.get(path) ?? 0) + ALPHA] as const,
  );
  const total = scores.reduce((sum, [, score]) => sum + score, 0);
  return scores.map(([path, score]): [string, number] => [path, score / total]).sort((a, b) => b[1] - a[1]);
}
