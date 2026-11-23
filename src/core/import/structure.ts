/*
 * Strukturblock-Datei (.nbt) aus Vanilla-Minecraft.
 * size = [x, y, z], palette (oder palettes: Varianten, die erste zählt), blocks = [{pos: [x, y, z], state}].
 */

import type { Compound } from '../nbt';
import { GridBuilder, ImportError, isCompound, num, stateFrom, type Imported } from './common';

export const looksLikeStructure = (root: Compound) => Array.isArray(root.size) && Array.isArray(root.blocks);

export function parseStructure(root: Compound, fallbackName: string): Imported {
  const size = (root.size as unknown[]).map(num);
  if (size.length !== 3 || size.some(v => v === undefined)) throw new ImportError('Ungültige Größenangabe');
  const [W, H, D] = size as number[];
  const warnings: string[] = [];
  let palette = root.palette;
  if (!Array.isArray(palette) && Array.isArray(root.palettes) && Array.isArray(root.palettes[0])) {
    palette = root.palettes[0];
    if (root.palettes.length > 1) warnings.push('Die Datei hat mehrere Blockvarianten, die erste wird gezeigt.');
  }
  if (!Array.isArray(palette)) throw new ImportError('In der .nbt-Datei fehlt die Palette');

  const g = new GridBuilder(W, H, D);
  const map = palette.map(e => g.id(stateFrom(e)));
  let withNbt = 0;
  for (const b of root.blocks as unknown[]) {
    if (!isCompound(b) || !Array.isArray(b.pos)) throw new ImportError('Ungültiger Block-Eintrag');
    const [x, y, z] = b.pos.map(v => num(v) ?? -1), s = num(b.state);
    if (s === undefined || map[s] === undefined) throw new ImportError(`Block verweist auf Paletteneintrag ${s}, den es nicht gibt`);
    if (b.nbt !== undefined) withNbt++;
    g.set(x, y, z, map[s]);
  }
  if (withNbt) warnings.push('Inhalte von Kisten, Schildern usw. werden nicht übernommen.');
  if (Array.isArray(root.entities) && root.entities.length) warnings.push('Tiere und andere Objekte (Entities) werden nicht übernommen.');
  return { ...g.finish('nbt', fallbackName, undefined, warnings), dataVersion: num(root.DataVersion) };
}
