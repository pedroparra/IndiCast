/**
 * Predicción de búsquedas (add-search-prediction, D1, D3 y D9): el contrato. El shell aprende y
 * decide qué preparar; las vistas solo informan de lo que se puede abrir y muestran lo frecuente.
 * Sin `PredictionContext` todo sigue funcionando: los hooks no hacen nada.
 */
import { createContext, use, useEffect, useSyncExternalStore } from 'react';

/** Funciones sueltas, sin `this`: los hooks las pasan tal cual a React. */
export interface Prediction {
  /** Destinos de entre `candidates` con al menos dos visitas recientes, de más a menos consultado. */
  readonly frequent: (candidates: readonly string[], limit: number) => readonly string[];
  /** La vista informa de lo que se puede abrir desde ella con la búsqueda actual. */
  readonly anticipate: (query: string, candidates: readonly string[]) => void;
  /** Intención sobre un enlace: pulsarlo o detenerse en él con el foco. */
  /**
   * Intención sobre un enlace: `press` con ratón o lápiz (casi siempre acaba en clic), `touch` en
   * pantalla (puede ser el inicio de un scroll) y `focus` con el teclado.
   */
  readonly intent: (path: string, signal: 'press' | 'touch' | 'focus') => void;
  /** Borra el historial del dispositivo. */
  readonly forget: () => void;
  readonly subscribe: (listener: () => void) => () => void;
  /** Cambia cada vez que cambia el historial. */
  readonly version: () => number;
}

/** Lo crea el shell, una sola vez. */
export const PredictionContext = createContext<Prediction | null>(null);
PredictionContext.displayName = 'IndiCastPrediction';

const NONE: readonly string[] = [];
const unsubscribed = () => () => undefined;
const unchanged = () => 0;
const nothing = () => undefined;

export function useFrequent(
  candidates: readonly string[],
  limit: number,
): { paths: readonly string[]; forget: () => void } {
  const prediction = use(PredictionContext);
  // Se vuelve a pintar cuando cambia el historial; la lista se calcula aquí, sobre los candidatos de ahora.
  useSyncExternalStore(prediction?.subscribe ?? unsubscribed, prediction?.version ?? unchanged);
  return {
    paths: prediction ? prediction.frequent(candidates, limit) : NONE,
    forget: prediction?.forget ?? nothing,
  };
}

/** Informa al shell de lo que se puede abrir desde esta vista con `query`. */
export function useAnticipate(query: string, candidates: readonly string[]): void {
  const prediction = use(PredictionContext);
  useEffect(() => {
    prediction?.anticipate(query, candidates);
  }, [prediction, query, candidates]);
}
