/*
 * Litematica (.litematic). Mehrere Regionen werden zu einem Bauwerk zusammengesetzt.
 * Blöcke sind bitgepackt in einem Long-Array, Werte dürfen über Long-Grenzen reichen.
 * Bits je Block = max(2, ceil(log2(Palettengröße))), Index = (y · Tiefe + z) · Breite + x.
 */

import { LongArray, type Compound } from '../nbt';
import { GridBuilder, ImportError, isCompound, num, stateFrom, type Imported } from './common';

export const looksLikeLitematic = (root: Compound) => isCompound(root.Regions);

interface Region { x0: number; y0: number; z0: number; sx: number; sy: number; sz: number; palette: string[]; states: LongArray }

const vec = (v: unknown) => {
  if (!isCompound(v)) throw new ImportError('Region ohne Position oder Größe');
  return [num(v.x) ?? 0, num(v.y) ?? 0, num(v.z) ?? 0];
};

export function parseLitematic(root: Compound, fallbackName: string): Imported {
  const regions: Region[] = [];
  for (const [rname, r] of Object.entries(root.Regions as Compound)) {
    if (!isCompound(r)) continue;
    const [px, py, pz] = vec(r.Position), [sx, sy, sz] = vec(r.Size);
    if (!(r.BlockStates instanceof LongArray) || !Array.isArray(r.BlockStatePalette))
      throw new ImportError(`Region „${rname}“ hat keine Blockdaten`);
    // negative Größe: die Region reicht von der Position aus in die andere Richtung
    const lo = (p: number, s: number) => p + (s < 0 ? s + 1 : 0);
    regions.push({
      x0: lo(px, sx), y0: lo(py, sy), z0: lo(pz, sz), sx: Math.abs(sx), sy: Math.abs(sy), sz: Math.abs(sz),
      palette: r.BlockStatePalette.map(stateFrom), states: r.BlockStates,
    });
  }
  if (!regions.length) throw new ImportError('Die .litematic-Datei enthält keine Region');

  const minX = Math.min(...regions.map(r => r.x0)), minY = Math.min(...regions.map(r => r.y0)), minZ = Math.min(...regions.map(r => r.z0));
  const W = Math.max(...regions.map(r => r.x0 + r.sx)) - minX, H = Math.max(...regions.map(r => r.y0 + r.sy)) - minY, D = Math.max(...regions.map(r => r.z0 + r.sz)) - minZ;
  const g = new GridBuilder(W, H, D);

  for (const r of regions) {
    const map = r.palette.map(s => g.id(s));
    const bits = Math.max(2, 32 - Math.clz32(r.palette.length - 1)), mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1;
    const w = r.states.words, total = r.sx * r.sy * r.sz;
    if (Math.ceil(total * bits / 64) > r.states.length) throw new ImportError('Blockdaten sind zu kurz');
    for (let n = 0; n < total; n++) {
      const bit = n * bits, word = bit >>> 5, off = bit & 31;
      let v = w[word] >>> off;
      if (off + bits > 32) v |= w[word + 1] << (32 - off);
      v = (v & mask) >>> 0;
      const id = map[v];
      if (id === undefined) throw new ImportError(`Blockdaten verweisen auf Paletteneintrag ${v}, den es nicht gibt`);
      if (!id) continue;
      const x = n % r.sx, z = Math.floor(n / r.sx) % r.sz, y = Math.floor(n / (r.sx * r.sz));
      g.set(r.x0 - minX + x, r.y0 - minY + y, r.z0 - minZ + z, id);
    }
  }

  const meta = isCompound(root.Metadata) ? root.Metadata : {};
  const warnings: string[] = [];
  if (regions.length > 1) warnings.push(`${regions.length} Regionen wurden zu einem Bauwerk zusammengesetzt.`);
  const out = g.finish('litematic', typeof meta.Name === 'string' ? meta.Name : fallbackName, typeof meta.Author === 'string' ? meta.Author : undefined, warnings);
  return { ...out, dataVersion: num(root.MinecraftDataVersion) };
}
