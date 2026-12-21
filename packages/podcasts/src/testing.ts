/**
 * Respuestas de iTunes generadas para los tests y los E2E: la misma forma que las reales,
 * sin guardar JSON grandes en el repo.
 */
export interface FakePodcast {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly summary?: string;
}

export interface FakeEpisode {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  /** `null`: iTunes no da la duración. */
  readonly durationMs?: number | null;
  readonly description?: string;
}

export const fakeCover = (id: string) =>
  `https://is1-ssl.mzstatic.com/image/thumb/Podcasts/v4/${id}/portada.jpg/170x170bb.png`;

export const fakeAudio = (episodeId: string) => `https://audio.example/${episodeId}.mp3`;

export function feedResponse(podcasts: readonly FakePodcast[]) {
  return {
    feed: {
      entry: podcasts.map((p) => ({
        'im:name': { label: p.name },
        'im:artist': { label: p.author },
        summary: { label: p.summary ?? `Resumen de ${p.name}.` },
        'im:image': [{ label: fakeCover(p.id), attributes: { height: '170' } }],
        id: { label: `https://podcasts.apple.com/us/podcast/id${p.id}`, attributes: { 'im:id': p.id } },
      })),
    },
  };
}

export function lookupResponse(podcast: FakePodcast | null, episodes: readonly FakeEpisode[]) {
  if (!podcast) return { resultCount: 0, results: [] };
  return {
    resultCount: episodes.length + 1,
    results: [
      {
        wrapperType: 'track',
        kind: 'podcast',
        collectionId: Number(podcast.id),
        collectionName: podcast.name,
        artistName: podcast.author,
        artworkUrl600: fakeCover(podcast.id).replace('170x170bb.png', '600x600bb.jpg'),
      },
      ...episodes.map((e) => ({
        wrapperType: 'podcastEpisode',
        kind: 'podcast-episode',
        trackId: Number(e.id),
        trackName: e.title,
        releaseDate: e.date,
        ...(e.durationMs === null ? {} : { trackTimeMillis: e.durationMs ?? 1_800_000 }),
        description: e.description ?? `Descripción de ${e.title}.`,
        episodeUrl: fakeAudio(e.id),
        collectionId: Number(podcast.id),
      })),
    ],
  };
}

const NAMES = [
  ['Música Moderna', 'Radio Nacional de España'],
  ['Song Exploder', 'Hrishikesh Hirway'],
  ['Disgraceland', 'Double Elvis'],
  ['Switched on Pop', 'Vulture'],
  ['Broken Record', 'Pushkin Industries'],
] as const;

/** `count` podcasts deterministas; los cinco primeros con nombres reconocibles. */
export function manyPodcasts(count = 100): FakePodcast[] {
  return Array.from({ length: count }, (_, i) => {
    const [name, author] = NAMES[i] ?? [`Podcast ${String(i + 1)}`, `Autor ${String(i + 1)}`];
    return { id: String(1_000_000 + i), name, author };
  });
}

/** `count` episodios deterministas, del más reciente al más antiguo. */
export function manyEpisodes(count = 20): FakeEpisode[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(9_000_000 + i),
    title: `Episodio ${String(count - i)}`,
    date: new Date(Date.UTC(2026, 11, 20 - i, 10)).toISOString(),
    durationMs: 600_000 + i * 60_000,
  }));
}
