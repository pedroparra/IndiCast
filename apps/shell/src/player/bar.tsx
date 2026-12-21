import { focusViewTitle, Link, type Track } from '@indicast/shell-api';
import { useCallback, useId, useRef, useState, useSyncExternalStore } from 'react';
import css from './bar.css?inline';
import type { ShellPlayer } from './player';

/** La barra y los controles del sistema (add-persistent-player, D3 y D5): en `lazy-player`. */

/**
 * Los estilos llegan dentro de este chunk y se aplican al cargarlo. Un `.css` diferido haría que el
 * arranque del shell llevara el código que lo descarga: unos 430 B gzip para nada.
 */
const sheet = new CSSStyleSheet();
sheet.replaceSync(css);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

const BACK = 15;
const FORWARD = 30;

/** Mueve el punto `seconds` segundos, sin pasar del principio ni del final. */
function skip(element: HTMLAudioElement, seconds: number) {
  element.currentTime = Math.min(Math.max(element.currentTime + seconds, 0), element.duration || Infinity);
}

/**
 * Salta al segundo `value`. El navegador avisa del salto más tarde; sin avisar ya, React devolvería
 * el control de posición a su valor anterior al acabar el evento y cada flecha empezaría de cero.
 */
function seek(element: HTMLAudioElement, value: number) {
  element.currentTime = value;
  element.dispatchEvent(new Event('timeupdate'));
}

function play(element: HTMLAudioElement) {
  // Si el navegador lo rechaza, el botón sigue diciendo «Reproducir»: no hay nada más que hacer.
  element.play().catch(() => undefined);
}

/** Horas, minutos y segundos enteros. */
function split(seconds: number) {
  const whole = Math.floor(seconds);
  return [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60] as const;
}

const two = (n: number) => String(n).padStart(2, '0');

/** «12:03», o «1:02:03» con horas. */
function clock(seconds: number) {
  const [hours, minutes, rest] = split(seconds);
  return hours ? `${String(hours)}:${two(minutes)}:${two(rest)}` : `${String(minutes)}:${two(rest)}`;
}

const UNITS = (['hour', 'minute', 'second'] as const).map(
  (unit) => new Intl.NumberFormat('es-ES', { style: 'unit', unit, unitDisplay: 'long' }),
);
const LIST = new Intl.ListFormat('es-ES', { type: 'conjunction' });

/** «1 hora, 1 minuto y 1 segundo»: lo que lee un lector de pantalla en el control de posición. */
function spoken(seconds: number) {
  const words = split(seconds).flatMap((n, i) => (n ? [UNITS[i]?.format(n) ?? ''] : []));
  return words.length ? LIST.format(words) : (UNITS[2]?.format(0) ?? '');
}

const EVENTS = ['play', 'pause', 'timeupdate', 'seeking', 'durationchange', 'emptied'] as const;

/** Lee del `<audio>` lo que cambia mientras suena. */
function useAudio<T>(element: HTMLAudioElement, read: (element: HTMLAudioElement) => T): T {
  const subscribe = useCallback(
    (listener: () => void) => {
      for (const event of EVENTS) element.addEventListener(event, listener);
      return () => {
        for (const event of EVENTS) element.removeEventListener(event, listener);
      };
    },
    [element],
  );
  return useSyncExternalStore(subscribe, () => read(element));
}

/** Iconos de 24 px que heredan el color del texto, también con colores forzados. */
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d={d} fill="currentColor" />
  </svg>
);

const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M6 5h4v14H6zm8 0h4v14h-4z';
const CLOSE = 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z';

/** La barra, mientras haya un episodio cargado, en todas las vistas. */
export function Bar({ player }: { player: ShellPlayer }) {
  const now = useSyncExternalStore(player.subscribe, player.snapshot);
  if (!now) return null;
  return <Controls player={player} element={now.element} track={now.track} />;
}

