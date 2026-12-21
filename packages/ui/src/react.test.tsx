import { act, fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { defineElements, type ScanDetail } from './index';
import type {} from './react';

describe('uso desde React 19', () => {
  it('pasa atributos y conecta los eventos propios con on<evento>', () => {
    defineElements();
    const onScan = vi.fn<(event: CustomEvent<ScanDetail>) => void>();
    const { container } = render(
      <>
        <ic-search scan-max-interval="1000" onic-scan={onScan}>
          <label htmlFor="q">Buscar</label>
          <input id="q" type="search" />
        </ic-search>
        <ic-cover label="Song Exploder" className="grande">
          <img src="" alt="" />
        </ic-cover>
        <ic-relative-time datetime={new Date().toISOString()} />
        <ic-network-status online-label="Conectado" />
        <ic-sortable-table>
          <table>
            <tbody />
          </table>
        </ic-sortable-table>
      </>,
    );

    const cover = container.querySelector('ic-cover');
    expect(cover?.getAttribute('label')).toBe('Song Exploder');
    expect(cover?.getAttribute('class')).toBe('grande');
    expect(cover?.getAttribute('data-initials')).toBe('SE');
    expect(container.querySelector('ic-network-status')?.textContent).toBe('Conectado');
    expect(container.querySelector('ic-relative-time time')?.textContent).toBe('ahora');

    const input = container.querySelector('input');
    if (!input) throw new Error('falta el input');
    act(() => {
      for (const key of ['8', '4', '1', '0']) fireEvent.keyDown(input, { key });
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(onScan).toHaveBeenCalledOnce();
    expect(onScan.mock.calls[0]?.[0].detail.code).toBe('8410');
  });
});
