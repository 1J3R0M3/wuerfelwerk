/*
 * Bauwerke aus Figuren und aus anderen Bauwerken: einmal in Blöcke umrechnen und als festes Raster behalten.
 * Ein Bauwerk merkt sich dabei zu jedem Block den Teil der Figur (Kopf, Fell, Augen …), damit man beim Bauen
 * die Materialien auch „nach Teilen“ tauschen kann.
 */

import { applyEdits, type Edits } from './brush';
import { buildInput, defaultSettings } from './settings';
import type { BuildResult, BuildSettings, FigureDef, PartMap, StructureDef, StructureOrigin, Subject } from './types';
import { buildStatue } from './voxelize';

/** Einstellungen, mit denen ein Bauwerk festgehalten wird: nach Norden, ohne Sockel, massiv, ohne Tausch */
export const neutralInput = (def: Subject, st: BuildSettings = buildInput(defaultSettings(def))): BuildSettings =>
  ({ ...st, animal: def.id, facing: 'N', pedestal: false, hollow: false, swaps: {}, swapBy: 'block', partSwaps: {} });

/**
 * Teile nach Änderungen von Hand: ein Feld behält seinen Teil, wenn dort noch derselbe Block steht.
 * Neue oder übermalte Blöcke gehören zu keinem Teil (und werden beim Tausch „nach Teilen“ nicht verändert).
 */
export function remapParts(base: BuildResult, R: BuildResult, src: PartMap): PartMap {
  const data = new Uint8Array(R.W * R.H * R.D);
  const dx = base.origin[0] - R.origin[0], dz = base.origin[2] - R.origin[2];
  for (let y = 0; y < R.H; y++) for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++) {
    const n = (y * R.D + z) * R.W + x, v = R.grid[n];
    if (!v) continue;
    const bx = x + dx, bz = z + dz;
    if (y >= base.H || bx < 0 || bz < 0 || bx >= base.W || bz >= base.D) continue;
    const bn = (y * base.D + bz) * base.W + bx, bv = base.grid[bn];
    if (bv && base.pal[bv] === R.pal[v]) data[n] = src.data[bn];
  }
  return { names: [...src.names], data };
}

/** Figur in den Einstellungen st festhalten, Änderungen von Hand (Figur-Koordinaten) obendrauf */
export function bakeFigure(def: FigureDef, st: BuildSettings, edits: Edits = {}): { R: BuildResult; parts: PartMap } {
  const base = buildStatue(def, neutralInput(def, st), { parts: true });
  const R = applyEdits(base, edits, 'N');
  return { R, parts: R === base ? base.parts! : remapParts(base, R, base.parts!) };
}

/** Bauwerk samt Änderungen von Hand als neues, festes Raster (Klonen) */
export function bakeStructure(def: StructureDef, edits: Edits = {}): { R: BuildResult; parts?: PartMap } {
  const base = buildStatue(def, neutralInput(def), { parts: !!def.parts });
  const R = applyEdits(base, edits, 'N');
  if (!def.parts || !base.parts) return { R };
  return { R, parts: R === base ? base.parts : remapParts(base, R, base.parts) };
}

export interface StructureMeta { id: string; name: string; fileName: string; bytes: Uint8Array; origin?: StructureOrigin }

/** Gebautes Raster als Bauwerk; bytes ist die gespeicherte Datei (.schem) */
export function structureFromBuild(R: BuildResult, parts: PartMap | undefined, meta: StructureMeta): StructureDef {
  const fits = !parts || parts.data.length === R.W * R.H * R.D;
  return {
    kind: 'structure', format: 'schem', id: meta.id, name: meta.name, fileName: meta.fileName, bytes: meta.bytes,
    W: R.W, H: R.H, D: R.D, palette: R.pal.map(p => p ?? ''), data: R.grid.slice(), blockCount: R.total, warnings: [],
    ...(parts && fits ? { parts } : {}), ...(meta.origin ? { origin: meta.origin } : {}),
  };
}

/** Freier Name: „Katze“, „Katze 2“, „Katze 3“ … */
export function freeName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken), base = name.trim().slice(0, 56) || 'Bauwerk';
  if (!used.has(base)) return base;
  for (let k = 2; ; k++) if (!used.has(`${base} ${k}`)) return `${base} ${k}`;
}
