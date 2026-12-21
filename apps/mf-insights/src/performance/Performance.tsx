import type { MfeStats, RequestSource } from '@indicast/data';
import { DataContext, ViewTitle } from '@indicast/shell-api';
import { use, useEffect, useReducer, useState, type ReactNode } from 'react';
import { budgets } from './budgets';
import { scriptPieces, type Piece, type ScriptEntry } from './scripts';
import type { Vital, watchVitals } from './vitals';

/**
 * Página de rendimiento (add-insight-pages, D3–D5 y D7): datos de esta sesión en este
 * dispositivo, leídos del cliente de datos y de las APIs del navegador, sin peticiones propias.
 */
interface Props {
  /** Entradas de Resource Timing (D5). */
  scripts?: () => readonly ScriptEntry[];
  /** Contenedor → URL de su `remoteEntry.js`, como en `remotes.config.js`. */
  remotes?: Readonly<Record<string, string>>;
  /** Carga la medición de Web Vitals, en su chunk diferido (D4). */
  vitals?: () => Promise<{ watchVitals: typeof watchVitals }>;
  /** ms entre lecturas mientras la página está visible (D3). */
  every?: number;
}

/** Lo que se ha hecho por el rendimiento, y qué consigue. */
const DONE: readonly [string, string][] = [
  [
    'Microfrontends con Module Federation 1.0',
    'El contenedor nativo de Rspack añade 3,7 KB gzip al shell; la versión 2.0 añadía 35,6 KB y no cabía en su presupuesto.',
  ],
  [
    'Presupuestos de peso que bloquean CI',
    'Cada pieza tiene su límite en gzip, el de la tabla «Presupuestos de CI». Un cambio que lo supera no entra.',
  ],
  [
    'Una sola petición por recurso',
    'La capa de datos une las peticiones iguales en curso, también entre MFEs, guarda 24 horas lo que llega y avisa si una URL se pide con dos claves.',
  ],
  [
    'Componentes sin librería',
    'Web Components que mejoran HTML que ya funciona, descargados después del primer render.',
  ],
  [
    'Predicción de búsquedas',
    'Aprende en el dispositivo qué se abre tras cada búsqueda y lo prepara con prioridad baja y un presupuesto por sesión.',
  ],
  [
    'Errores a Sentry sin coste de arranque',
    'El código que envía los errores se descarga con el primero; sin errores no se descarga.',
  ],
];

const SOURCES: readonly [RequestSource, string][] = [
  ['network', 'Red'],
  ['cache', 'Caché'],
  ['shared', 'Compartida'],
  ['stale', 'Guardada'],
  ['error', 'Error'],
  ['unattributed', 'Fuera de la capa'],
];

const VITALS: readonly [Vital['name'], string][] = [
  ['LCP', 'LCP · carga del contenido principal'],
  ['CLS', 'CLS · saltos del contenido'],
  ['INP', 'INP · respuesta a toques y teclas'],
];

const RATING: Record<Vital['rating'], string> = {
  good: 'bueno',
  'needs-improvement': 'mejorable',
  poor: 'malo',
};

