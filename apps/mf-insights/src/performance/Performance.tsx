import type { DataClient, MfeStats, RequestSource } from '@indicast/data';
import {
  DataContext,
  PredictionContext,
  ShellContext,
  ViewTitle,
  type NetworkMode,
  type NetworkSimulation,
  type Prediction,
} from '@indicast/shell-api';
import { use, useEffect, useId, useReducer, useState, useSyncExternalStore, type ReactNode } from 'react';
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
  /** Si el navegador mide ese tipo de entrada de rendimiento: sin él, el resumen lo dice. */
  measures?: (type: string) => boolean;
}

const measuredByBrowser = (type: string) =>
  typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes.includes(type);

/** Qué hace la app para ir rápida, por lo que consigue y sin nombres de herramientas (D2). */
const DONE: readonly [string, string][] = [
  [
    'Descarga solo lo que usas',
    'Cada sección (el catálogo, el detalle de un podcast, esta página) es una pieza aparte que se descarga cuando hace falta.',
  ],
  [
    'Un límite de peso que no se puede saltar',
    'Cada pieza tiene un tamaño máximo. Si un cambio lo pasa, no se publica.',
  ],
  [
    'No pide dos veces lo mismo',
    'Guarda en el dispositivo lo que llega durante 24 horas y, si dos partes de la app piden lo mismo a la vez, hace una sola petición.',
  ],
  [
    'Se adelanta a lo que vas a abrir',
    'Aprende en el dispositivo qué abres después de cada búsqueda y lo prepara en segundo plano, con prioridad baja.',
  ],
  [
    'Controles propios, sin librerías',
    'Los botones, la tabla o el buscador funcionan con HTML normal desde el primer momento y se mejoran después con muy poco código.',
  ],
  [
    'Avisar de un error no cuesta hasta que hay uno',
    'El código que envía los errores solo se descarga cuando ocurre el primero.',
  ],
];

