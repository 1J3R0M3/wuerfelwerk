/*
 * Block-Pinsel: einzelne Blöcke des fertigen Rasters setzen, übermalen oder entfernen.
 *
 * Änderungen werden in Figur-Koordinaten gespeichert (vor der Drehung, y = 0 ist die unterste Ebene der Figur,
 * der Sockel liegt darunter). So bleiben sie an ihrem Platz, wenn man Blickrichtung, Sockel, Hohlbau oder
 * Blöcke ändert. Größe, Breite, Länge und Optionen formen die Figur neu: dafür gibt es eigene Änderungen,
 * siehe shapeAt / shapeKey.
 */

import { rotateState } from './blockstate';
import type { BuildResult, BuildSettings, Facing, Settings, Subject } from './types';

export type V3 = [number, number, number];
/** „i,j,k“ → Block-ID (in Richtung Norden) oder null für „hier kein Block“ */
export type Edits = Record<string, string | null>;
/** Einstellungen, die die Form bestimmen; Änderungen gelten nur für genau diese */
export type ShapeAt = Partial<Pick<Settings, 'opts' | 'scale' | 'head' | 'meshH' | 'width' | 'length'>>;

const QUARTER: Record<Facing, number> = { N: 0, E: 1, S: 2, W: 3 };

/** Figur → Raster, wie in voxelize */
const ROT: Record<Facing, (i: number, k: number) => [number, number]> = {
  N: (i, k) => [i, k],
  S: (i, k) => [-i, -k],
  E: (i, k) => [-k, i],
  W: (i, k) => [k, -i],
};
/** Raster → Figur */
const UNROT: Record<Facing, (x: number, z: number) => [number, number]> = {
  N: (x, z) => [x, z],
  S: (x, z) => [-x, -z],
  E: (x, z) => [z, -x],
  W: (x, z) => [-z, x],
};

export function shapeAt(def: Subject, st: BuildSettings): ShapeAt {
  if (def.kind === 'structure') return {};
  const opts = Object.fromEntries(Object.keys(st.opts).sort().map(k => [k, st.opts[k]]));
  return def.kind === 'mesh'
    ? { opts, meshH: st.meshH, width: st.width, length: st.length }
    : { opts, scale: st.scale, head: st.head, width: st.width, length: st.length };
}

export const shapeKey = (at: ShapeAt) => JSON.stringify(at);

export const cellKey = (c: V3) => c.join(',');
export const parseCell = (k: string) => k.split(',').map(Number) as V3;

export function gridToFig(R: BuildResult, facing: Facing, [x, y, z]: V3): V3 {
  const [i, k] = UNROT[facing](x - R.origin[0], z - R.origin[2]);
  return [i + 0, y - R.origin[1], k + 0];
}

export function figToGrid(R: BuildResult, facing: Facing, [i, j, k]: V3): V3 {
  const [x, z] = ROT[facing](i, k);
  return [x + R.origin[0], j + R.origin[1], z + R.origin[2]];
}

export const inGrid = (R: BuildResult, [x, y, z]: V3) => x >= 0 && y >= 0 && z >= 0 && x < R.W && y < R.H && z < R.D;

/** Block an einer Rasterstelle, null außerhalb oder leer */
export function blockAt(R: BuildResult, c: V3): string | null {
  if (!inGrid(R, c)) return null;
  return R.pal[R.grid[(c[1] * R.D + c[2]) * R.W + c[0]]] ?? null;
}

/**
 * Wendet die Änderungen auf ein gebautes Raster an. Das Raster wächst, wenn Blöcke außerhalb dazukommen,
 * und schrumpft an den Seiten und oben, wenn dort alles entfernt wurde. Unter Ebene 0 wird nichts gesetzt.
 * Maße der Figur (statueH, …) und Körperteile bleiben wie gebaut: sie beschreiben die Einstellungen.
 */
