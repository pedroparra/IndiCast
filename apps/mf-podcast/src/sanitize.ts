/**
 * Descripción del episodio en HTML saneado (add-podcast-views, D7; guía
 * `sanitize-untrusted-html`). Con Sanitizer API nativa, `setHTML`. Sin ella, DOMPurify en un
 * chunk diferido que solo descargan esos navegadores. La misma lista blanca en los dos
 * caminos y el mismo repaso de enlaces después.
 */
const ELEMENTS = [
  'p',
  'br',
  'div',
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'a',
  'blockquote',
];
const ATTRIBUTES = ['href'];
const SAFE_LINK = /^(?:https?|mailto):/i;

interface NativeSanitizer {
  setHTML(html: string, options: { sanitizer: { elements: string[]; attributes: string[] } }): void;
}

const hasNativeSanitizer = (element: Element): element is Element & NativeSanitizer => 'setHTML' in element;

/** Si no hay etiquetas, la descripción se pinta como texto y no hace falta sanear nada. */
export const hasMarkup = (text: string) => /<[a-z][\s\S]*>/i.test(text);

/**
 * Sanea `html` y lo pone en `target`. `stale()` dice si la descripción ha cambiado mientras
 * se cargaba DOMPurify: entonces no se pinta. Si DOMPurify no se puede descargar (sin conexión
 * y sin caché), se pinta el texto sin formato.
 */
export async function sanitizeInto(target: HTMLElement, html: string, stale: () => boolean): Promise<void> {
  if (hasNativeSanitizer(target)) {
    target.setHTML(html, { sanitizer: { elements: ELEMENTS, attributes: ATTRIBUTES } });
  } else {
    let fragment: Node;
    try {
      const { default: purify } = await import(/* webpackChunkName: "lazy-purify" */ 'dompurify');
      fragment =
        purify.sanitize(html, {
          ALLOWED_TAGS: [...ELEMENTS, '#text'],
          ALLOWED_ATTR: ATTRIBUTES,
          // Igual que el saneado nativo: fuera aria-* y data-*, y lo no permitido con su contenido.
          ALLOW_ARIA_ATTR: false,
          ALLOW_DATA_ATTR: false,
          KEEP_CONTENT: false,
          // Nodos, no una cadena que volver a parsear (evita mXSS).
          RETURN_DOM_FRAGMENT: true,
        }) ?? document.createDocumentFragment();
    } catch {
      // DOMParser no ejecuta nada: solo se usa para quedarse con el texto.
      fragment = document.createTextNode(new DOMParser().parseFromString(html, 'text/html').body.textContent);
    }
    if (stale()) return;
    target.replaceChildren(fragment);
  }
  for (const link of target.querySelectorAll('a')) {
    if (!SAFE_LINK.test(link.getAttribute('href')?.trim() ?? '')) {
      // Sin destino ya no es un enlace: nada que abrir fuera.
      link.removeAttribute('href');
      continue;
    }
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    // Se avisa también al lector de pantalla: la pestaña nueva empieza sin historial al que volver.
    const note = document.createElement('span');
    note.className = 'ic-visually-hidden';
    note.textContent = ' (se abre en otra pestaña)';
    link.append(note);
  }
}
