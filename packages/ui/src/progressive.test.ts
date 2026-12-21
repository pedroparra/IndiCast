import { describe, expect, it } from 'vitest';
import { defineElements } from './index';

// Archivo propio: Vitest aísla cada archivo, así que aquí aún no hay nada registrado.
describe('mejora progresiva', () => {
  it('El contenido funciona antes de que carguen los componentes', () => {
    document.body.innerHTML = `
      <ic-search>
        <label for="q">Buscar podcast</label>
        <input id="q" type="search">
      </ic-search>
      <ic-sortable-table>
        <table>
          <caption>Episodios</caption>
          <thead><tr><th scope="col"><button type="button">Título</button></th></tr></thead>
          <tbody><tr><td>B</td></tr><tr><td>A</td></tr><tr><td>C</td></tr></tbody>
        </table>
      </ic-sortable-table>`;
    const input = document.querySelector('input');
    const rows = [...document.querySelectorAll('tbody tr')];

    // Antes de registrar: HTML nativo, visible y operable.
    expect(customElements.get('ic-search')).toBeUndefined();
    if (!input) throw new Error('falta el input');
    input.value = 'joe';
    expect(input.value).toBe('joe');
    expect(rows).toHaveLength(3);

    defineElements();

    // Después: los mismos nodos, ahora mejorados.
    expect(document.querySelector('input')).toBe(input);
    expect(input.value).toBe('joe');
    expect([...document.querySelectorAll('tbody tr')]).toEqual(rows);
    expect(document.querySelector('th button')?.getAttribute('aria-description')).toBe('Ordenable');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    expect(document.activeElement).toBe(input);
  });
});