export function applyEdits(R: BuildResult, edits: Edits, facing: Facing): BuildResult {
  const list = Object.entries(edits);
  if (!list.length) return R;
  const q = QUARTER[facing];
  const ops: [V3, string | null][] = [];
  let x0 = 0, y1 = R.H - 1, z0 = 0, x1 = R.W - 1, z1 = R.D - 1;
  for (const [k, id] of list) {
    const c = figToGrid(R, facing, parseCell(k));
    if (c[1] < 0 || c.some(v => !Number.isFinite(v))) continue;
    if (id === null) { if (inGrid(R, c)) ops.push([c, null]); continue; }
    ops.push([c, rotateState(id, q)]);
    if (c[0] < x0) x0 = c[0];
    if (c[0] > x1) x1 = c[0];
    if (c[1] > y1) y1 = c[1];
    if (c[2] < z0) z0 = c[2];
    if (c[2] > z1) z1 = c[2];
  }
  if (!ops.length) return R;

  // Platz für alles: altes Raster hineinkopieren, dann ändern
  let W = x1 - x0 + 1, H = y1 + 1, D = z1 - z0 + 1;
  const ids: (string | null)[] = new Array(W * H * D).fill(null);
  for (let y = 0; y < R.H; y++) for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++) {
    const v = R.grid[(y * R.D + z) * R.W + x];
    if (v) ids[(y * D + z - z0) * W + x - x0] = R.pal[v];
  }
  for (const [[x, y, z], id] of ops) ids[(y * D + z - z0) * W + x - x0] = id;

  // leere Ränder abschneiden (unten nie, damit der Boden bleibt)
  let mx = W, Mx = -1, mz = D, Mz = -1, My = -1;
  for (let y = 0, n = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++, n++) {
    if (!ids[n]) continue;
    if (x < mx) mx = x;
    if (x > Mx) Mx = x;
    if (z < mz) mz = z;
    if (z > Mz) Mz = z;
    My = y;
  }
  if (My < 0) { mx = Mx = mz = Mz = 0; My = 0; }
  const W2 = Mx - mx + 1, H2 = My + 1, D2 = Mz - mz + 1;
  const grid = new Uint16Array(W2 * H2 * D2), pal: (string | null)[] = [null], idx = new Map<string, number>(), counts: Record<string, number> = {};
  let total = 0;
  for (let y = 0; y < H2; y++) for (let z = 0; z < D2; z++) for (let x = 0; x < W2; x++) {
    const id = ids[(y * D + z + mz) * W + x + mx];
    if (!id) continue;
    let p = idx.get(id);
    if (p === undefined) { idx.set(id, p = pal.length); pal.push(id); }
    grid[(y * D2 + z) * W2 + x] = p;
    counts[id] = (counts[id] || 0) + 1;
    total++;
  }
  W = W2; H = H2; D = D2;
  return { ...R, W, H, D, grid, pal, counts, total, origin: [R.origin[0] - x0 - mx, R.origin[1], R.origin[2] - z0 - mz] };
}

/**
 * Setzt einen Block (id) oder entfernt ihn (null) an einer Stelle des angezeigten Rasters R.
 * Entspricht das Ergebnis wieder dem gebauten Raster base, verschwindet die Änderung.
 * Gibt neue Änderungen zurück oder dieselben, wenn sich nichts ändert.
 */
export function editCell(edits: Edits, base: BuildResult, R: BuildResult, facing: Facing, c: V3, id: string | null): Edits {
  if (c[1] < 0 || blockAt(R, c) === id) return edits;
  const fig = gridToFig(R, facing, c), k = cellKey(fig);
  const orig = blockAt(base, figToGrid(base, facing, fig));
  const next = { ...edits };
  if (orig === id) delete next[k];
  else next[k] = id === null ? null : rotateState(id, -QUARTER[facing]);
  return next;
}

/** Treffer eines Strahls im Raster: getroffener Block und die Fläche, durch die der Strahl eintrat */
export interface RayHit { cell: V3; normal: V3 }

/**
 * Erster Block entlang eines Strahls (Rasterkoordinaten, Block x reicht von x bis x+1).
 * maxY: Blöcke darüber zählen nicht (Ansicht „nur bis zur aktuellen Ebene“).
 */
export function raycast(R: BuildResult, o: V3, d: V3, maxY = R.H - 1): RayHit | null {
  const hi: V3 = [R.W, Math.min(R.H, maxY + 1), R.D];
  let t0 = -Infinity, t1 = Infinity, axis = 0;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < 0 || o[a] > hi[a]) return null; continue; }
    let ta = (0 - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) { t0 = ta; axis = a; }
    if (tb < t1) t1 = tb;
  }
  if (t0 > t1 || t1 < 0) return null;
  const t = Math.max(t0, 0);
  const cell = [0, 1, 2].map(a => Math.min(hi[a] - 1, Math.max(0, Math.floor(o[a] + d[a] * t + (a === axis ? Math.sign(d[a]) * 1e-9 : 0))))) as V3;
  const step = d.map(v => v > 0 ? 1 : v < 0 ? -1 : 0) as V3;
  const next = [0, 1, 2].map(a => step[a] ? ((cell[a] + (step[a] > 0 ? 1 : 0)) - o[a]) / d[a] : Infinity);
  const delta = [0, 1, 2].map(a => step[a] ? Math.abs(1 / d[a]) : Infinity);
  let normal: V3 = [0, 0, 0];
  normal[axis] = -step[axis] as number;
  for (let guard = 0; guard < R.W + R.H + R.D + 3; guard++) {
    if (blockAt(R, cell)) return { cell: [...cell], normal };
    const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
    cell[a] += step[a];
    if (cell[a] < 0 || cell[a] >= hi[a]) return null;
    next[a] += delta[a];
    normal = [0, 0, 0];
    normal[a] = -step[a];
  }
  return null;
}

