/**
 * JavaScript descargado por cada pieza, leído de Resource Timing (add-insight-pages, D5).
 * El origen de cada remote sale de `remotes.config.js`; los chunks `lazy-*` van aparte.
 */

/** Lo que se usa de una entrada `PerformanceResourceTiming`. */
export interface ScriptEntry {
  readonly name: string;
  readonly transferSize: number;
  readonly encodedBodySize: number;
}

export interface Piece {
  readonly name: string;
  readonly files: number;
  /** Bytes del código tal como viajan (comprimidos si el servidor comprime). */
  readonly encoded: number;
  /** Bytes que llegaron por la red: cero si el archivo vino de la caché. */
  readonly transferred: number;
  /** Archivos de otro origen cuyo tamaño no da el navegador (sin `Timing-Allow-Origin`). */
  readonly hidden: number;
}

const LAZY = /\/(lazy-[a-z-]+)(?:\.[0-9a-f]+)?\.js$/;

export function scriptPieces(
  entries: readonly ScriptEntry[],
  remotes: Readonly<Record<string, string>>,
  shellOrigin: string,
): Piece[] {
  const owners = new Map(
    Object.entries(remotes).map(([container, url]) => [new URL(url).origin, container.replaceAll('_', '-')]),
  );
  const pieces = new Map<string, { files: number; encoded: number; transferred: number; hidden: number }>();
  for (const entry of entries) {
    const url = new URL(entry.name);
    if (!url.pathname.endsWith('.js')) continue;
    const owner = owners.get(url.origin) ?? (url.origin === shellOrigin ? 'shell' : undefined);
    if (!owner) continue;
    const lazy = LAZY.exec(url.pathname)?.[1];
    const name = lazy ? `${owner} · ${lazy}` : owner;
    const piece = pieces.get(name) ?? { files: 0, encoded: 0, transferred: 0, hidden: 0 };
    piece.files++;
    piece.encoded += entry.encodedBodySize;
    piece.transferred += entry.transferSize;
    if (entry.encodedBodySize === 0) piece.hidden++;
    pieces.set(name, piece);
  }
  return [...pieces].map(([name, piece]) => ({ name, ...piece }));
}
