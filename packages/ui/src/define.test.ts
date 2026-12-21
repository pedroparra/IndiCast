import { describe, expect, it } from 'vitest';
import { defineElements, TAGS } from './index';

describe('registro de los componentes', () => {
  it('Registrar los componentes dos veces no falla', () => {
    expect(() => {
      defineElements();
      defineElements();
    }).not.toThrow();

    for (const tag of TAGS) expect(customElements.get(tag), tag).toBeDefined();
    expect(Reflect.get(globalThis, '__INDICAST_UI__')).toBeTruthy();
  });

  it('cada componente lleva la marca del design system, también importado por separado', () => {
    for (const tag of TAGS) {
      expect(Reflect.get(customElements.get(tag) ?? {}, 'brand'), tag).toBe('__INDICAST_UI__');
    }
  });
});
