import { describe, expect, it } from 'vitest';
import {
  coverUrl,
  episodePath,
  formatDate,
  formatDuration,
  matchesSearch,
  podcastDetail,
  podcastPath,
  searchable,
  topPodcasts,
} from './index';
import { lookupSample, topSample } from './samples';

describe('consultas de iTunes', () => {
  it('el top 100 se normaliza a lo que pintan las vistas, con clave versionada y 24 h', () => {
    expect(topPodcasts.key).toBe('itunes:top:v1');
    expect(topPodcasts.url).toBe('https://itunes.apple.com/us/rss/toppodcasts/limit=100/genre=1310/json');
    expect(topPodcasts.maxAge).toBe(24 * 60 * 60 * 1000);

    const [first, second] = topPodcasts.select(topSample);
    expect(first).toEqual({
      id: '1535809341',
      rank: 1,
      name: 'The Joe Budden Podcast',
      author: 'The Joe Budden Network',
      summary: expect.stringContaining('Joe Budden') as unknown,
      cover: expect.stringMatching(/170x170bb\.png$/) as unknown,
    });
    expect(second?.rank).toBe(2);
  });

  it('una entrada mal formada se descarta sin tirar la lista', () => {
    const broken = { feed: { entry: [{ 'im:name': { label: 'Sin id' } }, ...readEntries(topSample)] } };
    expect(topPodcasts.select(broken).map((p) => p.rank)).toEqual([2, 3]);
  });

  it('una respuesta sin la estructura esperada es un error de formato', () => {
    expect(() => topPodcasts.select({ feed: {} })).toThrow();
    expect(() => topPodcasts.select('<html>')).toThrow();
  });

  it('el detalle separa el podcast de sus episodios', () => {
    const query = podcastDetail('1535809341');
    expect(query.key).toBe('itunes:podcast:v1:1535809341');
    expect(query.url).toBe(
      'https://itunes.apple.com/lookup?id=1535809341&media=podcast&entity=podcastEpisode&limit=20',
    );

    const { podcast, episodes } = query.select(lookupSample);
    expect(podcast).toEqual({
      id: '1535809341',
      name: 'The Joe Budden Podcast',
      author: 'The Joe Budden Network',
      cover: expect.stringMatching(/600x600bb\.jpg$/) as unknown,
    });
    expect(episodes).toHaveLength(2);
    expect(episodes[0]).toEqual({
      id: '1000808380829',
      title: 'Episode 991 | "The No Matter What Club"',
      date: '2026-12-19T10:00:00Z',
      durationMs: 13_042_000,
      description: expect.stringContaining('Christmas bonuses') as unknown,
      audioUrl: expect.stringContaining('.mp3') as unknown,
    });
  });

  it('un identificador que no existe da un podcast vacío, no un error', () => {
    expect(podcastDetail('0').select({ resultCount: 0, results: [] })).toEqual({
      podcast: null,
      episodes: [],
    });
  });
});

describe('formatos', () => {
  it('fecha corta en español y duración h:mm:ss', () => {
    expect(formatDate('2026-12-19T10:00:00Z')).toBe('19/12/2026');
    expect(formatDate('no es una fecha')).toBe('');
    expect(formatDuration(1_764_000)).toBe('29:24');
    expect(formatDuration(3_720_000)).toBe('1:02:00');
    expect(formatDuration(5_000)).toBe('0:05');
    expect(formatDuration(null)).toBe('—');
  });

  it('la búsqueda no distingue mayúsculas ni tildes y mira título y autor', () => {
    const podcast = searchable({ name: 'Música Moderna', author: 'Radio Nacional de España' });
    expect(matchesSearch(podcast, 'musica')).toBe(true);
    expect(matchesSearch(podcast, 'ESPAÑA')).toBe(true);
    expect(matchesSearch(podcast, 'espana')).toBe(true);
    expect(matchesSearch(podcast, '  radio  ')).toBe(true);
    expect(matchesSearch(podcast, 'jazz')).toBe(false);
    expect(matchesSearch(podcast, '')).toBe(true);
  });

  it('las portadas del CDN de iTunes se piden en WebP al tamaño indicado', () => {
    const base = 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts113/v4/f2/x.jpg';
    expect(coverUrl(`${base}/170x170bb.png`, 88)).toBe(`${base}/88x88bb.webp`);
    expect(coverUrl(`${base}/600x600bb.jpg`, 144)).toBe(`${base}/144x144bb.webp`);
  });

  it('una portada que no sigue el patrón del CDN se usa tal cual', () => {
    for (const url of [
      'https://otra.example/portada.png',
      'https://is1-ssl.mzstatic.com/image/raro.png',
      '',
    ]) {
      expect(coverUrl(url, 88)).toBe(url);
    }
  });

  it('las rutas de las vistas se construyen en un solo sitio', () => {
    expect(podcastPath('42')).toBe('/podcast/42');
    expect(episodePath('42', '7')).toBe('/podcast/42/episode/7');
    expect(podcastPath('a/b')).toBe('/podcast/a%2Fb');
  });
});

function readEntries(sample: unknown): unknown[] {
  const feed = (sample as { feed: { entry: unknown[] } }).feed;
  return feed.entry;
}
