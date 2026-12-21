import type { Prediction } from '@indicast/shell-api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { createShellData } from './data';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('shell', () => {
  it('da la predicción a toda la app: los enlaces del shell también avisan de la intención', () => {
    window.history.replaceState(null, '', '/no-existe');
    const prediction: Prediction = {
      frequent: () => [],
      anticipate: vi.fn(),
      intent: vi.fn(),
      forget: vi.fn(),
      subscribe: () => () => undefined,
      version: () => 0,
    };
    const data = createShellData({
      fetch: () => Promise.reject(new Error('Sin red')),
      storage: null,
      expose: false,
    });

    render(<App data={data} prediction={prediction} />);
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Ir al inicio' }));

    expect(prediction.intent).toHaveBeenCalledExactlyOnceWith('/', 'press');
  });
});
