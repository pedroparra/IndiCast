import { BRAND } from './brand';
import { IcCover } from './elements/cover';
import { IcNetworkStatus } from './elements/network-status';
import { IcRelativeTime } from './elements/relative-time';
import { IcSearch } from './elements/search';
import { IcSortableTable } from './elements/sortable-table';

const ELEMENTS = {
  'ic-cover': IcCover,
  'ic-network-status': IcNetworkStatus,
  'ic-relative-time': IcRelativeTime,
  'ic-search': IcSearch,
  'ic-sortable-table': IcSortableTable,
} as const;

export type Tag = keyof typeof ELEMENTS;
export const TAGS = Object.keys(ELEMENTS) as Tag[];

/**
 * Registra los componentes (design.md, D4). Es idempotente: lo que ya está definido no se
 * toca, así que llamarla dos veces, o desde dos sitios, no falla. Deja en `globalThis` la
 * marca del design system (`BRAND`).
 */
export function defineElements(registry: CustomElementRegistry = customElements): void {
  for (const [tag, element] of Object.entries(ELEMENTS)) {
    if (!registry.get(tag)) registry.define(tag, element);
  }
  Reflect.set(globalThis, BRAND, true);
}
