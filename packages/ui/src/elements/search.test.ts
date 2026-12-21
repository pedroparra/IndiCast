import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineElements } from '../index';

function setup(attributes = '') {
  document.body.innerHTML = `
    <button type="button">Fuera</button>
    <ic-search ${attributes}>
      <label for="q">Buscar podcast</label>
      <input id="q" type="search">
    </ic-search>
    <label for="otro">Nota</label>
    <input id="otro" type="text">`;
  defineElements();
  const input = document.querySelector<HTMLInputElement>('#q');
  const other = document.querySelector<HTMLInputElement>('#otro');
  const search = input?.closest<HTMLElement>('ic-search');
  const button = document.querySelector('button');
  if (!input || !other || !search || !button) throw new Error('faltan los campos');
  return { input, other, search, button };
}

function scansOf(search: HTMLElement): string[] {
  const scans: string[] = [];
  search.addEventListener('ic-scan', (event) => {
    scans.push((event as CustomEvent<{ code: string }>).detail.code);
  });
  return scans;
}

/** Teclea `text` sobre lo que tenga el foco en cada momento, con `gap` ms entre teclas. */
function typeOnFocus(text: string, gap: number): void {
  for (const key of text) {
    vi.advanceTimersByTime(gap);
    press(document.activeElement ?? document.body, key);
  }
}

function press(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('ic-search', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('Pulsar «/» lleva el foco al buscador', () => {
    const { input } = setup();
    expect(document.activeElement).toBe(document.body);

    const event = press(document.body, '/');

    expect(document.activeElement).toBe(input);
    expect(event.defaultPrevented).toBe(true);
  });

  it('«/» se escribe con normalidad dentro de un campo de texto', () => {
    const { other } = setup();
    other.focus();

    const event = press(other, '/');

    expect(document.activeElement).toBe(other);
    expect(event.defaultPrevented).toBe(false);
  });

  it('ignora «/» con modificadores, para no robar atajos del navegador', () => {
    const { input } = setup();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
    expect(document.activeElement).not.toBe(input);
  });

  it('Una ráfaga de teclas terminada en Intro se distingue de la escritura manual', () => {
    const { input, search } = setup();
    const scans = scansOf(search);
    const type = (text: string, gap: number) => {
      for (const key of text) {
        vi.advanceTimersByTime(gap);
        press(input, key);
      }
      vi.advanceTimersByTime(gap);
      return press(input, 'Enter');
    };

    // Ráfaga de teclas: 10 ms entre una y otra. Había texto escrito a mano antes: el campo
    // debe quedarse exactamente con el código de la ráfaga, avisando a quien lo controle.
    const inputs: string[] = [];
    input.addEventListener('input', () => inputs.push(input.value));
    input.value = 'abc1535809341';
    const enter = type('1535809341', 10);
    expect(scans).toEqual(['1535809341']);
    expect(enter.defaultPrevented).toBe(true);
    expect(input.value).toBe('1535809341');
    expect(inputs).toEqual(['1535809341']);

    // La misma secuencia a ritmo humano no es una ráfaga.
    vi.advanceTimersByTime(1000);
    const humanEnter = type('1535809341', 150);
    expect(scans).toHaveLength(1);
    expect(humanEnter.defaultPrevented).toBe(false);

    // Una ráfaga demasiado corta tampoco.
    vi.advanceTimersByTime(1000);
    type('123', 10);
    expect(scans).toHaveLength(1);
  });

  it('Una ráfaga que contiene «/» no activa el atajo', () => {
    const { input, search, button } = setup();
    const scans = scansOf(search);

    // El foco está en un botón y llega en una ráfaga «AB/2026/CD» + Enter.
    button.focus();
    typeOnFocus('AB/2026/CD', 10);
    vi.advanceTimersByTime(10);
    press(document.activeElement ?? document.body, 'Enter');

    expect(document.activeElement).toBe(button);
    expect(scans).toEqual([]);

    // Si la ráfaga empieza por «/», el atajo salta, pero lo que llega al campo es un código
    // incompleto, porque la ráfaga empezó fuera: no se emite.
    vi.advanceTimersByTime(1000);
    button.focus();
    typeOnFocus('/2026/CD', 10);
    vi.advanceTimersByTime(10);
    press(input, 'Enter');
    expect(scans).toEqual([]);
  });

  it('El atajo de teclado se puede desactivar', () => {
    const { input, search } = setup();
    expect(input.getAttribute('aria-keyshortcuts')).toBe('/');

    // Pulsaciones separadas por un segundo: más juntas serían una ráfaga.
    search.setAttribute('shortcut', '');
    vi.advanceTimersByTime(1000);
    press(document.body, '/');
    expect(document.activeElement).not.toBe(input);
    expect(input.hasAttribute('aria-keyshortcuts')).toBe(false);

    search.setAttribute('shortcut', 'F2');
    vi.advanceTimersByTime(1000);
    press(document.body, '/');
    expect(document.activeElement).not.toBe(input);
    vi.advanceTimersByTime(1000);
    press(document.body, 'F2');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-keyshortcuts')).toBe('F2');
  });

  it('un toque en la lupa o en el borde del campo enfoca el buscador', () => {
    document.body.innerHTML = `
      <ic-search>
        <label for="q">Buscar podcast</label>
        <div class="ic-field"><input id="q" type="search"><kbd>/</kbd></div>
      </ic-search>`;
    defineElements();
    const field = document.querySelector<HTMLElement>('.ic-field');
    const input = document.querySelector('input');
    // La lupa es un ::before del campo: el toque le llega al propio campo.
    field?.click();
    expect(document.activeElement).toBe(input);

    input?.blur();
    document.querySelector('kbd')?.click();
    expect(document.activeElement).toBe(input);
  });

  it('deja de escuchar «/» cuando sale de la página', () => {
    const { input, search } = setup();
    search.remove();
    press(document.body, '/');
    expect(document.activeElement).not.toBe(input);
  });
});
