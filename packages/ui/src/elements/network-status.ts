import { BRAND } from '../brand';
/**
 * `<ic-network-status>`: estado de la conexión como mensaje de estado (design.md, D7).
 * Rótulos configurables con `online-label` y `offline-label`; refleja el atributo
 * `offline` para los estilos. Con `simulated="slow"` o `simulated="offline"` dice que la red
 * es simulada (`slow-label`, `simulated-offline-label`); si la red de verdad se cae, gana
 * «Sin conexión» (add-network-simulation, D5).
 */
export class IcNetworkStatus extends HTMLElement {
  static readonly brand = BRAND;
  static observedAttributes = [
    'online-label',
    'offline-label',
    'simulated',
    'slow-label',
    'simulated-offline-label',
  ];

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
    const real = !navigator.onLine;
    const simulated = this.getAttribute('simulated');
    this.toggleAttribute('offline', real || simulated === 'offline');
    const text = real
      ? (this.getAttribute('offline-label') ?? 'Sin conexión')
      : simulated === 'offline'
        ? (this.getAttribute('simulated-offline-label') ?? 'Sin conexión (simulada)')
        : simulated === 'slow'
          ? (this.getAttribute('slow-label') ?? 'Red lenta (simulada)')
          : (this.getAttribute('online-label') ?? 'En línea');
    // Reescribir el mismo texto podría volver a anunciarse.
    if (this.textContent !== text) this.textContent = text;
  };
}
