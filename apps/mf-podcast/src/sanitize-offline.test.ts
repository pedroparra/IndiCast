import { describe, expect, it, vi } from 'vitest';
import { sanitizeInto } from './sanitize';

// Sin conexión y sin el chunk en caché, el import de DOMPurify falla.
vi.mock('dompurify', () => {
  throw new Error('Sin conexión');
});

describe('descripción saneada sin conexión', () => {
  it('si el saneador no se puede descargar, se muestra el texto sin formato', async () => {
    const target = document.createElement('div');
    await sanitizeInto(target, '<p>Hola <img src=x onerror="window.__xss=1"><b>mundo</b></p>', () => false);
    expect(target.innerHTML).toBe('Hola mundo');
  });
});
