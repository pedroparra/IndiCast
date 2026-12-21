import { afterEach, describe, expect, it } from 'vitest';
import { defineElements } from '../index';

function setup() {
  document.body.innerHTML = `
    <ic-sortable-table>
      <table>
        <caption>Episodios</caption>
        <thead>
          <tr>
            <th scope="col"><button type="button">Título</button></th>
            <th scope="col" data-type="date"><button type="button">Fecha</button></th>
            <th scope="col" data-type="number"><button type="button">Duración</button></th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Bravo</td><td data-value="2026-12-01">1/12/2026</td><td data-value="3600000">1:00:00</td></tr>
          <tr><td>alfa</td><td data-value="2026-12-19">19/12/2026</td><td data-value="540000">9:00</td></tr>
          <tr><td>Charlie</td><td data-value="2026-11-02">2/11/2026</td><td data-value="2700000">45:00</td></tr>
        </tbody>
      </table>
    </ic-sortable-table>`;
  defineElements();
  const button = (name: string) => {
    const found = [...document.querySelectorAll('th button')].find((b) => b.textContent === name);
    if (!(found instanceof HTMLButtonElement)) throw new Error(`falta el botón ${name}`);
    return found;
  };
  const titles = () =>
    [...document.querySelectorAll<HTMLTableRowElement>('tbody tr')].map((tr) => tr.cells[0]?.textContent);
  const sorted = () =>
    [...document.querySelectorAll('th[aria-sort]')].map((th) => [
      th.textContent,
      th.getAttribute('aria-sort'),
    ]);
  const status = () => document.querySelector('ic-sortable-table [role="status"]')?.textContent;
  return { button, titles, sorted, status };
}

describe('ic-sortable-table', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('Ordenar una columna lo indica en su cabecera y lo anuncia', () => {
    const { button, titles, sorted, status } = setup();
    expect(status()).toBe('');

    button('Duración').click();
    expect(titles()).toEqual(['alfa', 'Charlie', 'Bravo']);
    expect(sorted()).toEqual([['Duración', 'ascending']]);
    expect(status()).toBe('Ordenado por Duración, ascendente, 3 filas');

    button('Duración').click();
    expect(titles()).toEqual(['Bravo', 'Charlie', 'alfa']);
    expect(sorted()).toEqual([['Duración', 'descending']]);
    expect(status()).toBe('Ordenado por Duración, descendente, 3 filas');

    button('Fecha').click();
    expect(titles()).toEqual(['Charlie', 'Bravo', 'alfa']);
    expect(sorted()).toEqual([['Fecha', 'ascending']]);

    // Texto: sin distinguir mayúsculas, con el orden del español.
    button('Título').click();
    expect(titles()).toEqual(['alfa', 'Bravo', 'Charlie']);
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
  });

  it('Ordenar conserva las filas existentes', () => {
    const { button } = setup();
    const before = [...document.querySelectorAll('tbody tr')];
    const duration = button('Duración');
    duration.focus();

    duration.click();

    const after = [...document.querySelectorAll('tbody tr')];
    expect(after).not.toEqual(before);
    expect(new Set(after)).toEqual(new Set(before));
    expect(document.activeElement).toBe(duration);
  });

  it('un valor desconocido queda al final en los dos sentidos', () => {
    const { button, titles } = setup();
    const unknown = document.createElement('tr');
    unknown.innerHTML = '<td>Delta</td><td data-value="2026-12-05">5/12/2026</td><td>—</td>';
    document.querySelector('tbody')?.append(unknown);

    button('Duración').click();
    expect(titles()).toEqual(['alfa', 'Charlie', 'Bravo', 'Delta']);
    button('Duración').click();
    expect(titles()).toEqual(['Bravo', 'Charlie', 'alfa', 'Delta']);
  });

  it('marca los botones como ordenables sin pisar una descripción propia', () => {
    document.body.innerHTML = `<ic-sortable-table><table><thead><tr>
      <th><button type="button" aria-description="Ordena por nombre">Nombre</button></th>
      <th><button type="button">Fecha</button></th></tr></thead><tbody></tbody></table></ic-sortable-table>`;
    defineElements();
    const [first, second] = document.querySelectorAll('th button');
    expect(first?.getAttribute('aria-description')).toBe('Ordena por nombre');
    expect(second?.getAttribute('aria-description')).toBe('Ordenable');
  });
});
