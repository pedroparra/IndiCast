import {
  coverUrl,
  matchesSearch,
  podcastPath,
  searchable,
  topPodcasts,
  type PodcastSummary,
  type Searchable,
} from '@indicast/podcasts';
import {
  focusViewTitle,
  Link,
  navigate,
  useAnticipate,
  useFrequent,
  useQuery,
  useRoute,
  ViewTitle,
  type QueryResult,
} from '@indicast/shell-api';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';

/** Filas que se descargan al abrir la vista; el resto, al acercarse a la pantalla (D6). */
const EAGER_ROWS = 8;
/**
 * Espera antes de llevar el filtro a la URL. Escribirla en cada tecla agota el límite de
 * Chromium (unos 200 `replaceState` cada 10 s) en 15 ráfagas de teclas terminadas en Enter, y el
 * campo deja de responder (D5).
 */
const URL_DELAY = 400;
/** «Consultados a menudo»: como mucho tres (add-search-prediction, D9). */
const FREQUENT_LIMIT = 3;

/** En la URL y sin añadir entradas al historial: volver de un detalle recupera el filtro. */
function saveFilter(text: string): void {
  navigate(text ? `/?${new URLSearchParams({ q: text }).toString()}` : '/', { replace: true });
}

/** Vista principal: el top 100 con un filtro inmediato (add-podcast-views, D5 y D6). */
export default function Catalog() {
  const result = useQuery(topPodcasts);
  const { data, updatedAt, error, stale, fetching } = result;
  const fromUrl = useRoute().query.get('q') ?? '';
  const input = useRef<HTMLInputElement>(null);

  // El campo manda: filtra al instante y la URL le sigue con retraso.
  const [text, setText] = useState(fromUrl);
  const [seen, setSeen] = useState(fromUrl);
  /** «Historial borrado», hasta la siguiente búsqueda. */
  const [cleared, setCleared] = useState(false);
  if (fromUrl !== seen) {
    // La URL ha cambiado por fuera (atrás, adelante o el enlace de inicio): manda ella.
    setSeen(fromUrl);
    if (fromUrl !== text) setText(fromUrl);
  }
  useEffect(() => {
    if (text === fromUrl) return;
    const timer = setTimeout(() => {
      saveFilter(text);
    }, URL_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [text, fromUrl]);

  const podcasts = useMemo(() => data?.map(searchable) ?? [], [data]);
  const visible = useMemo(() => podcasts.filter((p) => matchesSearch(p, text)), [podcasts, text]);

  // El predictor sabe qué se busca y qué destinos se ven, para preparar el probable (D3).
  const destinations = useMemo(() => visible.map((p) => podcastPath(p.id)), [visible]);
  useAnticipate(text, destinations);
  // Las sugerencias, solo con el buscador vacío: entonces los destinos son todo el top.
  const frequent = useFrequent(text ? [] : destinations, FREQUENT_LIMIT);
  const suggested = frequent.paths.flatMap((path) => visible.find((p) => podcastPath(p.id) === path) ?? []);

  const onSearch = (event: ChangeEvent<HTMLInputElement>) => {
    setText(event.target.value);
    setCleared(false);
  };
  /** Antes de abrir un podcast, el filtro pendiente va a la URL para recuperarlo al volver. */
  const flush = () => {
    if (text !== fromUrl) saveFilter(text);
  };
  const clear = () => {
    setText('');
    saveFilter('');
    input.current?.focus();
  };
  /**
   * El botón desaparece con la sección: el foco va al buscador, y no cae en <body>. Así la
   * siguiente ráfaga de teclas entra directamente en el campo.
   */
  const forget = () => {
    input.current?.focus();
    frequent.forget();
    setCleared(true);
  };

  return (
    <>
      <section className="ic-panel">
        <ViewTitle>Top 100 de podcasts de música</ViewTitle>
        <ic-search>
          <label htmlFor="catalog-search">Buscar podcast</label>
          <div className="ic-field">
            <input
              ref={input}
              id="catalog-search"
              type="search"
              value={text}
              onChange={onSearch}
              placeholder="Título o autor"
              autoComplete="off"
              enterKeyHint="search"
            />
            <kbd className="ic-kbd" aria-hidden="true">
              /
            </kbd>
          </div>
        </ic-search>
      </section>

      {suggested.length > 0 && (
        <section>
          <div className="ic-meta ic-meta--actions">
            <h2 id="catalog-frequent">Consultados a menudo</h2>
            <button type="button" className="ic-button" onClick={forget}>
              Borrar historial
            </button>
          </div>
          <ol className="ic-list" aria-labelledby="catalog-frequent" onClickCapture={flush}>
            {suggested.map((podcast) => (
              <Row key={podcast.id} podcast={podcast} eager />
            ))}
          </ol>
        </section>
      )}

      {suggested.length > 0 && <h2 className="ic-visually-hidden">Todos los podcasts</h2>}
      <div className="ic-meta">
        {/* Una sola región para la carga y el recuento: el lector anuncia cada cambio. */}
        <p role="status">
          {data
            ? `${String(visible.length)} ${visible.length === 1 ? 'resultado' : 'resultados'}`
            : error && !fetching
              ? ''
              : 'Cargando podcasts…'}
        </p>
        {updatedAt !== undefined && (
          <span>
            Actualizado <ic-relative-time datetime={new Date(updatedAt).toISOString()} />
          </span>
        )}
      </div>
      {/* La región existe antes de que llegue el aviso: así el lector de pantalla lo anuncia. */}
      <div aria-live="polite">
        {cleared && <p className="ic-visually-hidden">Historial borrado</p>}
        {stale && error && <StaleNotice result={result} />}
      </div>

      {data ? (
        visible.length > 0 ? (
          <ol className="ic-list" aria-label="Podcasts" onClickCapture={flush}>
            {visible.map((podcast, i) => (
              <Row key={podcast.id} podcast={podcast} eager={i < EAGER_ROWS} />
            ))}
          </ol>
        ) : (
          <div className="ic-panel">
            <p>Sin resultados. Revisa el texto o borra el filtro.</p>
            <button type="button" className="ic-button" onClick={clear}>
              Borrar filtro
            </button>
          </div>
        )
      ) : error && !fetching ? (
        // Al reintentar vuelve la carga, y un nuevo fallo es un aviso nuevo, que se anuncia.
        <Failure result={result} />
      ) : (
        SKELETON
      )}
    </>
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

function Failure({ result }: { result: QueryResult<unknown> }) {
  const ref = useFocusHandoff();
  return (
    <div ref={ref} className="ic-alert ic-alert--danger" role="alert">
      <p>{result.error?.message}</p>
      <RetryButton result={result} />
    </div>
  );
}

/**
 * Mientras llegan los datos, filas con la forma y las clases de las reales: la lista no salta al
 * llegar (add-loading-feedback, D1). Fuera del árbol de accesibilidad y sin foco; lo que se oye
 * es el estado de arriba. Doce filas llenan un móvil y cuatro de las tres columnas de escritorio.
 */
const SKELETON = (
  <ol className="ic-list ic-skeleton" aria-busy="true" aria-hidden="true" inert>
    {Array.from({ length: 12 }, (_, i) => (
      <li key={i}>
        <div className="ic-row">
          <span className="ic-row__rank ic-bone" />
          <span className="ic-bone ic-bone--cover" />
          <span className="ic-row__text">
            <span className="ic-row__title ic-bone" />
            <span className="ic-row__subtitle ic-bone" />
          </span>
        </div>
      </li>
    ))}
  </ol>
);

function Row({ podcast, eager }: { podcast: PodcastSummary & Searchable; eager: boolean }) {
  return (
    <li>
      <Link className="ic-row" to={podcastPath(podcast.id)}>
        <span className="ic-row__rank">{String(podcast.rank).padStart(2, '0')}</span>
        <ic-cover label={podcast.name}>
          <img
            src={coverUrl(podcast.cover, 88)}
            alt=""
            width={44}
            height={44}
            decoding="async"
            {...(eager ? {} : { loading: 'lazy' as const })}
          />
        </ic-cover>
        <span className="ic-row__text">
          <span className="ic-row__title">{podcast.name}</span>
          <span className="ic-row__subtitle">{podcast.author}</span>
        </span>
        <svg className="ic-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Link>
    </li>
  );
}
