import {
  coverUrl,
  episodePath,
  formatDate,
  formatDuration,
  podcastDetail,
  podcastPath,
  topPodcasts,
  type Episode,
  type Podcast,
} from '@indicast/podcasts';
import {
  focusViewTitle,
  Link,
  navigate,
  useEpisodePlayer,
  useQuery,
  useRoute,
  ViewTitle,
  type QueryResult,
  type Track,
} from '@indicast/shell-api';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hasMarkup, sanitizeInto } from './sanitize';

/**
 * Datos que pide cada ruta de este remote, para que el shell la prepare antes de abrirla
 * (add-search-prediction, D7). Los mismos que pide la vista: así la caché ya los tiene.
 */
export const queries = ({ podcastId = '' }: Readonly<Record<string, string>>) => [
  podcastDetail(podcastId),
  topPodcasts,
];

/**
 * Detalle de podcast y de episodio (add-podcast-views, D1, D7 y D8). Un solo módulo para las
 * dos rutas: al pasar del podcast al episodio sigue montado y la barra lateral no parpadea.
 */
export default function PodcastApp() {
  const { params } = useRoute();
  const podcastId = params.podcastId ?? '';
  const { episodeId } = params;

  const query = useMemo(() => podcastDetail(podcastId), [podcastId]);
  const detail = useQuery(query);
  // La descripción del podcast solo viene en el top 100: la misma petición que el catálogo.
  const top = useQuery(topPodcasts);
  const summary = top.data?.find((p) => p.id === podcastId)?.summary;

  // Antes de la vista, lo primero que se ve en móvil (add-back-links, D4). Sale de la ruta, no de los
  // datos: también está mientras cargan o si no llegan, y la vista no salta cuando llegan.
  const back =
    episodeId === undefined ? (
      <Link to="/" back className="ic-back">
        Volver al catálogo
      </Link>
    ) : (
      <Link to={podcastPath(podcastId)} back className="ic-back">
        Volver al podcast
      </Link>
    );

  const { data } = detail;
  if (data && !data.podcast) {
    // Sin el enlace de arriba: no hay podcast al que volver, y el del mensaje ya lleva al catálogo.
    return (
      <NotFound title="Podcast no encontrado" back={<BackLink to="/">Volver al catálogo</BackLink>}>
        No hay ningún podcast con el identificador {podcastId}.
      </NotFound>
    );
  }

  const podcast = data?.podcast;
  const episode = episodeId === undefined ? undefined : data?.episodes.find((e) => e.id === episodeId);

  return (
    <>
      {back}
      {/* El mismo contenedor mientras carga y con los datos: el fundido no se repite al llegar y lo que
          ya estaba en su sitio no parpadea (add-loading-feedback, D3). */}
      <div className="ic-podcast">
        {!data || !podcast ? (
          <Pending result={detail} episode={episodeId !== undefined} />
        ) : (
          <>
            <Sidebar podcast={podcast} summary={summary} linked={episodeId !== undefined} />
            {episodeId === undefined ? (
              <Episodes podcast={podcast} episodes={data.episodes} result={detail} />
            ) : episode ? (
              <EpisodeView podcast={podcast} episode={episode} result={detail} />
            ) : (
              <NotFound
                title="Episodio no encontrado"
                back={<BackLink to={podcastPath(podcast.id)}>Volver al podcast</BackLink>}
              >
                Este podcast no tiene ningún episodio reciente con el identificador {episodeId}.
              </NotFound>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Sidebar({
  podcast,
  summary,
  linked,
}: {
  podcast: Podcast;
  summary?: string | undefined;
  linked: boolean;
}) {
  const identity = (
    <>
      <ic-cover label={podcast.name} className="ic-cover--lg">
        <img src={coverUrl(podcast.cover, 144)} alt="" width={72} height={72} fetchPriority="high" />
      </ic-cover>
      <span className="ic-podcast__identity">
        {linked ? (
          // Sin «Volver a»: ya lo dice «Volver al podcast», justo antes (add-back-links, D4).
          <span className="ic-podcast__name">{podcast.name}</span>
        ) : (
          <ViewTitle>{podcast.name}</ViewTitle>
        )}
        <span className="ic-row__subtitle">{podcast.author}</span>
      </span>
    </>
  );
  return (
    <section className="ic-panel ic-podcast__sidebar" aria-label="Podcast">
      {/* En el episodio, portada, título y autor llevan al podcast en un solo enlace. */}
      {linked ? (
        // También vuelve por el historial: es el primero que encuentra el teclado desde el título.
        <Link className="ic-podcast__head" to={podcastPath(podcast.id)} back>
          {identity}
        </Link>
      ) : (
        <div className="ic-podcast__head">{identity}</div>
      )}
      {summary && <p className="ic-podcast__summary">{summary}</p>}
    </section>
  );
}

type Direction = 'ascending' | 'descending';
interface Sort {
  readonly column: 'date' | 'duration';
  readonly direction: Direction;
}
/** Columnas ordenables, por su posición en la tabla. */
const SORTABLE = [undefined, 'date', 'duration'] as const;

/** `?sort=duration-desc` → orden. Lo que no se entiende se ignora. */
function readSort(value: string | null): Sort | undefined {
  const match = /^(date|duration)-(asc|desc)$/.exec(value ?? '');
  if (!match) return undefined;
  return {
    column: match[1] === 'date' ? 'date' : 'duration',
    direction: match[2] === 'asc' ? 'ascending' : 'descending',
  };
}

/** El mismo orden que aplica `ic-sortable-table`: lo desconocido, al final en los dos sentidos. */
function sortEpisodes(episodes: readonly Episode[], sort: Sort | undefined): readonly Episode[] {
  if (!sort) return episodes;
  const factor = sort.direction === 'ascending' ? 1 : -1;
  const value = (e: Episode) => (sort.column === 'date' ? Date.parse(e.date) : (e.durationMs ?? Number.NaN));
  return [...episodes].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (Number.isNaN(x)) return Number.isNaN(y) ? 0 : 1;
    if (Number.isNaN(y)) return -1;
    return factor * (x - y);
  });
}

function Episodes({
  podcast,
  episodes,
  result,
}: {
  podcast: Podcast;
  episodes: readonly Episode[];
  result: QueryResult<unknown>;
}) {
  // La tabla ordena moviendo filas, así que con otros episodios se vuelve a montar. Con los
  // mismos (una revalidación o un 304) se conserva: no se pierden el orden ni el foco (D8).
  const content = episodes.map((e) => e.id).join();
  // El orden vive en la URL: al volver de un episodio, la tabla se pinta ya ordenada, antes de
  // que se restaure el foco, y no hace falta mover filas (D8).
  const { path, query } = useRoute();
  const sortParam = query.get('sort');
  const sort = useMemo(() => readSort(sortParam), [sortParam]);
  const rows = useMemo(() => sortEpisodes(episodes, sort), [episodes, sort]);
  const table = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = table.current;
    if (!element) return;
    const onSort = (event: Event) => {
      const { index, direction } = (event as CustomEvent<{ index: number; direction: Direction }>).detail;
      const column = SORTABLE[index];
      if (!column) return;
      const next = new URLSearchParams(location.search);
      next.set('sort', `${column}-${direction === 'ascending' ? 'asc' : 'desc'}`);
      navigate(`${path}?${next.toString()}`, { replace: true });
    };
    element.addEventListener('ic-sort', onSort);
    return () => {
      element.removeEventListener('ic-sort', onSort);
    };
  }, [path, content]);
  const ariaSort = (column: Sort['column']) => (sort?.column === column ? sort.direction : undefined);
  return (
    <section aria-labelledby="episodes-title" className="ic-podcast__main">
      <div className="ic-meta">
        <h2 id="episodes-title">Episodios ({episodes.length})</h2>
        <Freshness result={result} />
      </div>
      <Stale result={result} />
      <ic-sortable-table ref={table} key={`${podcast.id}:${content}`}>
        <table className="ic-table">
          <caption className="ic-visually-hidden">Episodios de {podcast.name}</caption>
          <colgroup>
            <col />
            <col className="ic-col-date" />
            <col className="ic-col-num" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col" data-type="date" aria-sort={ariaSort('date')}>
                <button type="button">Fecha</button>
              </th>
              <th scope="col" data-type="number" className="ic-num" aria-sort={ariaSort('duration')}>
                <button type="button">Duración</button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((episode) => (
              <tr key={episode.id}>
                <td>
                  <Link to={episodePath(podcast.id, episode.id)}>{episode.title}</Link>
                </td>
                <td className="ic-mono" data-value={episode.date}>
                  {formatDate(episode.date)}
                </td>
                {/* Sin duración, sin valor: la tabla lo lleva al final al ordenar. */}
                <td className="ic-num" data-value={episode.durationMs ?? undefined}>
                  <Duration ms={episode.durationMs} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ic-sortable-table>
    </section>
  );
}

function EpisodeView({
  podcast,
  episode,
  result,
}: {
  podcast: Podcast;
  episode: Episode;
  result: QueryResult<unknown>;
}) {
  return (
    <section className="ic-panel ic-podcast__main ic-episode">
      <ViewTitle>{episode.title}</ViewTitle>
      <Stale result={result} />
      <p className="ic-meta ic-episode__meta">
        <span>
          <span className="ic-visually-hidden">Publicado el </span>
          <time dateTime={episode.date}>{formatDate(episode.date)}</time>
        </span>
        <span>
          <span className="ic-visually-hidden">Duración: </span>
          <Duration ms={episode.durationMs} />
        </span>
        <Freshness result={result} />
      </p>
      <EpisodeAudio
        track={{
          src: episode.audioUrl,
          title: episode.title,
          podcast: podcast.name,
          cover: coverUrl(podcast.cover, 80),
          artwork: coverUrl(podcast.cover, 512),
          path: episodePath(podcast.id, episode.id),
        }}
      />
      <Description text={episode.description} />
    </section>
  );
}

/**
 * Arriba, a mano sin hacer scroll. Con el reproductor del shell, solo un botón: el reproductor es la
 * barra del shell, que sigue sonando al salir de la página (add-persistent-player, D2). Sin él (otro
 * host, o el remote suelto), un `<audio>` nativo. En los dos casos no se descarga audio hasta pulsar
 * reproducir (add-podcast-views, D8).
 *
 * Si no carga (un bloqueador, la red, un formato raro), lo dice y ofrece abrirlo como página, donde
 * las reglas de terceros no se aplican (add-audio-fallback). Guardar la URL que falló, y no un
 * booleano, borra el aviso al cambiar de episodio. El foco no se mueve y el fallo no va a Sentry: no
 * es un error de la app.
 */
function EpisodeAudio({ track }: { track: Track }) {
  const { src, title } = track;
  const shell = useEpisodePlayer(track);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // Mientras carga, ya «Pausar»: la barra dice que está cargando.
  const playing = shell?.state === 'playing' || shell?.state === 'loading';
  return (
    <>
      <div className="ic-audio">
        {shell ? (
          <button type="button" className="ic-button ic-button--primary" onClick={shell.toggle}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d={playing ? 'M6 5h4v14H6zm8 0h4v14h-4z' : 'M8 5v14l11-7z'} fill="currentColor" />
            </svg>
            {playing ? 'Pausar' : 'Reproducir'}
          </button>
        ) : (
          <audio
            controls
            preload="none"
            style={{ display: 'block', inlineSize: '100%' }}
            src={src}
            aria-label={`Audio de ${title}`}
            onError={() => {
              setFailedSrc(src);
            }}
          >
            <a href={src}>Descargar el audio</a>
          </audio>
        )}
      </div>
      {(shell ? shell.failed : failedSrc === src) && (
        <div className="ic-alert ic-alert--danger ic-audio__failure" role="alert">
          <p>No se ha podido cargar el audio. Puede que un bloqueador de anuncios o la red lo impidan.</p>
          <a className="ic-button" href={src} target="_blank" rel="noopener noreferrer">
            Abrir el audio en otra pestaña
          </a>
        </div>
      )}
    </>
  );
}

/** Una duración desconocida se ve como «—» y se lee «desconocida», no «raya». */
function Duration({ ms }: { ms: number | null }) {
  if (ms !== null) return formatDuration(ms);
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="ic-visually-hidden">desconocida</span>
    </>
  );
}

function Description({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const markup = hasMarkup(text);

  useEffect(() => {
    const target = ref.current;
    if (!markup || !target) return;
    let stale = false;
    void sanitizeInto(target, text, () => stale);
    return () => {
      stale = true;
    };
  }, [markup, text]);

  if (!markup) return <p className="ic-prose ic-prose--plain">{text}</p>;
  return <div ref={ref} className="ic-prose" />;
}

function Freshness({ result }: { result: QueryResult<unknown> }) {
  if (result.updatedAt === undefined) return null;
  return (
    <span>
      Actualizado <ic-relative-time datetime={new Date(result.updatedAt).toISOString()} />
    </span>
  );
}

/**
 * Un aviso que desaparece con el foco dentro (el reintento ha ido bien) lo pasa al título de
 * la vista, en vez de dejarlo caer en <body>.
 */
function useFocusHandoff() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.contains(document.activeElement)) focusViewTitle();
    };
  }, []);
  return ref;
}

