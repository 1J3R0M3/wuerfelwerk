/* Hilfen für den Ebenenplan: Spielkoordinaten, Vergleich mit der Ebene darunter, Schlüssel für abgehakte Reihen */

import type { BuildResult } from './types';

/** Standort des Spielers (F3-Zeile „Block:“), von dem aus auch Befehle und Schematic bauen */
export type Pos = [x: number, y: number, z: number];

/**
 * Liest drei ganze Zahlen aus einem Text wie „120 64 -38“, „x=120, y=64, z=-38“ oder der ganzen F3-Zeile
 * „Block: 120 64 -38 [8 0 10]“ (die Klammer enthält Chunk-Koordinaten und zählt nicht).
 * Weniger oder mehr als drei Zahlen ergeben null.
 */
export function parsePos(text: string): Pos | null {
  const nums = text.replace(/\[[^\]]*\]/g, ' ').replace(/[−–]/g, '-').match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length !== 3) return null;
  const p = nums.map(n => Math.floor(Number(n)));
  if (p.some(v => !Number.isFinite(v) || Math.abs(v) > 30_000_000)) return null;
  return p as Pos;
}

/** Spielkoordinaten eines Feldes. Die Nordwest-Ecke von Ebene 1 liegt wie bei den Befehlen bei ~1 ~ ~1. */
export const worldX = (p: Pos, x: number) => p[0] + 1 + x;
export const worldY = (p: Pos, layer: number) => p[1] + layer;
export const worldZ = (p: Pos, z: number) => p[2] + 1 + z;

/**
 * Ursprung der Schematic-Platzierung (Litematica „Origin“): die untere Nordwest-Ecke des Bauwerks.
 * Litematica legt den Ursprung beim Laden auf den Standort selbst; erst dieser Wert passt zu Befehlen und Ebenenplan.
 */
export const schematicOrigin = (p: Pos): Pos => [worldX(p, 0), worldY(p, 0), worldZ(p, 0)];

/** Minuszeichen statt Bindestrich, damit negative Zahlen gut lesbar sind */
export const fmtCoord = (v: number) => v < 0 ? '−' + -v : String(v);

/** Wie die Felder einer Ebene zur Ebene darunter stehen */
export interface LayerDiff {
  /** Block steht auf einem gleichen Block */
  same: number;
  /** neuer oder anderer Block als darunter */
  fresh: number;
  /** Block ohne Block darunter: braucht Stütze oder seitlichen Anbau */
  floating: number;
}

/** Feldart: 0 leer, 1 wie darunter, 2 neu, 3 neu und ohne Block darunter */
export function cellKind(R: BuildResult, layer: number, x: number, z: number): 0 | 1 | 2 | 3 {
  const { W, D, grid, pal } = R, v = grid[(layer * D + z) * W + x];
  if (!v) return 0;
  if (layer === 0) return 2;
  const u = grid[((layer - 1) * D + z) * W + x];
  if (!u) return 3;
  return pal[u] === pal[v] ? 1 : 2;
}

export function layerDiff(R: BuildResult, layer: number): LayerDiff {
  const d: LayerDiff = { same: 0, fresh: 0, floating: 0 };
  for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++) {
    const k = cellKind(R, layer, x, z);
    if (k === 1) d.same++;
    else if (k === 2) d.fresh++;
    else if (k === 3) { d.fresh++; d.floating++; }
  }
  return d;
}

/* FNV-1a, 32 Bit */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/**
 * Schlüssel jeder Reihe (Nord nach Süd) jeder Ebene, leer für Reihen ohne Blöcke.
 * Der Schlüssel hängt vom Inhalt der Reihe ab: Ändert sich die Figur, verlieren nur geänderte Reihen ihren Haken.
 */
export function rowKeys(R: BuildResult): string[][] {
  const { W, H, D, grid, pal } = R, out: string[][] = [];
  for (let y = 0; y < H; y++) {
    const rows: string[] = [];
    for (let z = 0; z < D; z++) {
      let s = '', any = false;
      for (let x = 0; x < W; x++) {
        const v = grid[(y * D + z) * W + x];
        if (v) any = true;
        s += (v ? pal[v] : '') + '|';
      }
      rows.push(any ? `${y}.${z}.${W}.${hash(s)}` : '');
    }
    out.push(rows);
  }
  return out;
}

/** Stand einer Ebene: Reihen mit Blöcken und davon abgehakte */
export function layerProgress(keys: string[], done: ReadonlySet<string>) {
  let rows = 0, checked = 0;
  for (const k of keys) if (k) { rows++; if (done.has(k)) checked++; }
  return { rows, checked, complete: checked === rows };
}

/**
 * Ebene beim Öffnen eines Bauplans: die dort zuletzt angesehene, sonst die erste über dem Sockel.
 * Immer innerhalb des Rasters, auch wenn das Bauwerk inzwischen kleiner ist.
 */
export function startLayer(saved: number | undefined, H: number, pedH: number): number {
  const v = saved !== undefined && Number.isInteger(saved) ? saved : pedH;
  return Math.max(0, Math.min(H - 1, v));
}

/** Gespeicherte Ebenen je Bauplan aus dem Browser-Speicher lesen; Unbrauchbares fällt weg */
export function readLayers(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) if (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 4096) out[id] = v as number;
  return out;
}
