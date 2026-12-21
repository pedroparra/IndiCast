import { BRAND } from '../brand';

/**
 * `<ic-search>`: mejora un `<input>` nativo (design.md, D5).
 *
 * - Un atajo de teclado lleva el foco al campo desde cualquier sitio que no sea un campo
 *   editable: «/» por defecto, otra tecla con `shortcut="F2"`, ninguna con `shortcut=""`
 *   (WCAG 2.1.4). El campo lo anuncia con `aria-keyshortcuts`.
 * - Distingue una ráfaga de teclas terminada en Enter (un dispositivo que teclea un código de
 *   golpe) de la escritura manual y emite `ic-scan` con `detail.code`; el campo queda con
 *   exactamente ese código.
 *   Umbrales: `scan-min-length` (4) y `scan-max-interval` en ms (35).
 * - Dentro de una ráfaga, el atajo es parte del código (`AB/2026/CD`), y una ráfaga que
 *   empezó fuera del campo no se emite: sería un código incompleto.
 * - Un toque en el recuadro del campo (`.ic-field`) fuera del `<input>`, como en la lupa o en la
 *   tecla del atajo, enfoca el campo: todo el recuadro parece el campo (add-loading-feedback).
 */
const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Cambia el valor con el setter nativo y avisa con `input`: así React, o cualquier
 * framework que controle el campo, se entera del cambio.
 */
function setValue(input: HTMLInputElement, value: string): void {
  Reflect.set(HTMLInputElement.prototype, 'value', value, input);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export interface ScanDetail {
  readonly code: string;
}

export class IcSearch extends HTMLElement {
  static readonly brand = BRAND;
  static observedAttributes = ['shortcut'];
  #keys: string[] = [];
  /** Última tecla dentro del buscador y última fuera de él (ms, `performance.now()`). */
  #last: number | undefined;
  #lastOutside: number | undefined;
  /** La ráfaga en curso empezó fuera del campo. */
  #fromOutside = false;

  get input(): HTMLInputElement | null {
    return this.querySelector('input');
  }

  /** Tecla del atajo; cadena vacía si está desactivado. */
  get shortcut(): string {
    return this.getAttribute('shortcut') ?? '/';
  }

  connectedCallback(): void {
    // Puede ejecutarse más de una vez: añadir el mismo listener dos veces no lo duplica.
    document.addEventListener('keydown', this.#onDocumentKeydown);
    this.addEventListener('keydown', this.#onKeydown);
    this.addEventListener('click', this.#onClick);
    this.#announceShortcut();
  }

  disconnectedCallback(): void {
    document.removeEventListener('keydown', this.#onDocumentKeydown);
    this.removeEventListener('keydown', this.#onKeydown);
    this.removeEventListener('click', this.#onClick);
  }

  attributeChangedCallback(): void {
    this.#announceShortcut();
  }

  #announceShortcut(): void {
    const input = this.input;
    if (!input) return;
    if (this.shortcut) input.setAttribute('aria-keyshortcuts', this.shortcut);
    else input.removeAttribute('aria-keyshortcuts');
  }

  #number(name: string, fallback: number): number {
    const value = Number(this.getAttribute(name));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  #onDocumentKeydown = (event: KeyboardEvent): void => {
    const now = performance.now();
    const origin = event.composedPath()[0];
    const inside = origin instanceof Node && this.contains(origin);
    const previousOutside = this.#lastOutside;
    if (!inside) this.#lastOutside = now;

    const shortcut = this.shortcut;
    if (!shortcut || event.key !== shortcut || inside || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (origin instanceof Element && origin.closest(EDITABLE)) return;
    // Pegado a la tecla anterior: es parte de una ráfaga, no el atajo.
    const maxGap = this.#number('scan-max-interval', 35);
    if (previousOutside !== undefined && now - previousOutside <= maxGap) return;
    const input = this.input;
    if (!input) return;
    event.preventDefault();
    input.focus();
  };

  #onClick = (event: MouseEvent): void => {
    const target = event.target;
    if (target instanceof Element && target !== this.input && target.closest('.ic-field'))
      this.input?.focus();
  };

  #onKeydown = (event: KeyboardEvent): void => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const now = performance.now();
    const maxGap = this.#number('scan-max-interval', 35);
    const inBurst = this.#last !== undefined && now - this.#last <= maxGap;
    if (!inBurst) {
      this.#keys = [];
      this.#fromOutside = this.#lastOutside !== undefined && now - this.#lastOutside <= maxGap;
    }

    if (event.key === 'Enter') {
      const code = this.#keys.join('');
      const isScan = inBurst && !this.#fromOutside && this.#keys.length >= this.#number('scan-min-length', 4);
      this.#keys = [];
      this.#last = undefined;
      if (!isScan) return;
      event.preventDefault();
      if (input.value !== code) setValue(input, code);
      this.dispatchEvent(
        new CustomEvent<ScanDetail>('ic-scan', { bubbles: true, composed: true, detail: { code } }),
      );
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.#keys.push(event.key);
      this.#last = now;
    }
  };
}