/** Mientras reintenta, el botón sigue en su sitio, desactivado, y el foco no se mueve. */
function RetryButton({ result }: { result: QueryResult<unknown> }) {
  return (
    <button
      type="button"
      className="ic-button"
      data-icon="retry"
      aria-disabled={result.fetching || undefined}
      onClick={() => {
        if (!result.fetching) result.refresh();
      }}
    >
      Reintentar
    </button>
  );
}

/** La región existe antes de que llegue el aviso: así el lector de pantalla lo anuncia. */
function Stale({ result }: { result: QueryResult<unknown> }) {
  return <div aria-live="polite">{result.stale && result.error && <StaleNotice result={result} />}</div>;
}

function StaleNotice({ result }: { result: QueryResult<unknown> }) {
  const ref = useFocusHandoff();
  return (
    <div ref={ref} className="ic-alert">
      {/* Si el reintento vuelve a fallar, el texto cambia otra vez y se vuelve a anunciar. */}
      <p>
        {result.fetching
          ? 'Reintentando…'
          : `${result.error?.message ?? ''} Se muestran los datos guardados.`}
      </p>
      <RetryButton result={result} />
    </div>
  );
}

/**
 * Carga y error con la misma estructura: el `h1` es el mismo elemento y solo cambia su texto.
 * Al reintentar vuelve el estado de carga, y un nuevo fallo es un aviso nuevo, que se anuncia.
 * Mientras carga, el esqueleto de la vista en su sitio (add-loading-feedback, D1). La barra lateral
 * solo en la primera carga: tras un error, el aviso y el reintento ocupan todo el ancho y el título
 * no cambia de sitio al reintentar.
 */
