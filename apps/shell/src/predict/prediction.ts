/**
 * La predicción del shell (add-search-prediction, D1 y D10): el objeto de `PredictionContext`.
 * Va en el chunk inicial porque las sugerencias se leen al pintar. Aprender y decidir qué preparar
 * llega después, en `lazy-predict`, y se conecta con `attach`.
 */
import type { Prediction } from '@indicast/shell-api';
import { frequent, read, type Model } from './model';

export const STORAGE_KEY = 'indicast:predict:v1';

/** Lo que aporta el chunk diferido. */
export interface Preparer {
  readonly anticipate: Prediction['anticipate'];
  readonly intent: Prediction['intent'];
}

interface Options {
  storage?: Storage | null;
  now?: () => number;
}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createPrediction({ storage = defaultStorage(), now = Date.now }: Options = {}) {
  let saved: string | null = null;
  try {
    saved = storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    // Sin acceso al almacenamiento: se empieza de cero y se aprende en memoria.
  }
  const model: Model = read(saved);
  const listeners = new Set<() => void>();
  let version = 0;
  let preparer: Preparer | undefined;
  let last: Parameters<Preparer['anticipate']> | undefined;

  /** El historial ha cambiado: las sugerencias se vuelven a leer. */
  function changed(): void {
    version++;
    for (const listener of listeners) listener();
  }

  /** Guarda el historial; `null` lo borra. Lleno o bloqueado, sigue en memoria durante la sesión. */
  function store(value: string | null): void {
    try {
      if (value === null) storage?.removeItem(STORAGE_KEY);
      else storage?.setItem(STORAGE_KEY, value);
    } catch {
      // Nada que hacer: el modelo en memoria sigue valiendo.
    }
  }

  const prediction: Prediction = {
    frequent: (candidates, limit) => frequent(model, candidates, limit, now()),
    anticipate: (query, candidates) => {
      last = [query, candidates];
      preparer?.anticipate(query, candidates);
    },
    intent: (path, signal) => {
      preparer?.intent(path, signal);
    },
    forget: () => {
      model.d.clear();
      model.q.clear();
      store(null);
      changed();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };

  return {
    prediction,
    model,
    store,
    changed,
    /** Conecta el preparador y le repite la última búsqueda, por si la vista llegó antes. */
    attach: (next: Preparer) => {
      preparer = next;
      if (last) next.anticipate(...last);
    },
  };
}
