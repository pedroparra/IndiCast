import { BRAND } from '../brand';
/**
 * `<ic-network-status>`: estado de la conexión como mensaje de estado (design.md, D7).
 * Rótulos configurables con `online-label` y `offline-label`; refleja el atributo
 * `offline` para los estilos.
 */
export class IcNetworkStatus extends HTMLElement {
  static readonly brand = BRAND;
  static observedAttributes = ['online-label', 'offline-label'];

  connectedCallback(): void {
    if (!this.hasAttribute('role')) this.setAttribute('role', 'status');
    window.addEventListener('online', this.#update);
    window.addEventListener('offline', this.#update);
    this.#update();
  }

  disconnectedCallback(): void {
    window.removeEventListener('online', this.#update);
    window.removeEventListener('offline', this.#update);
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.#update();
  }

  #update = (): void => {
    const offline = !navigator.onLine;
    this.toggleAttribute('offline', offline);
    const text = offline
      ? (this.getAttribute('offline-label') ?? 'Sin conexión')
      : (this.getAttribute('online-label') ?? 'En línea');
    // Reescribir el mismo texto podría volver a anunciarse.
    if (this.textContent !== text) this.textContent = text;
  };
}
