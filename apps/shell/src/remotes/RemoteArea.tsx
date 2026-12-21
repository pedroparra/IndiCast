import {
  Component,
  Suspense,
  lazy,
  useRef,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { MfeScope, ViewTitle } from '@indicast/shell-api';
import { useLoadingWhileMounted } from '../loading';
import type { RemoteModule } from './loader';

type Load = () => Promise<RemoteModule>;
type Remote = ReturnType<typeof lazy<ComponentType>> | ComponentType;

/**
 * Un `lazy` por remote para toda la sesión. Uno nuevo en cada montaje suspendería aunque el
 * remote ya esté descargado: al volver atrás se vería el aviso de carga, la página quedaría
 * más corta y se perderían la posición y el foco (add-podcast-views, D3).
 */
const remotes = new Map<string, Remote>();

type RemoteErrorListener = (error: unknown, mfe: string, componentStack: string | undefined) => void;
let onRemoteError: RemoteErrorListener | undefined;

/**
 * Recibe el error de cada remote que cae en su área, con su nombre: lo conecta el arranque a la
 * monitorización (add-error-monitoring, D3).
 */
export function reportRemoteErrors(listener: RemoteErrorListener | undefined): void {
  onRemoteError = listener;
}

function remoteFor(name: string, load: Load, fresh = false): Remote {
  let remote = fresh ? undefined : remotes.get(name);
  if (!remote) {
    remote = lazy(load);
    remotes.set(name, remote);
  }
  return remote;
}

/**
 * Descarga un remote antes de abrirlo (add-search-prediction, D7). Con el componente ya en la
 * mano, el área lo pinta directamente: un `lazy` nuevo suspendería un render aunque la descarga
 * hubiera terminado, y se vería el aviso de carga.
 */
export async function prepareRemote(name: string, load: Load): Promise<RemoteModule> {
  const module = await load();
  if (!remotes.has(name)) remotes.set(name, module.default);
  return module;
}

interface RemoteAreaProps {
  /** Lo que se pinta mientras llega el remote, en vez del aviso de carga (add-remote-loading-skeleton, D1). */
  loading?: ReactNode;
  /** Nombre técnico del remote: el que figura en el registro de peticiones. */
  name: string;
  /** Nombre del área para quien usa la app («Catálogo»), no el técnico del remote. */
  label: string;
  load: Load;
}

/**
 * Área donde se monta un remote. Un fallo de descarga o de render queda aquí dentro:
 * el resto del shell sigue funcionando y el usuario puede reintentar.
 */
export function RemoteArea({ name, label, loading, load }: RemoteAreaProps) {
  const [area, setArea] = useState(() => ({ attempt: 0, Remote: remoteFor(name, load) }));
  const { attempt, Remote } = area;
  const section = useRef<HTMLElement>(null);

  const retry = () => {
    // El botón desaparece al reintentar: el foco pasa al área para no perderse en <body>.
    section.current?.focus();
    setArea({ attempt: attempt + 1, Remote: remoteFor(name, load, true) });
  };

  return (
    <section ref={section} tabIndex={-1} aria-label={label} className="remote-area">
      <RemoteBoundary key={attempt} name={name} label={label} onRetry={retry}>
        <Suspense fallback={<RemoteLoading label={label} loading={loading} />}>
          <MfeScope name={name}>
            <Remote />
          </MfeScope>
        </Suspense>
      </RemoteBoundary>
    </section>
  );
}

/**
 * Mientras llega el remote, y si no llega, el área tiene su propio título: el documento la
 * nombra y el foco de la navegación tiene dónde ir. Cuando el remote pinta el suyo, `ViewTitle`
 * le pasa el foco.
 */
function RemoteLoading({ label, loading }: { label: string; loading: ReactNode }) {
  useLoadingWhileMounted();
  return (
    loading ?? (
      <>
        <ViewTitle>{label}</ViewTitle>
        <p role="status" className="remote-area__status">
          Cargando {label}…
        </p>
      </>
    )
  );
}

interface BoundaryProps {
  name: string;
  label: string;
  onRetry: () => void;
  children: ReactNode;
}

class RemoteBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, { componentStack }: ErrorInfo) {
    onRemoteError?.(error, this.props.name, componentStack ?? undefined);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <ViewTitle>{this.props.label}</ViewTitle>
        <div role="alert" className="ic-alert ic-alert--danger">
          <p>No se ha podido cargar «{this.props.label}».</p>
          <button type="button" className="ic-button" onClick={this.props.onRetry}>
            Reintentar
          </button>
        </div>
      </>
    );
  }
}
