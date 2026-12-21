import { describe, expect, it } from 'vitest';
import { productionUrl, remotesConfig, vercelConfig } from './deploy-vercel.ts';

describe('publicar en Vercel', () => {
  it('un remote no cachea su remoteEntry.js y deja medir sus scripts desde el shell', () => {
    const { headers } = vercelConfig('remote');
    expect(headers).toContainEqual({
      source: '/remoteEntry.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    });
    expect(headers).toContainEqual({
      source: '/(.*)',
      headers: [{ key: 'Timing-Allow-Origin', value: '*' }],
    });
  });

  it('lo que lleva hash se cachea para siempre, en el shell y en los remotes', () => {
    for (const kind of ['shell', 'remote'] as const) {
      expect(vercelConfig(kind).headers).toContainEqual({
        source: '/static/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      });
    }
  });

  it('el shell sirve su página en cada ruta de la app y no cachea su configuración', () => {
    const config = vercelConfig('shell');
    expect(config.rewrites).toEqual([{ source: '/((?!.*\\.).*)', destination: '/index.html' }]);
    expect(config.headers).toContainEqual({
      source: '/(remotes|monitoring).config.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    });
    expect(vercelConfig('remote').rewrites).toBeUndefined();
  });

  it('el remotes.config.js de producción apunta a la URL de cada remote', () => {
    const script = remotesConfig({ mf_catalog: 'https://catalogo.example' });
    expect(script).toContain('window.__INDICAST_REMOTES__ = {');
    expect(script).toContain('"mf_catalog": "https://catalogo.example/remoteEntry.js"');
  });

  it('lee la URL estable del proyecto, no la de esa publicación', () => {
    const output = [
      'Production: https://indicast-catalog-abc123-equipo.vercel.app [6s]',
      'Completing...',
      'Aliased: https://indicast-catalog.vercel.app [6s]',
    ].join('\n');
    expect(productionUrl(output)).toBe('https://indicast-catalog.vercel.app');
    expect(() => productionUrl('Production: https://x.vercel.app')).toThrow(/URL de producción/);
  });
});
