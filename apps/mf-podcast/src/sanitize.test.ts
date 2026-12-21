import { afterEach, describe, expect, it } from 'vitest';
import { hasMarkup, sanitizeInto } from './sanitize';

// jsdom no tiene Sanitizer API: estos tests recorren el camino de DOMPurify, el de los
// navegadores sin `setHTML`. El nativo lo cubre el E2E en Chromium.
afterEach(() => {
  Reflect.deleteProperty(window, '__xss');
});

async function sanitized(html: string): Promise<HTMLElement> {
  const target = document.createElement('div');
  await sanitizeInto(target, html, () => false);
  return target;
}

describe('descripción saneada', () => {
  it('La descripción interpreta su HTML de formato', async () => {
    const target = await sanitized(
      '<p>Hola <strong>mundo</strong> y <em>más</em></p><ul><li>uno</li><li>dos</li></ul><a href="https://ejemplo.example/">Web</a>',
    );

    expect(target.querySelector('p strong')?.textContent).toBe('mundo');
    expect(target.querySelector('p em')?.textContent).toBe('más');
    expect(target.querySelectorAll('ul > li')).toHaveLength(2);
    const link = target.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://ejemplo.example/');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    // Avisa de que se abre fuera, también al lector de pantalla.
    expect(link?.querySelector('.ic-visually-hidden')?.textContent).toBe(' (se abre en otra pestaña)');
  });

  it('Un script o un manejador de eventos de la descripción no llega a la página', async () => {
    const target = await sanitized(
      '<p style="color:red" onclick="window.__xss=1">texto</p><img src="x" onerror="window.__xss=2"><script>window.__xss=3</script><svg onload="window.__xss=4"></svg><iframe src="https://mal.example"></iframe>',
    );
    document.body.append(target);

    expect(target.innerHTML).toBe('<p>texto</p>');
    expect(Reflect.get(window, '__xss')).toBeUndefined();
    target.remove();
  });

  it('Un enlace javascript: de la descripción no llega a la página', async () => {
    const target = await sanitized(
      '<a href="javascript:window.__xss=1">uno</a><a href=" JaVaScRiPt:alert(1)">dos</a><a href="data:text/html,<b>x</b>">tres</a>',
    );
    expect(target.innerHTML).not.toMatch(/javascript:|data:/i);
    expect(target.textContent).toBe('unodostres');
    // Sin destino ya no son enlaces: nada que abrir fuera.
    expect(target.querySelectorAll('[target]')).toHaveLength(0);
  });

  it('conserva el texto de los envoltorios sin atributos', async () => {
    const target = await sanitized('<div class="x" data-id="1"><span aria-hidden="true">Texto</span></div>');
    expect(target.innerHTML).toBe('<div><span>Texto</span></div>');
  });

  it('distingue texto plano de HTML', () => {
    expect(hasMarkup('Línea 1\nLínea 2 con 3 < 5')).toBe(false);
    expect(hasMarkup('Con <b>negrita</b>')).toBe(true);
    expect(hasMarkup('<p>párrafo</p>')).toBe(true);
  });

  it('si la descripción cambia antes de terminar, no pinta la antigua', async () => {
    const target = document.createElement('div');
    await sanitizeInto(target, '<p>vieja</p>', () => true);
    expect(target.innerHTML).toBe('');
  });
});