/** Cada origen de una petición, con su explicación para la leyenda del detalle técnico. */
const SOURCES: readonly [RequestSource, string, string][] = [
  ['network', 'Red', 'se pidió a internet.'],
  ['cache', 'Caché', 'estaba guardada en el dispositivo y aún valía.'],
  ['shared', 'Compartida', 'otra parte de la app estaba pidiendo lo mismo y se aprovechó su respuesta.'],
  ['stale', 'Guardada', 'la red falló y se mostró la copia guardada.'],
  ['error', 'Error', 'falló y no había copia guardada.'],
  ['unattributed', 'Fuera de la capa', 'no pasó por la capa de datos.'],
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

/** Cuánto se movió la página al cargar, en palabras, según la valoración del CLS (D1). */
const MOVED: Record<Vital['rating'], string> = {
  good: 'casi nada',
  'needs-improvement': 'algo',
  poor: 'mucho',
};

const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const decimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const bytes = (n: number) => (n < 1024 ? `${number.format(n)} B` : `${decimal.format(n / 1024)} KB`);
const ms = (n: number) => `${number.format(Math.round(n))} ms`;
const seconds = (n: number) => `${decimal.format(n / 1000)} s`;
/** En las frases, las unidades sin abreviar: «ms» o «B» no dicen nada a quien no es técnico. */
const long = (unit: string, digits = 0) =>
  new Intl.NumberFormat('es-ES', { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: digits });
const msLong = long('millisecond');
/** Una espera: en milisegundos si no llega a un segundo, y si no en segundos con un decimal. */
const waitLong = (n: number) =>
  n < 1000 ? msLong.format(Math.round(n)) : long('second', 1).format(n / 1000);
const bytesLong = (n: number) => (n < 1024 ? long('byte').format(n) : long('kilobyte', 1).format(n / 1024));
const plural = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;
const sum = (stats: MfeStats) => SOURCES.reduce((total, [source]) => total + stats[source], 0);
const vitalValue = (vital: Vital) => (vital.name === 'CLS' ? number.format(vital.value) : ms(vital.value));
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
function Block({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? 'ic-insight ic-insight--wide' : 'ic-insight'}>
      <div className="ic-meta">
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

const MODES: readonly [NetworkMode, string][] = [
  ['normal', 'Normal'],
  ['slow', 'Lenta (3 segundos más por petición)'],
  ['offline', 'Sin conexión'],
];

/**
 * La red de esta pestaña (add-network-simulation, D4): radios nativos en un `fieldset` con su
 * `legend`. Las flechas cambian de opción y la elegida se aplica al momento.
 */
function NetworkChoice({ network }: { network: NetworkSimulation }) {
  const mode = useSyncExternalStore(network.subscribe, network.mode);
  const help = useId();
  return (
    <>
      {/* Sin el recuadro por defecto aquí y no en el CSS del shell: solo existe en esta página (D4). */}
      <fieldset aria-describedby={help} style={{ margin: 0, padding: 0, border: 0 }}>
        {/* Un encabezado dentro de la leyenda: la red también sale al navegar por encabezados. */}
        <legend style={{ padding: 0 }}>
          <h3 className="ic-prose" style={{ marginBlockStart: 0 }}>
            Red de esta pestaña
          </h3>
        </legend>
        {MODES.map(([value, label]) => (
          <label key={value} className="ic-row">
            <input
              type="radio"
              name="network"
              value={value}
              checked={mode === value}
              onChange={() => {
                network.set(value);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <p id={help} className="ic-prose">
        Para ver cómo se comporta la app con mala red. Se aplica al momento y dura lo que esta pestaña,
        también al recargarla. «Lenta» hace esperar a cada petición de datos y a cada parte de la app que aún
        no se había descargado; «Sin conexión» hace como si no hubiera red. Las portadas y el audio no se
        frenan.
      </p>
    </>
  );
}

/** Separa cada parte de «Probar la app»: más aire que entre párrafos. */
const PART = { marginBlockStart: 'var(--ic-space-5)' };

/** Lo que tarda en volver el mensaje al pulsar otra vez: con menos, el navegador junta los dos cambios. */
const AGAIN = 100;

/**
 * Borrar algo guardado en el dispositivo (group-test-tools, D2): el resultado se dice en un mensaje
 * de estado debajo del botón, visible y anunciado, con su línea reservada para que nada salte. El foco
 * se queda en el botón, que no desaparece. Pulsar otra vez vacía el mensaje y lo vuelve a poner, para
 * que también se anuncie.
 */
function Erase({
  heading,
  label,
  done,
  onErase,
  children,
}: {
  heading: string;
  label: string;
  done: string;
  onErase: () => void;
  children: ReactNode;
}) {
  const [erased, setErased] = useState(false);
  return (
    <>
      <h3 className="ic-prose" style={PART}>
        {heading}
      </h3>
      <p className="ic-prose">{children}</p>
      <p className="ic-prose">
        <button
          type="button"
          className="ic-button"
          onClick={() => {
            onErase();
            setErased(false);
            setTimeout(() => {
              setErased(true);
            }, AGAIN);
          }}
        >
          {label}
        </button>
      </p>
      <p className="ic-prose" role="status" style={{ minBlockSize: '1.4em' }}>
        {erased ? done : ''}
      </p>
    </>
  );
}

/**
 * Probar la app (group-test-tools, D1): la red de esta pestaña y borrar lo que la app guarda en el
 * dispositivo. Cada parte sale si el shell la ofrece.
 */
function TestTools({
  network,
  data,
  prediction,
}: {
  network: NetworkSimulation | undefined;
  data: DataClient | null;
  prediction: Prediction | null;
}) {
  if (!network && !data && !prediction) return null;
  return (
    <Block title="Probar la app" wide>
      {network && <NetworkChoice network={network} />}
      {data && (
        <Erase
          heading="Datos guardados"
          label="Borrar datos guardados"
          done="Datos guardados borrados"
          onErase={() => {
            data.clear();
          }}
        >
          El top 100 y los podcasts que abres se guardan en este dispositivo durante 24 horas, para abrirlos
          al momento y también sin conexión. Al borrarlos, lo siguiente que abras se pide a la red, como la
          primera vez.
        </Erase>
      )}
      {prediction && (
        <Erase
          heading="Historial"
          label="Borrar historial"
          done="Historial borrado"
          onErase={() => {
            prediction.forget();
          }}
        >
          La app aprende en este dispositivo qué abres después de cada búsqueda, para prepararlo antes y para
          «Consultados a menudo». Al borrarlo, empieza de cero.
        </Erase>
      )}
    </Block>
  );
}

/** Una respuesta del resumen: la pregunta, una cifra grande con su etiqueta y la frase que la explica (D1). */
function Answer({
  question,
  value,
  label,
  rating,
  children,
}: {
  question: string;
  value: string;
  label: string;
  rating?: Vital['rating'] | undefined;
  children: ReactNode;
}) {
  return (
    <Block title={question}>
      <p className="ic-answer">
        <span className="ic-answer__value">{value}</span> <span className="ic-answer__label">{label}</span>
        {rating && (
          <>
            {' '}
            <span className="ic-rating">Valoración: {RATING[rating]}</span>
          </>
        )}
      </p>
      {children}
    </Block>
  );
}

/** Un grupo del detalle técnico: su título y, debajo, una línea que lo separa del siguiente. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ic-insight">
      <div className="ic-meta">
        <h3>{title}</h3>
      </div>
      {children}
    </div>
  );
}

export function Performance({
  scripts = resources,
  remotes = window.__INDICAST_REMOTES__ ?? {},
  vitals = loadVitals,
  every = 2000,
  measures = measuredByBrowser,
}: Props) {
  useEvery(every);
  const data = use(DataContext);
  // La simulación de red llega en un chunk diferido del shell, que se pide a la vez que este remote.
  const shell = use(ShellContext);
  const network = shell?.network ? use(shell.network()) : undefined;
  const prediction = use(PredictionContext);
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
  const prefetch = data?.prefetchStats() ?? { requests: 0, hits: 0, savedMs: 0, bytes: 0, unusedBytes: 0 };
  const warnings = data?.warnings() ?? [];
  const pieces = scriptPieces(scripts(), remotes, location.origin);
  const all = pieces.reduce(
    (sum, piece) => ({
      name: 'Total',
      files: sum.files + piece.files,
      encoded: sum.encoded + piece.encoded,
      transferred: sum.transferred + piece.transferred,
      hidden: sum.hidden + piece.hidden,
    }),
    { name: 'Total', files: 0, encoded: 0, transferred: 0, hidden: 0 },
  );
  const limit = budgets.find(([name]) => name === 'shell')?.[1];
  const lcp = measured.get('LCP');
  const cls = measured.get('CLS');
  const inp = measured.get('INP');

  return (
    <div className="ic-insights">
      <section className="ic-panel">
        <ViewTitle>Rendimiento</ViewTitle>
        <p className="ic-prose">
          Cómo va la app en este dispositivo, con los datos de esta visita. Se actualiza sola mientras la
          miras, y leer estos datos no hace ninguna petición.
        </p>
      </section>

      <Answer
        question="¿Va rápida?"
        value={lcp ? seconds(lcp.value) : 'sin medida'}
        label={
          lcp
            ? 'en verse el contenido principal'
            : measures('largest-contentful-paint')
              ? 'todavía de lo que tarda en verse el contenido principal'
              : 'porque este navegador no mide lo que tarda en verse el contenido principal'
        }
        rating={lcp?.rating}
      >
        <ul className="ic-prose">
          <li>
            {cls
              ? `Se movió al cargar: ${MOVED[cls.rating]} (${RATING[cls.rating]}).`
              : `Se movió al cargar: ${measures('layout-shift') ? 'sin medida todavía' : 'este navegador no lo mide'}.`}
          </li>
          <li>
            {inp
              ? `Responde a un toque en ${msLong.format(Math.round(inp.value))} (${RATING[inp.rating]}).`
              : measures('event')
                ? 'Responde a un toque: sin medida todavía; se mide al tocar o pulsar algo.'
                : 'Responde a un toque: este navegador no lo mide.'}
          </li>
        </ul>
      </Answer>

      <Answer
        question="¿Cuánto pesa?"
        value={
          all.files > 0 && all.hidden === all.files
            ? 'sin datos'
            : `${all.hidden > 0 ? 'al menos ' : ''}${bytes(all.encoded)}`
        }
        label="de código descargado"
      >
        <p className="ic-prose">
          Comprimido, en esta visita.
          {limit && ` Para arrancar, la app no puede pasar de ${limit}: si un cambio se pasa, no se publica.`}
          {all.hidden > 0 &&
            ` No cuenta ${plural(all.hidden, 'archivo', 'archivos')} de otro servidor que no dice su tamaño.`}
        </p>
      </Answer>

      <Answer
        question="¿Cuánto usa internet?"
        value={total === 0 ? '0' : `${number.format(avoided)} de ${number.format(total)}`}
        label={total === 0 ? 'datos pedidos' : 'sin salir a internet'}
      >
        <p className="ic-prose">
          {total === 0
            ? 'Aún no ha pedido nada.'
            : 'Lo que ya estaba guardado en el dispositivo, hasta 24 horas, o lo que dos partes de la app pedían a la vez se sirve sin una petición nueva.'}
        </p>
      </Answer>

      <Answer
        question="¿Acierta la predicción?"
        value={
          prefetch.requests === 0
            ? '0'
            : `${number.format(prefetch.hits)} de ${number.format(prefetch.requests)}`
        }
        label={prefetch.requests === 0 ? 'preparados' : 'preparados que luego abriste'}
      >
        <p className="ic-prose">
          {prefetch.requests === 0
            ? 'Aún no ha preparado nada: aprende de lo que abres después de buscar.'
            : `Mientras buscas, la app prepara en segundo plano lo que sueles abrir después. Te ha ahorrado ${waitLong(prefetch.savedMs)} de espera; lo preparado que no abriste ocupa ${bytesLong(prefetch.unusedBytes)}.`}
        </p>
      </Answer>

      <TestTools network={network} data={data} prediction={prediction} />

      <Block title="Qué hace la app para ir rápida" wide>
        <ul className="ic-prose">
          {DONE.map(([title, text]) => (
            <li key={title}>
              <strong>{title}.</strong> {text}
            </li>
          ))}
        </ul>
      </Block>

      {/* Las cifras exactas, plegadas (D3). Sin `open` controlado: repintar no lo vuelve a plegar. */}
      <Block title="Las cifras exactas" wide>
        <details className="ic-details">
          <summary>Detalle técnico</summary>

          <Group title="Peticiones por MFE y por origen">
            <p className="ic-prose">
              {total === 0
                ? 'Aún no hay peticiones en esta sesión.'
                : `${plural(total, 'petición', 'peticiones')} en esta sesión; ${plural(avoided, 'no salió', 'no salieron')} a la red.`}
            </p>
            {/* Sin peticiones, la frase de arriba ya lo dice: una tabla sin filas no añade nada. */}
            {stats.length > 0 && (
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
            )}
            <ul className="ic-prose">
              {SOURCES.map(([source, label, meaning]) => (
                <li key={source}>
                  <strong>{label}</strong>: {meaning}
                </li>
              ))}
            </ul>
          </Group>

          <Group title="Predicción de búsquedas">
            <Scroll label="Precargas de la predicción">
              <table className="ic-table ic-table--data">
                <caption className="ic-visually-hidden">Precargas de la predicción</caption>
                <thead>
                  <tr>
                    <th scope="col">Cifra</th>
                    <th scope="col">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['Precargas', number.format(prefetch.requests)],
                      [
                        'Aciertos',
                        `${number.format(prefetch.hits)}${prefetch.requests ? ` (${number.format(Math.round((prefetch.hits / prefetch.requests) * 100))} %)` : ''}`,
                      ],
                      ['Tiempo ahorrado', ms(prefetch.savedMs)],
                      ['Descargado', bytes(prefetch.bytes)],
                      ['Sin usar', bytes(prefetch.unusedBytes)],
                    ] as const
                  ).map(([term, value]) => (
                    <tr key={term}>
                      <th scope="row">{term}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
            <p className="ic-prose">
              Un acierto es una precarga que una vista usó después; lo descargado sin usar es el coste de
              equivocarse.
            </p>
          </Group>

          <Group title="JavaScript descargado">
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
                  <PieceRow piece={all} />
                </tfoot>
              </table>
            </Scroll>
            {all.hidden > 0 && (
              <p className="ic-prose">
                El navegador no da el tamaño de {plural(all.hidden, 'archivo', 'archivos')} de otro origen: su
                servidor no envía la cabecera Timing-Allow-Origin.
              </p>
            )}
            <p className="ic-prose">«Por la red» en 0 B: el archivo vino de la caché del navegador.</p>
          </Group>

          <Group title="Presupuestos de CI">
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
                  {budgets.map(([name, budget]) => (
                    <tr key={name}>
                      <th scope="row">{name}</th>
                      <td>{budget}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          </Group>

          <Group title="Web Vitals de esta carga">
            <Scroll label="Web Vitals de esta carga">
              <table className="ic-table ic-table--data">
                <caption className="ic-visually-hidden">Web Vitals de esta carga</caption>
                <thead>
                  <tr>
                    <th scope="col">Medida</th>
                    <th scope="col">Valor</th>
                    <th scope="col">Valoración</th>
                  </tr>
                </thead>
                <tbody>
                  {VITALS.map(([name, term]) => {
                    const vital = measured.get(name);
                    return (
                      <tr key={name}>
                        <th scope="row">{term}</th>
                        <td>{vital ? vitalValue(vital) : 'sin medida'}</td>
                        <td>{vital ? RATING[vital.rating] : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Scroll>
            <p className="ic-prose">
              Medidas con web-vitals, con los umbrales oficiales. LCP y CLS incluyen lo ocurrido antes de
              abrir esta página. Lo que el navegador no mide (CLS fuera de Chromium) aparece «sin medida».
            </p>
          </Group>

          {/* Solo si la capa de datos ha avisado (D4): sin avisos no hay nada que contar. */}
          {warnings.length > 0 && (
            <Group title="Peticiones duplicadas">
              <ul className="ic-prose" aria-label="Peticiones duplicadas">
                {warnings.map((warning) => (
                  <li key={`${String(warning.at)} ${warning.url}`}>
                    <code>{bare(warning.url)}</code>: la pidieron {join(warning.mfes)} con las claves{' '}
                    {join(warning.keys)}.
                  </li>
                ))}
              </ul>
            </Group>
          )}
        </details>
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
