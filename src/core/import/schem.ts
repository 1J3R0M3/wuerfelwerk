/*
 * WorldEdit / Sponge-Schematic (.schem), Versionen 1 bis 3.
 * Blöcke liegen als Varints in BlockData (v1/v2) bzw. Blocks.Data (v3), Index = x + z·Breite + y·Breite·Länge.
 */

import type { Compound } from '../nbt';
import { GridBuilder, ImportError, isCompound, normState, num, type Imported } from './common';

export const looksLikeSchem = (root: Compound) =>
  isCompound(root.Schematic) || ('Width' in root && ('BlockData' in root || 'Palette' in root));

export function parseSchem(root: Compound, fallbackName: string): Imported {
  const s = isCompound(root.Schematic) ? root.Schematic : root;
  const version = num(s.Version) ?? 1;
  const W = (num(s.Width) ?? 0) & 0xffff, H = (num(s.Height) ?? 0) & 0xffff, D = (num(s.Length) ?? 0) & 0xffff;
  const blocks = isCompound(s.Blocks) ? s.Blocks : null;
  const palette = version >= 3 ? blocks?.Palette : s.Palette;
  const data = version >= 3 ? blocks?.Data : s.BlockData;
  if (!isCompound(palette) || !(data instanceof Int8Array)) throw new ImportError('In der .schem-Datei fehlen Palette oder Blockdaten');

  const g = new GridBuilder(W, H, D);
  const map: number[] = [];
  for (const [state, idx] of Object.entries(palette)) {
    const i = num(idx);
    if (i === undefined || i < 0 || i > 1 << 20) throw new ImportError('Ungültige Palette');
    map[i] = g.id(normState(state));
  }

  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.length), total = W * H * D, WD = W * D;
  let p = 0;
  for (let n = 0; n < total; n++) {
    let v = 0, shift = 0, b: number;
    do {
      if (p >= bytes.length) throw new ImportError('Blockdaten sind zu kurz');
      b = bytes[p++];
      v |= (b & 0x7f) << shift;
      shift += 7;
      if (shift > 28) throw new ImportError('Ungültige Blockdaten');
    } while (b & 0x80);
    const id = map[v];
    if (id === undefined) throw new ImportError(`Blockdaten verweisen auf Paletteneintrag ${v}, den es nicht gibt`);
    if (!id) continue;
    const x = n % W, z = Math.floor(n / W) % D, y = Math.floor(n / WD);
    g.set(x, y, z, id);
  }

  const meta = isCompound(s.Metadata) ? s.Metadata : {};
  const warnings: string[] = [];
  const entities = version >= 3 ? blocks?.BlockEntities : (s.BlockEntities ?? s.TileEntities);
  if (Array.isArray(entities) && entities.length) warnings.push('Inhalte von Kisten, Schildern usw. werden nicht übernommen.');
  const out = g.finish('schem', typeof meta.Name === 'string' ? meta.Name : fallbackName, typeof meta.Author === 'string' ? meta.Author : undefined, warnings);
  return { ...out, dataVersion: num(s.DataVersion) };
}
