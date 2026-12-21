import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contrast } from '../contrast';
import { defineElements } from '../index';

/** `hsl(h 45% 30%)` → `#rrggbb`, el fondo de las iniciales de `ic-cover`. */
function coverBackground(hue: number): string {
  const s = 0.45;
  const l = 0.3;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `#${[f(0), f(8), f(4)]
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

describe('ic-cover', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('Una portada que no carga muestra las iniciales', () => {
    document.body.innerHTML =
      '<ic-cover label="Song Exploder"><img src="https://example.invalid/a.jpg" alt=""></ic-cover>';
    defineElements();
    const cover = document.querySelector<HTMLElement>('ic-cover');
    expect(cover?.hasAttribute('data-state')).toBe(false);

    document.querySelector('img')?.dispatchEvent(new Event('error'));

    expect(cover?.getAttribute('data-state')).toBe('failed');
    expect(cover?.getAttribute('data-initials')).toBe('SE');
    const hue = Number(cover?.style.getPropertyValue('--ic-cover-hue'));
    expect(hue).toBeGreaterThanOrEqual(0);
    expect(hue).toBeLessThan(360);

    // El mismo título da siempre el mismo color.
    document.body.innerHTML +=
      '<ic-cover label="Song Exploder"><img src="https://example.invalid/b.jpg" alt=""></ic-cover>';
    const second = document.querySelectorAll<HTMLElement>('ic-cover')[1];
    second?.querySelector('img')?.dispatchEvent(new Event('error'));
    expect(second?.style.getPropertyValue('--ic-cover-hue')).toBe(String(hue));
  });

  it('las iniciales son legibles sobre cualquier tono', () => {
    for (let hue = 0; hue < 360; hue++) {
      expect(contrast('#ffffff', coverBackground(hue)), `tono ${hue}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('calcula iniciales cortas y en mayúsculas', () => {
    document.body.innerHTML = `
      <ic-cover label="93X Half-Assed Morning Show"><img alt=""></ic-cover>
      <ic-cover label="  npr music "><img alt=""></ic-cover>
      <ic-cover label="PRISMATIC"><img alt=""></ic-cover>`;
    defineElements();
    for (const img of document.querySelectorAll('img')) img.dispatchEvent(new Event('error'));
    expect([...document.querySelectorAll('ic-cover')].map((c) => c.getAttribute('data-initials'))).toEqual([
      '9H',
      'NM',
      'P',
    ]);
  });
});

describe('ic-relative-time', () => {
  const now = new Date('2026-12-21T10:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('La antigüedad se muestra en texto relativo y se actualiza sola', () => {
    const threeMinutesAgo = new Date(now.getTime() - 3 * 60_000).toISOString();
    document.body.innerHTML = `<ic-relative-time datetime="${threeMinutesAgo}"></ic-relative-time>`;
    defineElements();
    const time = document.querySelector('ic-relative-time time');

    expect(time?.textContent).toBe('hace 3 minutos');
    expect(time?.getAttribute('datetime')).toBe(threeMinutesAgo);
    expect(time?.getAttribute('title')).toMatch(/de diciembre de 2026/);

    vi.advanceTimersByTime(60_000);
    expect(document.querySelector('ic-relative-time time')?.textContent).toBe('hace 4 minutos');
  });

  it('usa la unidad adecuada y reacciona a un cambio de fecha', () => {
    document.body.innerHTML = '<ic-relative-time></ic-relative-time>';
    defineElements();
    const el = document.querySelector('ic-relative-time');
    const text = () => el?.querySelector('time')?.textContent;

    el?.setAttribute('datetime', now.toISOString());
    expect(text()).toBe('ahora');
    el?.setAttribute('datetime', new Date(now.getTime() - 2 * 3_600_000).toISOString());
    expect(text()).toBe('hace 2 horas');
    el?.setAttribute('datetime', new Date(now.getTime() - 26 * 3_600_000).toISOString());
    expect(text()).toBe('ayer');
  });

  it('Todas las antigüedades comparten un temporizador', () => {
    defineElements();
    const iso = now.toISOString();
    expect(vi.getTimerCount()).toBe(0);

    document.body.innerHTML = [1, 2, 3]
      .map(() => `<ic-relative-time datetime="${iso}"></ic-relative-time>`)
      .join('');
    expect(vi.getTimerCount()).toBe(1);

    document.body.innerHTML = '';
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('ic-network-status', () => {
  let online = true;

  beforeEach(() => {
    online = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('El indicador de conexión cambia al perder la red', () => {
    document.body.innerHTML = '<ic-network-status></ic-network-status>';
    defineElements();
    const status = document.querySelector('ic-network-status');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent).toBe('En línea');

    online = false;
    window.dispatchEvent(new Event('offline'));
    expect(status?.textContent).toBe('Sin conexión');
    expect(status?.hasAttribute('offline')).toBe(true);

    online = true;
    window.dispatchEvent(new Event('online'));
    expect(status?.textContent).toBe('En línea');
    expect(status?.hasAttribute('offline')).toBe(false);
  });

  it('El indicador de conexión dice cuándo la red es simulada', () => {
    document.body.innerHTML = '<ic-network-status></ic-network-status>';
    defineElements();
    const status = document.querySelector('ic-network-status');

    status?.setAttribute('simulated', 'slow');
    expect(status?.textContent).toBe('Red lenta (simulada)');
    // El icono de sin conexión no sale: la red funciona, solo tarda.
    expect(status?.hasAttribute('offline')).toBe(false);

    status?.setAttribute('simulated', 'offline');
    expect(status?.textContent).toBe('Sin conexión (simulada)');
    expect(status?.hasAttribute('offline')).toBe(true);
    expect(status?.getAttribute('role')).toBe('status');

    // Si la red de verdad se cae, gana: es lo más grave.
    online = false;
    window.dispatchEvent(new Event('offline'));
    expect(status?.textContent).toBe('Sin conexión');

    online = true;
    window.dispatchEvent(new Event('online'));
    status?.removeAttribute('simulated');
    expect(status?.textContent).toBe('En línea');
    expect(status?.hasAttribute('offline')).toBe(false);
  });

  it('los rótulos de la red simulada también se pueden cambiar', () => {
    document.body.innerHTML =
      '<ic-network-status simulated="slow" slow-label="Lenta" simulated-offline-label="Fuera"></ic-network-status>';
    defineElements();
    const status = document.querySelector('ic-network-status');
    expect(status?.textContent).toBe('Lenta');
    status?.setAttribute('simulated', 'offline');
    expect(status?.textContent).toBe('Fuera');
  });

  it('admite rótulos propios y respeta un rol puesto por quien lo usa', () => {
    online = false;
    document.body.innerHTML = '<ic-network-status role="note" offline-label="Offline"></ic-network-status>';
    defineElements();
    const status = document.querySelector('ic-network-status');
    expect(status?.textContent).toBe('Offline');
    expect(status?.getAttribute('role')).toBe('note');
  });
});
