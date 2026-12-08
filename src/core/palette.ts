/*
 * Eigene Block-Palette wie in Malprogrammen (GIMP, MagicaVoxel): eine geordnete Liste von Blöcken, die man oft braucht.
 * Hier nur die reine Listenlogik; Speichern und Oberfläche liegen in lib/palette.svelte.ts.
 */
import { isBlock } from './blocks';

export const MAX_PALETTE = 64;

/** Startpalette für den ersten Besuch: Bausteine, Holz und ein paar kräftige Farben */
export const DEFAULT_PALETTE = [
  'stone_bricks', 'cobblestone', 'smooth_stone', 'bricks', 'oak_planks', 'spruce_planks', 'dark_oak_planks', 'quartz_block',
  'white_concrete', 'gray_concrete', 'black_concrete', 'red_concrete', 'yellow_concrete', 'blue_concrete', 'green_concrete', 'gold_block',
].filter(isBlock);

/** Block-IDs wie im Pinselspeicher, auch mit Zustand (z. B. aus importierten Bauwerken per Pipette aufgenommen) */
const ID = /^[a-z0-9_.:-]+(\[[a-z0-9_=,.:-]*\])?$/;
export const isPaletteId = (v: unknown): v is string => typeof v === 'string' && v.length <= 120 && ID.test(v);

/** Gespeicherte Palette prüfen: nur gültige IDs, keine doppelten, höchstens MAX_PALETTE */
export function cleanPalette(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return [...new Set(raw.filter(isPaletteId))].slice(0, MAX_PALETTE);
}

/** Blöcke hinten anhängen, die noch fehlen */
export function addToList(list: string[], ids: string[]): string[] {
  const out = [...list];
  for (const id of ids) if (isPaletteId(id) && !out.includes(id) && out.length < MAX_PALETTE) out.push(id);
  return out;
}

export const removeFromList = (list: string[], id: string) => list.filter(x => x !== id);

export const toggleInList = (list: string[], id: string) =>
  list.includes(id) ? removeFromList(list, id) : addToList(list, [id]);

/** Block an Stelle `to` setzen (verschieben oder neu einfügen); `to` zählt in der Liste vor dem Verschieben */
export function moveInList(list: string[], id: string, to: number): string[] {
  if (!isPaletteId(id)) return list;
  const from = list.indexOf(id);
  if (from < 0 && list.length >= MAX_PALETTE) return list;
  const out = list.filter(x => x !== id);
  const at = Math.max(0, Math.min(out.length, from >= 0 && from < to ? to - 1 : to));
  out.splice(at, 0, id);
  return out;
}

/** Nächster (d = 1) oder vorheriger (d = −1) Block der Palette, ringsum; ohne Treffer der erste bzw. letzte */
export function stepInList(list: string[], cur: string, d: 1 | -1): string | null {
  if (!list.length) return null;
  const i = list.indexOf(cur);
  if (i < 0) return d > 0 ? list[0] : list[list.length - 1];
  return list[(i + d + list.length) % list.length];
}