/** Feld auf dem Boden (Ebene 0) unter dem Strahl, falls er von oben kommt */
export function groundCell(o: V3, d: V3): V3 | null {
  if (d[1] >= -1e-9) return null;
  const t = -o[1] / d[1];
  return [Math.floor(o[0] + d[0] * t), 0, Math.floor(o[2] + d[2] * t)];
}

/** Wie viele Änderungen setzen, übermalen oder entfernen */
export function countEdits(edits: Edits): number {
  return Object.keys(edits).length;
}

/**
 * Mehrere Stellen auf einmal ändern (Quader, Kugel, Linie, Spiegeln). Wie editCell, aber in einem Durchgang.
 * ops: Rasterstelle in R → Block oder null. Gibt dieselben Änderungen zurück, wenn sich nichts ändert.
 */
export function editCells(edits: Edits, base: BuildResult, R: BuildResult, facing: Facing, ops: readonly (readonly [V3, string | null])[]): Edits {
  let next: Edits | null = null;
  const back = -QUARTER[facing];
  for (const [c, id] of ops) {
    if (c[1] < 0 || blockAt(R, c) === id) continue;
    const fig = gridToFig(R, facing, c), k = cellKey(fig);
    const orig = blockAt(base, figToGrid(base, facing, fig));
    const cur = next ?? edits;
    if (orig === id) {
      if (!(k in cur)) continue;
      next ??= { ...edits };
      delete next[k];
    } else {
      const v = id === null ? null : rotateState(id, back);
      if (cur[k] === v) continue;
      next ??= { ...edits };
      next[k] = v;
    }
  }
  return next ?? edits;
}

/* ---------- Formen des Pinsels, alle in Rasterkoordinaten ---------- */

/** Alle Stellen im Quader zwischen a und b, beide Ecken eingeschlossen */
export function boxCells(a: V3, b: V3): V3[] {
  const out: V3[] = [];
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])], [z0, z1] = [Math.min(a[2], b[2]), Math.max(a[2], b[2])];
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) out.push([x, y, z]);
  return out;
}

/** Kugel um die Mitte c (Blockmitte) mit Radius r in Blöcken; r = 0 ist ein einzelner Block */
export function sphereCells(c: V3, r: number): V3[] {
  const out: V3[] = [], R = Math.ceil(r), lim = (r + 0.4) ** 2;
  for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++)
    if (x * x + y * y + z * z <= lim) out.push([c[0] + x, c[1] + y, c[2] + z]);
  return out;
}

/** Gerade von a nach b ohne Lücken (jeder Schritt höchstens eins je Richtung) */
export function lineCells(a: V3, b: V3): V3[] {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
  const out: V3[] = [];
  for (let s = 0; s <= n; s++) {
    const t = n ? s / n : 0;
    out.push([Math.round(a[0] + d[0] * t), Math.round(a[1] + d[1] * t), Math.round(a[2] + d[2] * t)]);
  }
  return out;
}

/** Spiegelachse der Figur: Summe aus kleinstem und größtem i ihrer Blöcke (ohne Sockel), 0 bei leerer Figur */
const axes = new WeakMap<BuildResult, number>();
export function mirrorAxis(base: BuildResult, facing: Facing): number {
  const hit = axes.get(base);
  if (hit !== undefined) return hit;
  let lo = Infinity, hi = -Infinity;
  for (let y = base.origin[1]; y < base.H; y++) for (let z = 0; z < base.D; z++) for (let x = 0; x < base.W; x++) {
    if (!base.grid[(y * base.D + z) * base.W + x]) continue;
    const i = gridToFig(base, facing, [x, y, z])[0];
    if (i < lo) lo = i;
    if (i > hi) hi = i;
  }
  const axis = lo <= hi ? lo + hi : 0;
  axes.set(base, axis);
  return axis;
}

/** Stellen und ihr Spiegelbild quer zur Figur (links ↔ rechts), ohne doppelte */
export function mirrored(R: BuildResult, facing: Facing, axis: number, cells: readonly V3[]): V3[] {
  const seen = new Set<string>(), out: V3[] = [];
  const add = (c: V3) => { const k = cellKey(c); if (!seen.has(k)) { seen.add(k); out.push(c); } };
  for (const c of cells) {
    add(c);
    const f = gridToFig(R, facing, c);
    add(figToGrid(R, facing, [axis - f[0], f[1], f[2]]));
  }
  return out;
}
