import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import pairs from './contrast-pairs.json' with { type: 'json' };

/** Lee los tokens de color reales de la hoja de estilos: `--ic-<nombre>: #rrggbb;`. */
function tokens(): Map<string, string> {
  const css = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8');
  return new Map(
    [...css.matchAll(/--ic-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [
      m[1] ?? '',
      (m[2] ?? '').toLowerCase(),
    ]),
  );
}

describe('contraste de los tokens', () => {
  it('Los colores del design system cumplen el contraste AA', () => {
    const colors = tokens();
    expect(pairs.length).toBeGreaterThan(5);

    for (const pair of pairs) {
      const fg = colors.get(pair.fg);
      const bg = colors.get(pair.bg);
      expect(fg, `falta el token --ic-${pair.fg}`).toBeDefined();
      expect(bg, `falta el token --ic-${pair.bg}`).toBeDefined();
      const ratio = contrast(fg ?? '', bg ?? '');
      expect(
        ratio,
        `${pair.fg} sobre ${pair.bg} (${pair.use}): ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(pair.min);
    }
  });
});
