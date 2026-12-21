import { BRAND } from '../brand';
/**
 * `<ic-cover label="…">`: portada con alternativa (design.md, D7). Si su `<img>` no carga,
 * por ejemplo sin conexión, pone `data-state="failed"` y los estilos muestran las iniciales
 * de `label` sobre un tono derivado del propio título.
 */
const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });

/** Primer carácter visible de cada una de las dos primeras palabras, sin partir caracteres compuestos. */
function initials(label: string): string {
  return label
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? '')
    .join('')
    .toLocaleUpperCase('es');
}

/** Tono estable (0–359) a partir del texto: FNV-1a de 32 bits. */
function hue(label: string): number {
  let hash = 0x811c9dc5;
  for (const char of label) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % 360;
}

export class IcCover extends HTMLElement {
  static readonly brand = BRAND;
  static observedAttributes = ['label'];

  connectedCallback(): void {
    // `error` y `load` no burbujean, pero sí pasan por la fase de captura del contenedor.
    this.addEventListener('error', this.#onError, true);
    this.addEventListener('load', this.#onLoad, true);
    this.#sync();
    const img = this.querySelector('img');
    // Pudo fallar antes de registrarse el componente.
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) this.#onError();
  }

  disconnectedCallback(): void {
    this.removeEventListener('error', this.#onError, true);
    this.removeEventListener('load', this.#onLoad, true);
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.#sync();
  }

  #sync(): void {
    const label = this.getAttribute('label') ?? '';
    this.setAttribute('data-initials', initials(label));
    this.style.setProperty('--ic-cover-hue', String(hue(label)));
  }

  #onError = (): void => {
    this.setAttribute('data-state', 'failed');
  };

  #onLoad = (): void => {
    this.removeAttribute('data-state');
  };
}
