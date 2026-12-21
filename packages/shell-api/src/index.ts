/**
 * Contrato entre el shell y los microfrontends. Se comparte como singleton de Module
 * Federation: shell y remotes ven la misma instancia y, por tanto, los mismos contextos.
 * Los cambios deben ser aditivos para que cada remote se despliegue por su lado.
 */
export type { DataError, Query, QueryState } from '@indicast/data';
export { DataContext, MfeScope, useQuery, type QueryResult } from './data';
export { PredictionContext, useAnticipate, useFrequent, type Prediction } from './prediction';
export { PlayerContext, useEpisodePlayer, type Playback, type Player, type Track } from './player';
export {
  focusViewTitle,
  Link,
  navigate,
  onNavigate,
  RouteContext,
  useRoute,
  ViewTitle,
  type LinkProps,
  type NavigationListener,
  type Route,
  type Snapshot,
} from './router';
export { ShellContext, useShell, type NetworkMode, type NetworkSimulation, type ShellInfo } from './shell';
