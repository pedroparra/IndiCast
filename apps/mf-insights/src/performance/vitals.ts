/**
 * Web Vitals de la página (add-insight-pages, D4), en el chunk diferido `lazy-vitals`.
 * `web-vitals` observa con `buffered`: lo ocurrido antes de abrir la página también cuenta.
 */
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';

export interface Vital {
  readonly name: Metric['name'];
  readonly value: number;
  readonly rating: Metric['rating'];
}

type Listener = (vitals: ReadonlyMap<Metric['name'], Vital>) => void;

const latest = new Map<Metric['name'], Vital>();
const listeners = new Set<Listener>();
let started = false;

function report({ name, value, rating }: Metric): void {
  latest.set(name, { name, value, rating });
  for (const listener of listeners) listener(new Map(latest));
}

/** La librería no permite dejar de observar: se empieza una sola vez y se reparte a quien escuche. */
export function watchVitals(listener: Listener): () => void {
  if (!started) {
    started = true;
    const options = { reportAllChanges: true };
    onLCP(report, options);
    onCLS(report, options);
    onINP(report, options);
  }
  listeners.add(listener);
  listener(new Map(latest));
  return () => {
    listeners.delete(listener);
  };
}
