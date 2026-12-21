import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Link,
  navigate,
  onNavigate,
  PredictionContext,
  useAnticipate,
  useFrequent,
  type Prediction,
} from './index';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Predicción falsa: registra lo que le llega y devuelve lo que diga `frequent`. */
function fakePrediction(frequent: readonly string[] = []) {
  const listeners = new Set<() => void>();
  let version = 0;
  let current = frequent;
  const prediction: Prediction = {
    frequent: vi.fn((candidates: readonly string[], limit: number) =>
      current.filter((path) => candidates.includes(path)).slice(0, limit),
    ),
    anticipate: vi.fn(),
    intent: vi.fn(),
    forget: vi.fn(() => {
      current = [];
      version++;
      for (const listener of listeners) listener();
    }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };
  return prediction;
}

describe('onNavigate', () => {
  it('avisa con el destino y el origen en cada push, y no en replace ni al ir atrás', async () => {
    window.history.replaceState(null, '', '/?q=dis');
    const seen: string[] = [];
    const stop = onNavigate((to, from) => {
      seen.push(`${from.path}${from.search} → ${to.path}${to.search}`);
    });

    navigate('/podcast/1');
    navigate('/podcast/1?sort=date', { replace: true });
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    stop();
    navigate('/podcast/2');

    expect(seen).toEqual(['/?q=dis → /podcast/1']);
  });
});

describe('intención en Link', () => {
  it('avisa con su destino al pulsarse y al recibir el foco, y llama a los manejadores propios', () => {
    const prediction = fakePrediction();
    const onPointerDown = vi.fn();
    const onFocus = vi.fn();
    render(
      <PredictionContext value={prediction}>
        <Link to="/podcast/7" onPointerDown={onPointerDown} onFocus={onFocus}>
          Disgraceland
        </Link>
      </PredictionContext>,
    );
    const link = screen.getByRole('link', { name: 'Disgraceland' });

    fireEvent.pointerDown(link, { pointerType: 'mouse' });
    fireEvent.pointerDown(link, { pointerType: 'touch' });
    fireEvent.focus(link);

    // Un toque en pantalla puede ser el inicio de un scroll: se distingue.
    expect(prediction.intent).toHaveBeenNthCalledWith(1, '/podcast/7', 'press');
    expect(prediction.intent).toHaveBeenNthCalledWith(2, '/podcast/7', 'touch');
    expect(prediction.intent).toHaveBeenNthCalledWith(3, '/podcast/7', 'focus');
    expect(onPointerDown).toHaveBeenCalledTimes(2);
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('sin predicción, pulsar y enfocar no fallan', () => {
    render(<Link to="/podcast/7">Disgraceland</Link>);
    const link = screen.getByRole('link', { name: 'Disgraceland' });
    expect(() => {
      fireEvent.pointerDown(link);
      fireEvent.focus(link);
    }).not.toThrow();
  });
});

function Frequent({ candidates }: { candidates: readonly string[] }) {
  const { paths, forget } = useFrequent(candidates, 2);
  return (
    <>
      <p data-testid="paths">{paths.join(' ')}</p>
      <button type="button" onClick={forget}>
        Borrar
      </button>
    </>
  );
}

describe('useFrequent', () => {
  it('devuelve los destinos frecuentes entre los candidatos y se actualiza al borrar', () => {
    const prediction = fakePrediction(['/podcast/1', '/podcast/9', '/podcast/2']);
    render(
      <PredictionContext value={prediction}>
        <Frequent candidates={['/podcast/1', '/podcast/2', '/podcast/3']} />
      </PredictionContext>,
    );
    expect(screen.getByTestId('paths').textContent).toBe('/podcast/1 /podcast/2');

    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));

    expect(prediction.forget).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('paths').textContent).toBe('');
  });

  it('sin predicción, no hay destinos y borrar no hace nada', () => {
    render(<Frequent candidates={['/podcast/1']} />);
    expect(screen.getByTestId('paths').textContent).toBe('');
    expect(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    }).not.toThrow();
  });
});

function Anticipate({ query, candidates }: { query: string; candidates: readonly string[] }) {
  useAnticipate(query, candidates);
  return null;
}

describe('useAnticipate', () => {
  it('informa de la búsqueda y los candidatos cada vez que cambian', () => {
    const prediction = fakePrediction();
    const all = ['/podcast/1', '/podcast/2'];
    const one = ['/podcast/2'];
    const { rerender } = render(
      <PredictionContext value={prediction}>
        <Anticipate query="" candidates={all} />
      </PredictionContext>,
    );
    rerender(
      <PredictionContext value={prediction}>
        <Anticipate query="dis" candidates={one} />
      </PredictionContext>,
    );

    expect(prediction.anticipate).toHaveBeenNthCalledWith(1, '', all);
    expect(prediction.anticipate).toHaveBeenNthCalledWith(2, 'dis', one);
  });

  it('sin predicción, no falla', () => {
    expect(() => render(<Anticipate query="dis" candidates={[]} />)).not.toThrow();
  });
});
