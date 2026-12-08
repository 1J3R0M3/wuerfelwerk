/* Gemeinsames für alle Importformate: Raster mit Blockzuständen, Grenzen, Zuschneiden */

import type { Compound, NbtValue } from '../nbt';

export type ImportFormat = 'schem' | 'litematic' | 'nbt' | 'vox' | 'own';

export const FORMAT_LABEL: Record<ImportFormat, string> = {
  schem: 'WorldEdit (.schem)', litematic: 'Litematica (.litematic)', nbt: 'Strukturblock (.nbt)', vox: 'MagicaVoxel (.vox)', own: 'Eigenbau',
};

/** Ergebnis eines Imports: Blockraster in Minecraft-Koordinaten (x Osten, y oben, z Süden) */
export interface Imported {
  format: ImportFormat;
  name: string;
  author?: string;
  W: number;
  H: number;
  D: number;
  /** Blockzustände ohne „minecraft:“, Index 0 = leer */
  palette: string[];
  /** Palettenindex je Feld, Index = (y * D + z) * W + x */
  data: Uint16Array;
  blockCount: number;
  warnings: string[];
  /** Minecraft-Datenversion aus der Datei, falls angegeben */
  dataVersion?: number;
}

export const LIMITS = { side: 1024, volume: 16_000_000, blocks: 400_000 } as const;

export class ImportError extends Error {}

const EMPTY = new Set(['air', 'cave_air', 'void_air', 'structure_void']);

/** „minecraft:oak_stairs[facing=north]“ → „oak_stairs[facing=north]“; leer für Luft */
export function normState(s: string): string {
  const t = s.trim().replace(/^minecraft:/, '');
  const base = t.split('[')[0];
  return EMPTY.has(base) ? '' : t;
}

/** Blockzustand aus Name und Eigenschaften, wie sie in Strukturdateien und Litematica stehen */
export function stateFrom(entry: NbtValue): string {
  if (!isCompound(entry) || typeof entry.Name !== 'string') throw new ImportError('Palette-Eintrag ohne Name');
  const props = isCompound(entry.Properties) ? Object.entries(entry.Properties).filter(([, v]) => typeof v === 'string') : [];
  return normState(props.length ? `${entry.Name}[${props.map(([k, v]) => `${k}=${v}`).join(',')}]` : entry.Name);
}

export const isCompound = (v: unknown): v is Compound =>
  !!v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) && v.constructor === Object;

export const num = (v: unknown): number | undefined => typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : undefined;

export function checkSize(W: number, H: number, D: number) {
  if (!(W > 0 && H > 0 && D > 0)) throw new ImportError('Die Datei enthält kein Bauwerk (Größe 0)');
  if (W > LIMITS.side || H > LIMITS.side || D > LIMITS.side || W * H * D > LIMITS.volume)
    throw new ImportError(`Das Bauwerk ist zu groß (${W} × ${H} × ${D}). Erlaubt sind höchstens ${LIMITS.side} Blöcke je Seite und ${LIMITS.volume.toLocaleString('de-DE')} Felder.`);
}

/** Sammelt Blöcke und schneidet am Ende leere Ränder ab */
export class GridBuilder {
  readonly data: Uint16Array;
  readonly palette: string[] = [''];
  private index = new Map<string, number>([['', 0]]);

  constructor(readonly W: number, readonly H: number, readonly D: number) {
    checkSize(W, H, D);
    this.data = new Uint16Array(W * H * D);
  }

  /** Palettenindex für einen (schon normalisierten) Zustand */
  id(state: string): number {
    let i = this.index.get(state);
    if (i === undefined) {
      if (this.palette.length >= 65535) throw new ImportError('Zu viele verschiedene Blöcke');
      i = this.palette.length;
      this.palette.push(state);
      this.index.set(state, i);
    }
    return i;
  }

  set(x: number, y: number, z: number, p: number) {
    if (x < 0 || y < 0 || z < 0 || x >= this.W || y >= this.H || z >= this.D) return;
    this.data[(y * this.D + z) * this.W + x] = p;
  }

  finish(format: ImportFormat, name: string, author: string | undefined, warnings: string[]): Imported {
    const { W, H, D, data } = this;
    let x0 = W, y0 = H, z0 = D, x1 = -1, y1 = -1, z1 = -1, n = 0;
    for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (!data[(y * D + z) * W + x]) continue;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    if (!n) throw new ImportError('Die Datei enthält nur Luft');
    if (n > LIMITS.blocks) throw new ImportError(`Das Bauwerk hat ${n.toLocaleString('de-DE')} Blöcke. Mehr als ${LIMITS.blocks.toLocaleString('de-DE')} kann die Vorschau nicht flüssig zeigen.`);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, d = z1 - z0 + 1, out = new Uint16Array(w * h * d);
    for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++)
      out[(y * d + z) * w + x] = data[((y + y0) * D + z + z0) * W + x + x0];
    // nur benutzte Paletteneinträge behalten
    const used = new Uint8Array(this.palette.length);
    for (const v of out) used[v] = 1;
    const remap = new Uint16Array(this.palette.length), pal = [''];
    for (let i = 1; i < this.palette.length; i++) if (used[i]) { remap[i] = pal.length; pal.push(this.palette[i]); }
    for (let i = 0; i < out.length; i++) out[i] = remap[out[i]];
    return { format, name: name.trim().slice(0, 60) || 'Bauwerk', author: author?.trim().slice(0, 80) || undefined, W: w, H: h, D: d, palette: pal, data: out, blockCount: n, warnings };
  }
}
