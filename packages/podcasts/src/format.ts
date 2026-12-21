/** Formatos y utilidades de las vistas (add-podcast-views, D4, D5 y D6). */

// Puro: un remote que no formatea fechas (el catálogo) no lo crea al arrancar.
const dateFormat = /* @__PURE__ */ new Intl.DateTimeFormat('es-ES', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

/** `h:mm:ss` o `m:ss`. `Intl.DurationFormat` solo es Baseline desde 2025. */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${String(minutes)}:${seconds}`;
}

/** Minúsculas y sin marcas diacríticas: «Música» y «musica» son lo mismo para buscar. */
export function normalize(value: string): string {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').trim();
}

export interface Searchable {
  readonly search: string;
}

/** Precalcula el texto de búsqueda de un podcast (título y autor) una sola vez. */
export function searchable<T extends { name: string; author: string }>(podcast: T): T & Searchable {
  return { ...podcast, search: normalize(`${podcast.name} ${podcast.author}`) };
}

export function matchesSearch(podcast: Searchable, query: string): boolean {
  const wanted = normalize(query);
  return wanted === '' || podcast.search.includes(wanted);
}

const CDN_SIZE = /^(https:\/\/[^/]+\.mzstatic\.com\/image\/thumb\/.+)\/\d+x\d+bb\.(?:png|jpe?g|webp)$/;

/**
 * La portada al tamaño en que se pide (el doble del que se muestra) y en WebP: en una
 * muestra, 4,7 KB a 88 px frente a 32,6 KB del PNG de 170 px que da el feed. Si la URL no
 * sigue el patrón del CDN de iTunes, se usa tal cual.
 */
export function coverUrl(url: string, px: number): string {
  const match = CDN_SIZE.exec(url);
  return match ? `${match[1] ?? ''}/${String(px)}x${String(px)}bb.webp` : url;
}

export const podcastPath = (id: string) => `/podcast/${encodeURIComponent(id)}`;

export const episodePath = (id: string, episodeId: string) =>
  `${podcastPath(id)}/episode/${encodeURIComponent(episodeId)}`;
