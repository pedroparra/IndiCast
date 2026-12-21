import { BRAND } from '../brand';
/**
 * `<ic-sortable-table>`: ordena una `<table>` nativa desde botones en sus cabeceras
 * (design.md, D6; guías `sortable-table` y `dynamic-sort`).
 *
 * - `aria-sort` solo en la columna ordenada; un único mensaje `role="status"` por orden.
 * - Tipo por columna con `data-type` en el `<th>`: `number`, `date` o texto (por defecto).
 *   El valor sale de `data-value` en la celda o, si no hay, de su texto.
 * - Mueve los `<tr>` existentes: nunca los recrea. Si el framework que los pinta cambia
 *   los datos, debe volver a montar la tabla.
 */
export type SortDirection = 'ascending' | 'descending';

export interface SortDetail {
  readonly column: string;
  readonly index: number;
  readonly direction: SortDirection;
}

const DIRECTION_LABEL: Record<SortDirection, string> = { ascending: 'ascendente', descending: 'descendente' };
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

type Value = number | string;

function readValue(cell: HTMLTableCellElement | undefined, type: string | undefined): Value {
  const raw = cell?.dataset.value ?? cell?.textContent.trim() ?? '';
  if (type === 'number') return Number(raw);
  if (type === 'date') return Date.parse(raw);
  return raw;
}

/** Los valores desconocidos (no numéricos) van al final, se ordene en el sentido que se ordene. */
function compare(a: Value, b: Value, factor: number): number {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1;
    if (Number.isNaN(b)) return -1;
    return factor * (a - b);
  }
  return factor * collator.compare(String(a), String(b));
}

const canMoveBefore = 'moveBefore' in Element.prototype;

/** `moveBefore()` conserva el estado de lo que se mueve; si no existe, `append()`. */
function reorder(parent: HTMLTableSectionElement, rows: HTMLTableRowElement[]): void {
  for (const row of rows) {
    if (canMoveBefore) parent.moveBefore(row, null);
    else parent.append(row);
  }
}

export class IcSortableTable extends HTMLElement {
  static readonly brand = BRAND;
  connectedCallback(): void {
    this.addEventListener('click', this.#onClick);
    for (const button of this.querySelectorAll('th > button')) {
      if (!button.hasAttribute('aria-description')) button.setAttribute('aria-description', 'Ordenable');
    }
    this.#status();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.#onClick);
  }

  /** Ordena por la columna de `header`. Sin `direction`, alterna empezando por ascendente. */
  sortBy(header: HTMLTableCellElement, direction?: SortDirection): void {
    const table = header.closest('table');
    const body = table?.tBodies[0];
    if (!table || !body || !this.contains(table)) return;

    const next = direction ?? (header.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending');
    for (const cell of header.parentElement?.children ?? []) cell.removeAttribute('aria-sort');
    header.setAttribute('aria-sort', next);

    const index = header.cellIndex;
    const type = header.dataset.type;
    const factor = next === 'ascending' ? 1 : -1;
    const rows = [...body.rows]
      .map((row) => ({ row, value: readValue(row.cells[index], type) }))
      .sort((a, b) => compare(a.value, b.value, factor))
      .map(({ row }) => row);
    reorder(body, rows);

    const column = header.textContent.trim();
    const count = `${String(rows.length)} ${rows.length === 1 ? 'fila' : 'filas'}`;
    this.#status().textContent = `Ordenado por ${column}, ${DIRECTION_LABEL[next]}, ${count}`;
    this.dispatchEvent(
      new CustomEvent<SortDetail>('ic-sort', { bubbles: true, detail: { column, index, direction: next } }),
    );
  }

  #status(): HTMLElement {
    let status = this.querySelector<HTMLElement>(':scope > [role="status"]');
    if (!status) {
      status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.className = 'ic-visually-hidden';
      this.append(status);
    }
    return status;
  }

  #onClick = (event: MouseEvent): void => {
    const button = event.target instanceof Element ? event.target.closest('th > button') : null;
    const header = button?.parentElement;
    if (header instanceof HTMLTableCellElement && this.contains(header)) this.sortBy(header);
  };
}