function Pending({ result, episode }: { result: QueryResult<unknown>; episode: boolean }) {
  const failed = Boolean(result.error) && !result.fetching;
  const title = <ViewTitle>{failed ? 'No se ha podido cargar el podcast' : 'Cargando el podcast'}</ViewTitle>;
  const body = failed ? (
    <Failure result={result} />
  ) : (
    <>
      {/* En pantalla lo dice el título; el estado es para el lector de pantalla. */}
      <p role="status" className="ic-visually-hidden">
        Cargando el podcast…
      </p>
      {episode ? EPISODE_SKELETON : EPISODES_SKELETON}
    </>
  );
  return (
    <>
      {!result.error && SIDEBAR_SKELETON}
      {episode ? (
        <section className="ic-panel ic-podcast__main ic-episode">
          {title}
          {body}
        </section>
      ) : (
        // Como la tabla real: sin panel, con el título en la fila donde irá «Episodios (N)».
        <section className="ic-podcast__main">
          <div className="ic-meta">{title}</div>
          {body}
        </section>
      )}
    </>
  );
}

const bars = (count: number) => Array.from({ length: count }, (_, i) => <span key={i} className="ic-bone" />);

/** Las formas, con las clases de la vista real: miden lo mismo y nada salta al llegar los datos. */
const SIDEBAR_SKELETON = (
  <section className="ic-panel ic-podcast__sidebar ic-skeleton" aria-busy="true" aria-hidden="true" inert>
    <div className="ic-podcast__head">
      <span className="ic-bone ic-bone--cover ic-cover--lg" />
      <span className="ic-podcast__identity">
        <span className="ic-podcast__name ic-bone" />
        <span className="ic-row__subtitle ic-bone" />
      </span>
    </div>
    <p className="ic-podcast__summary">{bars(3)}</p>
  </section>
);

