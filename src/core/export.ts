/*
 * Export des fertigen Bauplans als Datei für WorldEdit (.schem), Litematica (.litematic)
 * und den Strukturblock von Minecraft (.nbt). Alle drei sind gzip-komprimiertes NBT.
 */

import { fullId } from './blockinfo';
import { parseState } from './blockstate';
import { gzip } from './gzip';
import { LongArray, tag, writeNBT, type T } from './nbt';
import type { BuildResult } from './types';

export type ExportFormat = 'schem' | 'litematic' | 'nbt';

export interface ExportMeta {
  name: string;
  author?: string;
  /** Minecraft-Datenversion der Blocknamen. Standard: 1.20.1 */
  dataVersion?: number;
}

/** Minecraft 1.20.1: von WorldEdit, Litematica und neueren Versionen gelesen und bei Bedarf hochgerechnet */
export const DEFAULT_DATA_VERSION = 3465;
/** Strukturblöcke laden in Vanilla höchstens 48 Blöcke je Richtung */
export const STRUCTURE_BLOCK_LIMIT = 48;

const AIR = 'minecraft:air';

/** Palette mit Luft an Stelle 0 und vollständigen Namen */
const palette = (R: BuildResult) => [AIR, ...R.pal.slice(1).map(id => fullId(id!))];

function stateTag(id: string): T {
  const { name, props } = parseState(id);
  const entries = Object.entries(props);
  return tag.compound(entries.length
    ? { Name: tag.string(name), Properties: tag.compound(Object.fromEntries(entries.map(([k, v]) => [k, tag.string(v)]))) }
    : { Name: tag.string(name) });
}

/** WorldEdit / Sponge-Schematic Version 2. Beim Einfügen liegt die Nordwest-Ecke wie bei den Befehlen bei ~1 ~ ~1. */
export function schemNBT(R: BuildResult, meta: ExportMeta): Uint8Array {
  const { W, H, D, grid } = R, pal = palette(R);
  // Sponge: Index = x + z·Breite + y·Breite·Länge, genau wie unser Raster
  const bytes: number[] = [];
  for (let i = 0; i < grid.length; i++) {
    let v = grid[i];
    while (v >= 0x80) { bytes.push((v & 0x7f) | 0x80); v >>>= 7; }
    bytes.push(v);
  }
  return writeNBT('Schematic', {
    Version: tag.int(2),
    DataVersion: tag.int(meta.dataVersion ?? DEFAULT_DATA_VERSION),
    Width: tag.short(W), Height: tag.short(H), Length: tag.short(D),
    Offset: tag.intArray([0, 0, 0]),
    Metadata: tag.compound({
      Name: tag.string(meta.name), Author: tag.string(meta.author ?? 'Würfelwerk'), Date: tag.long(BigInt(Date.now())),
      WEOffsetX: tag.int(1), WEOffsetY: tag.int(0), WEOffsetZ: tag.int(1),
    }),
    PaletteMax: tag.int(pal.length),
    Palette: tag.compound(Object.fromEntries(pal.map((s, i) => [s, tag.int(i)]))),
    BlockData: tag.byteArray(new Uint8Array(bytes)),
    BlockEntities: tag.list('compound', []),
  });
}

/** Litematica: eine Region, Blöcke bitgepackt über Long-Grenzen hinweg */
export function litematicNBT(R: BuildResult, meta: ExportMeta): Uint8Array {
  const { W, H, D, grid, total } = R, pal = palette(R);
  const bits = Math.max(2, 32 - Math.clz32(pal.length - 1));
  const words = new Uint32Array(Math.ceil(grid.length * bits / 64) * 2);
  for (let n = 0; n < grid.length; n++) {
    const v = grid[n];
    if (!v) continue;
    const bit = n * bits, w = bit >>> 5, off = bit & 31;
    words[w] |= v << off;
    if (off + bits > 32) words[w + 1] |= v >>> (32 - off);
  }
  const now = BigInt(Date.now()), vec = (x: number, y: number, z: number) => tag.compound({ x: tag.int(x), y: tag.int(y), z: tag.int(z) });
  return writeNBT('', {
    Version: tag.int(6),
    MinecraftDataVersion: tag.int(meta.dataVersion ?? DEFAULT_DATA_VERSION),
    Metadata: tag.compound({
      Name: tag.string(meta.name), Author: tag.string(meta.author ?? 'Würfelwerk'), Description: tag.string('Erstellt mit Würfelwerk'),
      RegionCount: tag.int(1), TotalBlocks: tag.int(total), TotalVolume: tag.int(W * H * D),
      EnclosingSize: vec(W, H, D), TimeCreated: tag.long(now), TimeModified: tag.long(now),
    }),
    Regions: tag.compound({
      [meta.name]: tag.compound({
        Position: vec(0, 0, 0), Size: vec(W, H, D),
        BlockStatePalette: tag.list('compound', pal.map(stateTag)),
        BlockStates: tag.longArray(new LongArray(words)),
        TileEntities: tag.list('compound', []), Entities: tag.list('compound', []),
        PendingBlockTicks: tag.list('compound', []), PendingFluidTicks: tag.list('compound', []),
      }),
    }),
  });
}

/**
 * Strukturblock-Datei. Leere Felder werden nicht gespeichert: beim Laden bleibt dort stehen, was schon da ist.
 * Laden mit einem Strukturblock (bis 48 Blöcke je Richtung) oder mit /place template.
 */
export function structureNBT(R: BuildResult, meta: ExportMeta): Uint8Array {
  const { W, H, D, grid } = R, pal = R.pal.slice(1).map(id => fullId(id!));
  const blocks: T[] = [];
  for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const v = grid[(y * D + z) * W + x];
    if (v) blocks.push(tag.compound({ pos: tag.list('int', [tag.int(x), tag.int(y), tag.int(z)]), state: tag.int(v - 1) }));
  }
  return writeNBT('', {
    DataVersion: tag.int(meta.dataVersion ?? DEFAULT_DATA_VERSION),
    size: tag.list('int', [tag.int(W), tag.int(H), tag.int(D)]),
    palette: tag.list('compound', pal.map(stateTag)),
    blocks: tag.list('compound', blocks),
    entities: tag.list('compound', []),
  });
}

const WRITERS = { schem: schemNBT, litematic: litematicNBT, nbt: structureNBT } as const;

/** Fertige, gzip-komprimierte Datei */
export async function exportFile(R: BuildResult, format: ExportFormat, meta: ExportMeta): Promise<Uint8Array> {
  return gzip(WRITERS[format](R, meta));
}

/** Dateiname ohne Sonderzeichen: „Kleines Haus“ → „kleines_haus“ */
export function fileSlug(name: string): string {
  const s = name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  return s || 'bauwerk';
}
