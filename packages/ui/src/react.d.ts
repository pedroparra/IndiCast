/**
 * Tipos de JSX para usar el design system desde React 19 sin adaptadores.
 * Actívalos en el tsconfig del consumidor: `"types": ["@indicast/ui/react"]`.
 *
 * React 19 pasa a los custom elements como atributos las props que no son propiedades
 * del elemento, y conecta `on<evento>` como listener del evento con ese nombre.
 */
import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type { ScanDetail, SortDetail } from './index';

type Base = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'ic-search': Base & {
        'scan-min-length'?: number | string;
        'scan-max-interval'?: number | string;
        'onic-scan'?: (event: CustomEvent<ScanDetail>) => void;
      };
      'ic-sortable-table': Base & { 'onic-sort'?: (event: CustomEvent<SortDetail>) => void };
      'ic-cover': Base & { label: string };
      'ic-relative-time': Base & { datetime: string };
      'ic-network-status': Base & {
        'online-label'?: string;
        'offline-label'?: string;
        simulated?: 'slow' | 'offline' | undefined;
        'slow-label'?: string;
        'simulated-offline-label'?: string;
      };
    }
  }
}
