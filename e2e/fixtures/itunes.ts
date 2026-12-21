import {
  feedResponse,
  lookupResponse,
  manyEpisodes,
  manyPodcasts,
  type FakeEpisode,
  type FakePodcast,
} from '@indicast/podcasts/testing';
import type { Page } from '@playwright/test';

/**
 * iTunes simulado para los E2E (add-podcast-views, D9): las mismas formas que la API real,
 * generadas, y un registro de lo que la página pide a cada dominio externo.
 */
export const top = manyPodcasts(100);
export const outsider: FakePodcast = { id: '2000000', name: 'Fuera del top', author: 'Alguien' };
export const episodes: FakeEpisode[] = [
  {
    id: '9100000',
    title: 'Con formato',
    date: '2026-12-20T10:00:00Z',
    durationMs: 1_764_000,
    description:
      '<p>Primer <strong>párrafo</strong>.</p><ul><li>uno</li><li>dos</li></ul><p><a href="https://ejemplo.example/">Web</a> <a href="javascript:window.__xss=1">trampa</a></p><img src="x" onerror="window.__xss=2"><script>window.__xss=3</script><p style="color:red">fin</p>',
  },
  {
    id: '9100001',
    title: 'Texto plano',
    date: '2026-12-13T10:00:00Z',
    durationMs: 3_720_000,
    description: 'Línea uno\nLínea dos',
  },
  {
    // Títulos así de largos son normales en iTunes: en 360 px ocupan varias líneas.
    id: '9100002',
    title:
      'Cómo se grabó el disco más vendido de la década, contado por sus productores y los músicos de sesión',
    date: '2026-12-06T10:00:00Z',
    durationMs: null,
    description: 'Sin duración conocida.',
  },
  ...manyEpisodes(17),
];

/** Un PNG de 1×1: las portadas pesan lo mínimo y la prueba no depende del CDN real. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

export interface ItunesLog {
  /** URLs de datos pedidas a iTunes, en orden. */
  readonly data: string[];
  readonly covers: string[];
  readonly audio: string[];
}

export async function mockItunes(page: Page): Promise<ItunesLog> {
  const log: ItunesLog = { data: [], covers: [], audio: [] };
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('https://itunes.apple.com/**', (route) => {
    const url = new URL(route.request().url());
    log.data.push(url.href);
    if (url.pathname.includes('/rss/toppodcasts/'))
      return route.fulfill({ json: feedResponse(top), headers: cors });
    const id = url.searchParams.get('id');
    const podcast = [...top, outsider].find((p) => p.id === id) ?? null;
    return route.fulfill({ json: lookupResponse(podcast, episodes), headers: cors });
  });
  await page.route('https://*.mzstatic.com/**', (route) => {
    log.covers.push(route.request().url());
    return route.fulfill({ body: PIXEL, contentType: 'image/png' });
  });
  await page.route('https://audio.example/**', (route) => {
    log.audio.push(route.request().url());
    return route.fulfill({ body: Buffer.alloc(0), contentType: 'audio/mpeg' });
  });
  return log;
}

export const isTop = (url: string) => url.includes('/rss/toppodcasts/');
