/**
 * Consultas de iTunes compartidas por los remotes (add-podcast-views, D4). Cada remote que
 * las usa empaqueta su copia: la deduplicación depende de la clave, no del código. La clave
 * lleva la versión de la forma normalizada, para que dos remotes desplegados por separado
 * nunca lean datos con la forma del otro.
 */
import type { Query } from '@indicast/data';

const DAY = 24 * 60 * 60 * 1000;

export interface PodcastSummary {
  readonly id: string;
  readonly rank: number;
  readonly name: string;
  readonly author: string;
  readonly summary: string;
  /** URL original; se pide a su tamaño con `coverUrl`. */
  readonly cover: string;
}

export interface Podcast {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly cover: string;
}

export interface Episode {
  readonly id: string;
  readonly title: string;
  /** ISO 8601. */
  readonly date: string;
  readonly durationMs: number | null;
  readonly description: string;
  readonly audioUrl: string;
}

export interface PodcastDetail {
  readonly podcast: Podcast | null;
  readonly episodes: readonly Episode[];
}

// Lectura defensiva de JSON ajeno ----------------------------------------------------------

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

function at(value: unknown, ...path: string[]): unknown {
  let current = value;
  for (const key of path) current = isObject(current) ? current[key] : undefined;
  return current;
}

function text(value: unknown, ...path: string[]): string | undefined {
  const found = at(value, ...path);
  if (typeof found === 'string') return found;
  return typeof found === 'number' ? String(found) : undefined;
}

/** iTunes devuelve un objeto en vez de una lista cuando solo hay un elemento. */
function list(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value as unknown[];
  return isObject(value) ? [value] : undefined;
}

class FormatError extends Error {
  constructor(what: string) {
    super(`La respuesta de iTunes no tiene ${what}.`);
  }
}

// Consultas --------------------------------------------------------------------------------

export const topPodcasts: Query<PodcastSummary[]> = {
  key: 'itunes:top:v1',
  url: 'https://itunes.apple.com/us/rss/toppodcasts/limit=100/genre=1310/json',
  maxAge: DAY,
  select(raw) {
    const entries = list(at(raw, 'feed', 'entry'));
    if (!entries) throw new FormatError('la lista de podcasts');
    return entries.flatMap((entry, i) => {
      const id = text(entry, 'id', 'attributes', 'im:id');
      const name = text(entry, 'im:name', 'label');
      // Una entrada incompleta se descarta: no tira la lista entera.
      if (!id || !name) return [];
      const images = list(at(entry, 'im:image')) ?? [];
      return [
        {
          id,
          rank: i + 1,
          name,
          author: text(entry, 'im:artist', 'label') ?? '',
          summary: text(entry, 'summary', 'label') ?? '',
          cover: text(images.at(-1), 'label') ?? '',
        },
      ];
    });
  },
};

export function podcastDetail(id: string): Query<PodcastDetail> {
  return {
    key: `itunes:podcast:v1:${id}`,
    url: `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&media=podcast&entity=podcastEpisode&limit=20`,
    maxAge: DAY,
    select(raw) {
      const results = list(at(raw, 'results'));
      if (!results) throw new FormatError('resultados');
      const track = results.find((r) => text(r, 'wrapperType') === 'track');
      const podcast: Podcast | null = track
        ? {
            id: text(track, 'collectionId') ?? id,
            name: text(track, 'collectionName') ?? text(track, 'trackName') ?? '',
            author: text(track, 'artistName') ?? '',
            cover: text(track, 'artworkUrl600') ?? text(track, 'artworkUrl100') ?? '',
          }
        : null;
      const episodes = results.flatMap((r): Episode[] => {
        const episodeId = text(r, 'trackId');
        if (text(r, 'wrapperType') !== 'podcastEpisode' || !episodeId) return [];
        const duration = at(r, 'trackTimeMillis');
        return [
          {
            id: episodeId,
            title: text(r, 'trackName') ?? '',
            date: text(r, 'releaseDate') ?? '',
            durationMs: typeof duration === 'number' ? duration : null,
            description: text(r, 'description') ?? text(r, 'shortDescription') ?? '',
            audioUrl: text(r, 'episodeUrl') ?? text(r, 'previewUrl') ?? '',
          },
        ];
      });
      return { podcast, episodes };
    },
  };
}