function Controls({
  player,
  element,
  track,
}: {
  player: ShellPlayer;
  element: HTMLAudioElement;
  track: Track;
}) {
  const paused = useAudio(element, (audio) => audio.paused);
  const time = useAudio(element, (audio) => Math.floor(audio.currentTime));
  // Un directo o un MP3 sin longitud dan `Infinity`: sin duración, el control de posición no sirve.
  const duration = useAudio(element, (audio) =>
    Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0,
  );
  const state = useSyncExternalStore(player.subscribe, () => player.state(track.src));
  const failed = useSyncExternalStore(player.subscribe, () => player.failed(track.src));
  const message = failed
    ? 'No se ha podido cargar el audio'
    : state === 'loading'
      ? 'Cargando el audio…'
      : '';
  // Con el foco, el control de posición solo cambia cuando lo mueve la persona: si no, un lector de
  // pantalla leería el punto cada segundo mientras suena.
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? time;
  // Al cerrar, el foco vuelve a donde estaba antes de entrar en la barra, sin saltar arriba de la vista.
  const back = useRef<HTMLElement | null>(null);
  const titleId = useId();
  return (
    <section
      className="ic-player"
      aria-label="Reproductor"
      onFocus={(event) => {
        const from = event.relatedTarget;
        if (from instanceof HTMLElement && !event.currentTarget.contains(from)) back.current = from;
      }}
    >
      {/* En pantallas estrechas, sin control de posición: el progreso, solo a la vista. */}
      <span
        className="ic-player__progress"
        aria-hidden="true"
        style={{ transform: `scaleX(${String(duration ? time / duration : 0)})` }}
      />
      <img className="ic-player__cover" src={track.cover} alt="" width={40} height={40} />
      <span className="ic-player__text">
        <Link to={track.path} className="ic-player__title" id={titleId}>
          {track.title}
        </Link>
        {/* El aviso se lee en la región de estado; aquí, solo a la vista. */}
        <span className="ic-player__podcast" aria-hidden={message ? true : undefined}>
          {message || track.podcast}
        </span>
        <span role="status" className="ic-visually-hidden">
          {message}
        </span>
      </span>
      <span className="ic-player__seek">
        <span aria-hidden="true">{clock(time)}</span>
        <input
          type="range"
          aria-label="Punto del episodio"
          min={0}
          max={duration}
          step={1}
          value={at}
          disabled={!duration}
          aria-valuetext={duration ? `${spoken(at)} de ${spoken(duration)}` : spoken(at)}
          onFocus={() => {
            setHeld(time);
          }}
          onBlur={() => {
            setHeld(null);
          }}
          onChange={(event) => {
            const value = Number(event.currentTarget.value);
            if (held !== null) setHeld(value);
            seek(element, value);
          }}
        />
        <span aria-hidden="true">{clock(duration)}</span>
      </span>
      <button
        type="button"
        className="ic-player__button ic-player__back"
        aria-label="Retroceder 15 segundos"
        onClick={() => {
          skip(element, -BACK);
        }}
      >
        {BACK}
      </button>
      <button
        type="button"
        className="ic-player__button ic-player__toggle"
        aria-label={paused ? 'Reproducir' : 'Pausar'}
        aria-describedby={titleId}
        onClick={() => {
          if (paused) play(element);
          else element.pause();
        }}
      >
        <Icon d={paused ? PLAY : PAUSE} />
      </button>
      <button
        type="button"
        className="ic-player__button ic-player__forward"
        aria-label="Avanzar 30 segundos"
        onClick={() => {
          skip(element, FORWARD);
        }}
      >
        {FORWARD}
      </button>
      <button
        type="button"
        className="ic-player__button"
        aria-label="Cerrar el reproductor"
        onClick={() => {
          // La barra desaparece con el botón: el foco vuelve a donde estaba o, si ya no existe, al
          // título de la vista. Nunca a <body>.
          const target = back.current;
          player.close();
          if (target?.isConnected) target.focus();
          else focusViewTitle();
        }}
      >
        <Icon d={CLOSE} />
      </button>
    </section>
  );
}

/** Media Session, si el navegador la tiene. */
function systemSession() {
  return 'mediaSession' in navigator ? navigator.mediaSession : undefined;
}

/**
 * Los controles del sistema (D5): la pantalla de bloqueo, las notificaciones y los auriculares
 * muestran el episodio y lo controlan. Sin Media Session, nada.
 */
export function connect(player: ShellPlayer, session: MediaSession | undefined = systemSession()) {
  if (!session) return;
  const actions: [MediaSessionAction, (element: HTMLAudioElement) => void][] = [
    ['play', play],
    [
      'pause',
      (element) => {
        element.pause();
      },
    ],
    [
      'seekbackward',
      (element) => {
        skip(element, -BACK);
      },
    ],
    [
      'seekforward',
      (element) => {
        skip(element, FORWARD);
      },
    ],
  ];
  for (const [action, run] of actions) {
    try {
      session.setActionHandler(action, () => {
        const element = player.snapshot()?.element;
        if (element) run(element);
      });
    } catch {
      // Una acción que este navegador no admite: el resto sigue.
    }
  }
  let shown: Track | undefined;
  const update = () => {
    const track = player.snapshot()?.track;
    if (track === shown) return;
    shown = track;
    session.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: track.podcast,
          artwork: [{ src: track.artwork, sizes: '512x512' }],
        })
      : null;
  };
  player.subscribe(update);
  update();
}
