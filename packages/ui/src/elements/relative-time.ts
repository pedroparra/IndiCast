import { BRAND } from '../brand';
/**
 * `<ic-relative-time datetime="ISO">`: antigüedad de un dato en texto relativo
 * (design.md, D7). Todas las instancias comparten un único temporizador, que existe solo
 * mientras haya alguna en la página.
 */
const relative = new Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' });
const absolute = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

function formatRelative(date: Date, now = Date.now()): string {
  const seconds = (date.getTime() - now) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.trunc(seconds / size), unit);
  }
  return relative.format(0, 'second');
}

const TICK_MS = 30_000;
const live = new Set<IcRelativeTime>();
let timer: ReturnType<typeof setInterval> | undefined;

function refreshAll(): void {
  for (const element of live) element.render();
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') refreshAll();
}

export class IcRelativeTime extends HTMLElement {
  static readonly brand = BRAND;
  static observedAttributes = ['datetime'];

  connectedCallback(): void {
    live.add(this);
    if (timer === undefined) {
      timer = setInterval(refreshAll, TICK_MS);
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    this.render();
  }

  disconnectedCallback(): void {
    live.delete(this);
    if (live.size === 0 && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render();
  }

  render(): void {
    const value = this.getAttribute('datetime') ?? '';
    const date = new Date(value);
    let time = this.querySelector('time');
    if (!time) {
      time = document.createElement('time');
      this.append(time);
    }
    if (!value || Number.isNaN(date.getTime())) {
      time.removeAttribute('datetime');
      time.removeAttribute('title');
      time.textContent = '';
      return;
    }
    time.dateTime = value;
    time.title = absolute.format(date);
    time.textContent = formatRelative(date);
  }
}
