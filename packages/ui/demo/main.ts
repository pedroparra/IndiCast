// La demo solo usa APIs del navegador: ni React ni ningún otro framework.
import '../src/styles.css';
import { defineElements, type ScanDetail } from '../src/index';

defineElements();

// Fechas relativas al momento de abrir la demo.
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
for (const element of document.querySelectorAll<HTMLElement>('[data-minutes-ago]')) {
  element.setAttribute('datetime', minutesAgo(Number(element.dataset.minutesAgo)));
}

// Ráfagas de teclas (`ic-scan`): prueba a teclear muy rápido un código y pulsar Enter.
const log = document.querySelector('#rafagas');
document.querySelector('ic-search')?.addEventListener('ic-scan', (event) => {
  const { code } = (event as CustomEvent<ScanDetail>).detail;
  const item = document.createElement('li');
  item.textContent = code;
  log?.prepend(item);
});

const progress = document.querySelector<HTMLElement>('.ic-progress');
document.querySelector('#carga')?.addEventListener('click', (event) => {
  const active = progress?.toggleAttribute('data-active') ?? false;
  (event.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(active));
});