const EPISODES_SKELETON = (
  <div className="ic-skeleton" aria-busy="true" aria-hidden="true" inert>
    <table className="ic-table">
      <colgroup>
        <col />
        <col className="ic-col-date" />
        <col className="ic-col-num" />
      </colgroup>
      <thead>
        <tr>
          <th>Título</th>
          <th>Fecha</th>
          <th className="ic-num">Duración</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: 6 }, (_, i) => (
          <tr key={i}>
            <td>{bars(1)}</td>
            <td>{bars(1)}</td>
            <td>{bars(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const EPISODE_SKELETON = (
  <div className="ic-skeleton" aria-busy="true" aria-hidden="true" inert>
    <span className="ic-row__subtitle ic-bone" />
    <span className="ic-bone ic-bone--player" />
    <p className="ic-prose">{bars(4)}</p>
  </div>
);

function Failure({ result }: { result: QueryResult<unknown> }) {
  const ref = useFocusHandoff();
  return (
    <div ref={ref} className="ic-alert ic-alert--danger" role="alert">
      <p>{result.error?.message}</p>
      <RetryButton result={result} />
    </div>
  );
}

/** Con `back`: si se llegó desde su destino, vuelve a él tal como se dejó (add-back-links, D4). */
function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} back className="ic-button">
      {children}
    </Link>
  );
}

function NotFound({ title, back, children }: { title: string; back: ReactNode; children: ReactNode }) {
  return (
    <section className="ic-panel">
      <ViewTitle>{title}</ViewTitle>
      <p>{children}</p>
      <p>{back}</p>
    </section>
  );
}