const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const decimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const bytes = (n: number) => (n < 1024 ? `${number.format(n)} B` : `${decimal.format(n / 1024)} KB`);
const ms = (n: number) => `${number.format(Math.round(n))} ms`;
const sum = (stats: MfeStats) => SOURCES.reduce((total, [source]) => total + stats[source], 0);
const join = (items: readonly string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items.at(-1) ?? ''}` : (items[0] ?? '');
/** La URL sin parámetros: pueden llevar una búsqueda. */
const bare = (url: string) => {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
};

const loadVitals = () => import(/* webpackChunkName: "lazy-vitals" */ './vitals');
const resources = (): readonly ScriptEntry[] =>
  performance.getEntriesByType('resource').filter((entry) => entry instanceof PerformanceResourceTiming);

/** Vuelve a pintar cada `every` ms, solo mientras la página está a la vista (D3). */
function useEvery(every: number): void {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') tick();
    }, every);
    return () => {
      clearInterval(id);
    };
  }, [every]);
}

/**
 * Un bloque con su título. Sin `aria-labelledby`: diez regiones con nombre eran ruido en el menú de
 * landmarks. Con `wide`, ocupa las dos columnas del panel en pantallas anchas (add-desktop-layout, D5).
 */
function Block({
  id,
  title,
  wide,
  children,
}: {
  id: string;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={wide ? 'ic-insight ic-insight--wide' : 'ic-insight'}>
      <div className="ic-meta">
        <h2 id={id}>{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function Performance({
  scripts = resources,
  remotes = window.__INDICAST_REMOTES__ ?? {},
  vitals = loadVitals,
  every = 2000,
}: Props) {
  useEvery(every);
  const data = use(DataContext);
  const [measured, setMeasured] = useState<ReadonlyMap<Vital['name'], Vital>>(new Map());
  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    vitals().then(
      (module) => {
        if (live) stop = module.watchVitals(setMeasured);
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [vitals]);

  const stats = Object.entries(data?.stats() ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const total = stats.reduce((n, [, s]) => n + sum(s), 0);
  const avoided = stats.reduce((n, [, s]) => n + s.cache + s.shared, 0);
  const prefetch = data?.prefetchStats();
  const warnings = data?.warnings() ?? [];
  const pieces = scriptPieces(scripts(), remotes, location.origin);
  const hidden = pieces.reduce((n, piece) => n + piece.hidden, 0);

  return (
    <div className="ic-insights">
      <section className="ic-panel">
        <ViewTitle>Rendimiento</ViewTitle>
        <p className="ic-prose">
          Datos de esta sesión en este dispositivo. Se actualizan cada 2 segundos mientras la página está a la
          vista, y leerlos no hace ninguna petición.
        </p>
      </section>

      <Block id="peticiones" title="Peticiones" wide>
        <p className="ic-prose">
          {total === 0
            ? 'Aún no hay peticiones en esta sesión.'
            : `${number.format(total)} ${total === 1 ? 'petición' : 'peticiones'} en esta sesión. ${number.format(avoided)} ${
                avoided === 1
                  ? 'no salió a la red: estaba en la caché o se unió a otra en curso.'
                  : 'no salieron a la red: estaban en la caché o se unieron a otra en curso.'
              }`}
        </p>
        <Scroll label="Peticiones por MFE y por origen">
          <table className="ic-table ic-table--data">
            <caption className="ic-visually-hidden">Peticiones por MFE y por origen</caption>
            <thead>
              <tr>
                <th scope="col">MFE</th>
                {SOURCES.map(([source, label]) => (
                  <th key={source} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.map(([mfe, counts]) => (
                <tr key={mfe}>
                  <th scope="row">{mfe}</th>
                  {SOURCES.map(([source]) => (
                    <td key={source}>{number.format(counts[source])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      </Block>

      <Block id="precargas" title="Predicción de búsquedas">
        <dl className="ic-figures">
          <Figure term="Precargas" value={number.format(prefetch?.requests ?? 0)} />
          <Figure
            term="Aciertos"
            value={`${number.format(prefetch?.hits ?? 0)}${prefetch?.requests ? ` (${number.format(Math.round((prefetch.hits / prefetch.requests) * 100))} %)` : ''}`}
          />
          <Figure term="Tiempo ahorrado" value={ms(prefetch?.savedMs ?? 0)} />
          <Figure term="Descargado" value={bytes(prefetch?.bytes ?? 0)} />
          <Figure term="Sin usar" value={bytes(prefetch?.unusedBytes ?? 0)} />
        </dl>
        <p className="ic-prose">
          Un acierto es una precarga que una vista usó después; lo descargado sin usar es el coste de
          equivocarse.
        </p>
      </Block>

      <Block id="duplicadas" title="Peticiones duplicadas">
        {warnings.length === 0 ? (
          <p className="ic-prose">Ninguna en esta sesión: cada URL se ha pedido con una sola clave.</p>
        ) : (
          <ul className="ic-prose" aria-label="Peticiones duplicadas">
            {warnings.map((warning) => (
              <li key={`${String(warning.at)} ${warning.url}`}>
                <code>{bare(warning.url)}</code>: la pidieron {join(warning.mfes)} con las claves{' '}
                {join(warning.keys)}.
              </li>
            ))}
          </ul>
        )}
      </Block>

      <Block id="javascript" title="JavaScript descargado">
        <Scroll label="JavaScript descargado en esta sesión">
          <table className="ic-table ic-table--data">
            <caption className="ic-visually-hidden">JavaScript descargado en esta sesión</caption>
            <thead>
              <tr>
                <th scope="col">Pieza</th>
                <th scope="col">Archivos</th>
                <th scope="col">Comprimido</th>
                <th scope="col">Por la red</th>
              </tr>
            </thead>
            <tbody>
              {pieces.map((piece) => (
                <PieceRow key={piece.name} piece={piece} />
              ))}
            </tbody>
            <tfoot>
              <PieceRow
                piece={pieces.reduce(
                  (all, piece) => ({
                    name: 'Total',
                    files: all.files + piece.files,
                    encoded: all.encoded + piece.encoded,
                    transferred: all.transferred + piece.transferred,
                    hidden: all.hidden + piece.hidden,
                  }),
                  { name: 'Total', files: 0, encoded: 0, transferred: 0, hidden: 0 },
                )}
              />
            </tfoot>
          </table>
        </Scroll>
        {hidden > 0 && (
          <p className="ic-prose">
            El navegador no da el tamaño de {number.format(hidden)} {hidden === 1 ? 'archivo' : 'archivos'} de
            otro origen: su servidor no envía la cabecera Timing-Allow-Origin.
          </p>
        )}
        <p className="ic-prose">«Por la red» en 0 B: el archivo vino de la caché del navegador.</p>
      </Block>

      <Block id="presupuestos" title="Presupuestos de CI">
        <Scroll label="Presupuestos que hace cumplir CI">
          <table className="ic-table ic-table--data">
            <caption className="ic-visually-hidden">Presupuestos que hace cumplir CI</caption>
            <thead>
              <tr>
                <th scope="col">Pieza</th>
                <th scope="col">Límite (gzip)</th>
              </tr>
            </thead>
            <tbody>
              {budgets.map(([name, limit]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      </Block>

      <Block id="vitals" title="Web Vitals de esta carga">
        <dl className="ic-figures">
          {VITALS.map(([name, term]) => {
            const vital = measured.get(name);
            return (
              <Figure
                key={name}
                term={term}
                value={
                  vital ? (
                    // La valoración, en su propia línea: no se parte por cualquier sitio. Sin separador
                    // oculto: Chrome lo entregaba al lector como una línea suelta («·»).
                    <>
                      {name === 'CLS' ? number.format(vital.value) : ms(vital.value)}
                      <span className="ic-rating">{RATING[vital.rating]}</span>
                    </>
                  ) : (
                    'sin medida'
                  )
                }
              />
            );
          })}
        </dl>
        <p className="ic-prose">
          Medidas con web-vitals, con los umbrales oficiales. LCP y CLS incluyen lo ocurrido antes de abrir
          esta página. Lo que el navegador no mide (CLS fuera de Chromium) aparece «sin medida».
        </p>
      </Block>

      <Block id="hecho" title="Qué se ha hecho">
        <ul className="ic-prose">
          {DONE.map(([title, text]) => (
            <li key={title}>
              <strong>{title}.</strong> {text}
            </li>
          ))}
        </ul>
      </Block>
    </div>
  );
}

/** Una tabla ancha hace scroll dentro de su región, también con el teclado. */
function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Región con scroll: recibe el foco para poder moverla con las flechas.
    <div className="ic-scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

function Figure({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function PieceRow({ piece }: { piece: Piece }) {
  const unknown = piece.hidden === piece.files;
  return (
    <tr>
      <th scope="row">{piece.name}</th>
      <td>{number.format(piece.files)}</td>
      <td>{unknown ? 'sin datos' : bytes(piece.encoded)}</td>
      <td>{unknown ? 'sin datos' : bytes(piece.transferred)}</td>
    </tr>
  );
}
