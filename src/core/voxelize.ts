/* Aus einem Modell und den Einstellungen wird ein Blockraster: Figur, Sockel, Drehung */

import { isBlock, type ColorName } from './blocks';
import { baseId, blockInfo } from './blockinfo';
import { rotateState } from './blockstate';
import { frac, noise3 } from './noise';
import { meshGroupBlock, voxelizeMesh, type MeshUp } from './mesh';
import type { AnimalDef, BuildResult, BuildSettings, Coat, MeshDef, Model, Spot, StructureDef, Subject, Zone } from './types';

interface Voxel { zone: Zone; t?: number; x: number; y: number; z: number; i: number; j: number; k: number; inner?: boolean }

export interface BuildOptions {
  /** schwebende Teile mit dem Rest der Figur verbinden (Standard: an) */
  connect?: boolean;
  /** zu jedem Block den Teil der Figur liefern (BuildResult.parts), z. B. zum Speichern als Bauwerk */
  parts?: boolean;
}

/** Deutsche Namen der bekannten Zonen. Unbekannte Zonen heißen „Fell“, wenn die Vorlage nichts anderes sagt. */
export const ZONE_LABEL: Record<Zone, string> = {
  body: 'Fell', haunch: 'Fell', head: 'Fell', neck: 'Fell', face: 'Gesicht', leg: 'Beine', tail: 'Schwanz', chest: 'Brust', muzzle: 'Schnauze',
  paw: 'Pfoten', ear: 'Ohren', eye: 'Augen', pupil: 'Pupillen', nose: 'Nase', horn: 'Hörner', hoof: 'Hufe', udder: 'Euter', tailTip: 'Schwanzspitze',
};

function coatColor(c: Coat, v: Voxel, M: Model, per: number, seed: number): ColorName {
  let z = v.zone;
  if (z === 'face' && !c.map.face) z = 'head';
  const mapped = c.map[z];
  if (mapped) return mapped;
  if (c.patches) {
    if ((c.patchSkip ?? []).includes(z)) return c.fur;
    const s = c.patchScale || 2.2, n = noise3(v.x / s, v.y / s, v.z / s, seed);
    for (const [col, lo, hi] of c.patches) if (n >= lo && n < hi) return col;
    return c.fur;
  }
  if (c.stripe) {
    if (z === 'tail') return (v.t! > 0.86 || frac(v.t! * M.tailLen / per) < 0.42) ? c.stripe : c.fur;
    if (z === 'head') return (v.y > M.headCy + 0.55 * M.hs && Math.abs(v.x) < 1.7 * M.hs && frac((Math.abs(v.x) + per * 0.22) / (per * 0.9)) < 0.4) ? c.stripe : c.fur;
    if (z === 'body' || z === 'haunch' || z === 'leg') return frac((v.y + 0.45 * Math.abs(v.x) + 0.2 * v.z) / per) < 0.36 ? c.stripe : c.fur;
  }
  return c.fur;
}

/** Vierteldrehungen im Uhrzeigersinn für Blockzustände wie facing=north */
const QUARTERS = { N: 0, E: 1, S: 2, W: 3 } as const;

const ROT = {
  N: (x: number, z: number) => [x, z],
  S: (x: number, z: number) => [-x, -z],
  E: (x: number, z: number) => [-z, x],
  W: (x: number, z: number) => [z, -x],
} as const;
/** Umkehrung von ROT für Richtungen: Weltrichtung → Figurrichtung */
const UNROT = {
  N: (x: number, z: number) => [x, z],
  S: (x: number, z: number) => [-x, -z],
  E: (x: number, z: number) => [z, -x],
  W: (x: number, z: number) => [-z, x],
} as const;

/**
 * Schwebende Teile verbinden: Jede Gruppe von Blöcken, die nicht (über Flächen) mit dem Boden verbunden ist,
 * bekommt eine Brücke aus Blöcken ihrer eigenen Zone zum nächsten Block, der es ist.
 */
/** Blockgröße in Modelleinheiten je Achse: Breite und Länge lassen sich getrennt von der Höhe strecken */
interface Steps { x: number; y: number; z: number }

function connectFloating(V: Map<string, Voxel>, key: (i: number, j: number, k: number) => string, s: Steps) {
  const seen = new Set<string>(), comps: Voxel[][] = [];
  for (const [kk, v0] of V) {
    if (seen.has(kk)) continue;
    const comp: Voxel[] = [], stack = [v0];
    seen.add(kk);
    while (stack.length) {
      const v = stack.pop()!;
      comp.push(v);
      for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const nk = key(v.i + di, v.j + dj, v.k + dk), n = V.get(nk);
        if (n && !seen.has(nk)) { seen.add(nk); stack.push(n); }
      }
    }
    comps.push(comp);
  }
  if (comps.length < 2) return;
  let grounded = comps.filter(c => c.some(v => v.j === 0));
  if (!grounded.length) grounded = [comps.reduce((a, b) => b.length > a.length ? b : a)];
  const anchor: Voxel[] = grounded.flat();
  const floating = comps.filter(c => !grounded.includes(c)).sort((a, b) => b.length - a.length);
  for (const comp of floating) {
    // nächstes Blockpaar zwischen schwebender Gruppe und verbundenem Teil
    let best = Infinity, a = comp[0], b = anchor[0];
    for (const p of comp) for (const q of anchor) {
      const d = (p.i - q.i) ** 2 + (p.j - q.j) ** 2 + (p.k - q.k) ** 2;
      if (d < best) { best = d; a = p; b = q; }
    }
    // Brücke Schritt für Schritt entlang der Achse mit dem größten Abstand
    let { i, j, k } = a;
    const added: Voxel[] = [];
    for (let guard = 0; guard < 200; guard++) {
      const di = b.i - i, dj = b.j - j, dk = b.k - k;
      if (Math.abs(di) + Math.abs(dj) + Math.abs(dk) <= 1) break;
      if (Math.abs(dj) >= Math.abs(di) && Math.abs(dj) >= Math.abs(dk)) j += Math.sign(dj);
      else if (Math.abs(di) >= Math.abs(dk)) i += Math.sign(di);
      else k += Math.sign(dk);
      const kk = key(i, j, k);
      if (V.has(kk)) continue;
      const v: Voxel = { zone: a.zone, t: a.t, x: i * s.x, y: (j + 0.5) * s.y, z: (k + 0.5) * s.z, i, j, k };
      V.set(kk, v);
      added.push(v);
    }
    anchor.push(...comp, ...added);
  }
}

/** Block der Figur; label ist der Teil (Körperteil, Farbe des 3D-Modells), für den Sockel fehlt er */
type Cell = [i: number, j: number, k: number, id: string, label?: string];
type Roles = Record<string, { n: number; ids: Record<string, number> }>;
/** Blöcke der Figur (ohne Sockel) in Modellkoordinaten und welche Körperteile welche Blöcke nutzen */
interface Figure { cells: Cell[]; roles: Roles; minI: number; maxI: number; minK: number; maxK: number; maxJ: number }

function bounds(cells: Cell[]) {
  // leeres Bauwerk (eigener Bau, noch ohne Blöcke): eine leere Zelle
  if (!cells.length) return { minI: 0, maxI: 0, minK: 0, maxK: 0, maxJ: -1 };
  let minI = 1e9, maxI = -1e9, minK = 1e9, maxK = -1e9, maxJ = 0;
  for (const [i, j, k] of cells) {
    if (i < minI) minI = i;
    if (i > maxI) maxI = i;
    if (k < minK) minK = k;
    if (k > maxK) maxK = k;
    if (j > maxJ) maxJ = j;
  }
  return { minI, maxI, minK, maxK, maxJ };
}

/** Baut ein Tier aus einer Vorlage oder ein importiertes Bauwerk, mit Sockel, Hohlbau und Drehung */
export function buildStatue(A: Subject, st: BuildSettings, opts: BuildOptions = {}): BuildResult {
  const fig = A.kind === 'structure' ? structureFigure(A, st) : A.kind === 'mesh' ? meshFigure(A, st) : animalFigure(A, st, opts);
  return finish(fig, st, !!opts.parts);
}

/** 3D-Modell: in der gewählten Höhe in Blöcke umrechnen, alles aus einem Block */
function meshFigure(M: MeshDef, st: BuildSettings): Figure {
  const up: MeshUp = st.opts.up === 'y' || st.opts.up === 'x' || st.opts.up === 'z' ? st.opts.up : M.up;
  const v = voxelizeMesh(M.positions, { up, height: st.meshH, width: st.width, length: st.length, thin: st.opts.thin !== 'drop', tri: M.tri });
  // je Teil bzw. Farbe ein Block, „Materialien“ kann ihn tauschen
  const base = M.groups.map(g => meshGroupBlock(g, st.family));
  const ids = M.groups.map((g, i) => { const swap = st.swaps[g.name]; return isBlock(swap) ? swap : base[i]; });
  const cells: Cell[] = [], roles: Roles = {};
  // leere Ebenen unten weglassen (z. B. eine Kugel berührt den Boden nur mit einem Punkt)
  let lowest = v.H;
  for (let p = 0; p < v.solid.length && lowest === v.H; p++) if (v.solid[p]) lowest = Math.floor(p / (v.W * v.D));
  for (let j = lowest; j < v.H; j++) for (let k = 0; k < v.D; k++) for (let i = 0; i < v.W; i++) {
    const p = (j * v.D + k) * v.W + i;
    if (!v.solid[p]) continue;
    const g = v.group ? v.group[p] - 1 : 0, name = M.groups[g].name, r = roles[name] || (roles[name] = { n: 0, ids: {} });
    r.n++;
    r.ids[base[g]] = (r.ids[base[g]] || 0) + 1;
    cells.push([i, j - lowest, k, ids[g], name]);
  }
  return { cells, roles, ...bounds(cells) };
}

/** Name für Blöcke eines Bauwerks aus einer Figur, die keinem Teil gehören (von Hand ergänzt oder übermalt) */
export const NO_PART = 'Von Hand gebaut';

/**
 * Importiertes Bauwerk: feste Blöcke, „Materialien“ je Blockart.
 * Stammt es aus einer Figur und ist „nach Teilen“ gewählt, gilt der Tausch je Teil (Kopf, Körper …) statt je Blockart.
 */
function structureFigure(S: StructureDef, st: BuildSettings): Figure {
  if (st.swapBy === 'part' && S.parts && S.parts.data.length === S.W * S.H * S.D) return structureByPart(S, st);
  const { W, H, D, data, palette } = S, cells: Cell[] = [], roles: Roles = {};
  // Name je Paletteneintrag; gleiche Namen für verschiedene Blöcke bekommen die ID dazu
  const byName = new Map<string, Set<string>>();
  for (const id of palette.slice(1)) {
    const b = baseId(id), n = blockInfo(b).de;
    if (!byName.has(n)) byName.set(n, new Set());
    byName.get(n)!.add(b);
  }
  const labels = palette.map(id => {
    if (!id) return '';
    const b = baseId(id), n = blockInfo(b).de;
    return byName.get(n)!.size > 1 ? `${n} (${b})` : n;
  });
  const ids = palette.map((id, p) => {
    const swap = st.swaps[labels[p]];
    return isBlock(swap) ? swap : id;
  });
  for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const p = data[(y * D + z) * W + x];
    if (!p) continue;
    const label = labels[p], r = roles[label] || (roles[label] = { n: 0, ids: {} }), b = baseId(palette[p]);
    r.n++;
    r.ids[b] = (r.ids[b] || 0) + 1;
    cells.push([x, y, z, ids[p], S.parts ? partName(S.parts, (y * D + z) * W + x) : undefined]);
  }
  return { cells, roles, ...bounds(cells) };
}

const partName = (parts: NonNullable<StructureDef['parts']>, n: number) => parts.names[parts.data[n] - 1] ?? NO_PART;

function structureByPart(S: StructureDef, st: BuildSettings): Figure {
  const { W, H, D, data, palette } = S, parts = S.parts!, cells: Cell[] = [], roles: Roles = {};
  for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const n = (y * D + z) * W + x, p = data[n];
    if (!p) continue;
    const label = partName(parts, n), r = roles[label] || (roles[label] = { n: 0, ids: {} }), b = baseId(palette[p]);
    r.n++;
    r.ids[b] = (r.ids[b] || 0) + 1;
    const swap = st.partSwaps[label];
    cells.push([x, y, z, isBlock(swap) ? swap : palette[p], label]);
  }
  return { cells, roles, ...bounds(cells) };
}

function animalFigure(A: AnimalDef, st: BuildSettings, opts: BuildOptions): Figure {
  // Breite (x) und Länge (z) strecken oder stauchen die Figur, die Höhe hängt nur an der Größe.
  // Die Vorlage bekommt den gröbsten Schritt, damit dünne Teile in jeder Richtung mindestens einen Block dick bleiben.
  const s: Steps = { x: 1 / (st.scale * st.width), y: 1 / st.scale, z: 1 / (st.scale * st.length) };
  const step = Math.max(s.x, s.y, s.z), M = A.make(st, step), coat = A.coats[st.coat];
  const b = M.bounds;
  const iMax = Math.ceil(b.x / s.x) + 1, jMax = Math.ceil(b.yMax / s.y) + 1, k0 = Math.floor(b.zMin / s.z) - 1, k1 = Math.ceil(b.zMax / s.z) + 1;
  const key = (i: number, j: number, k: number) => i + ',' + j + ',' + k;

  // Abtasten: Blockmitte x = i·s.x, y = (j + 0.5)·s.y, z = (k + 0.5)·s.z
  const V = new Map<string, Voxel>();
  for (let j = 0; j < jMax; j++) {
    const y = (j + 0.5) * s.y;
    for (let k = k0; k <= k1; k++) {
      const z = (k + 0.5) * s.z;
      for (let i = -iMax; i <= iMax; i++) {
        const x = i * s.x, r = M.test(x, y, z);
        if (r) V.set(key(i, j, k), { ...r, x, y, z, i, j, k });
      }
    }
  }

  // Eingeschlossene Lücken jeder Ebene füllen, damit vor allem die Grundfläche lückenlos ist
  for (let j = 0; j < jMax; j++) {
    const outside = new Set<string>(), stack: [number, number][] = [];
    for (let i = -iMax - 1; i <= iMax + 1; i++) for (const k of [k0 - 1, k1 + 1]) stack.push([i, k]);
    for (let k = k0 - 1; k <= k1 + 1; k++) for (const i of [-iMax - 1, iMax + 1]) stack.push([i, k]);
    while (stack.length) {
      const [i, k] = stack.pop()!, q = i + ',' + k;
      if (i < -iMax - 1 || i > iMax + 1 || k < k0 - 1 || k > k1 + 1 || outside.has(q) || V.has(key(i, j, k))) continue;
      outside.add(q);
      stack.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
    }
    for (let k = k0; k <= k1; k++) for (let i = -iMax; i <= iMax; i++) {
      if (V.has(key(i, j, k)) || outside.has(i + ',' + k)) continue;
      let src: Voxel | undefined; // Farbe vom Block darüber, sonst vom Nachbarn
      for (let jj = j + 1; jj < jMax && !src; jj++) src = V.get(key(i, jj, k));
      src = src || V.get(key(i + 1, j, k)) || V.get(key(i - 1, j, k)) || V.get(key(i, j, k + 1)) || V.get(key(i, j, k - 1));
      if (!src) continue;
      V.set(key(i, j, k), { zone: src.zone, t: src.t, x: i * s.x, y: (j + 0.5) * s.y, z: (k + 0.5) * s.z, i, j, k });
    }
  }

  if (!V.size) throw new Error('Die Figur ist leer: keine Form liegt über dem Boden (y > 0)');
  if (opts.connect !== false) connectFloating(V, key, s);

  // vorderster Block einer Spalte (von Norden gesehen) bekommt Augen / Nase
  const paintFront = (i: number, j: number, zones: Zone[], mark: Zone) => {
    for (let k = k0; k <= k1; k++) {
      const v = V.get(key(i, j, k));
      if (v) { if (zones.includes(v.zone)) v.zone = mark; return; }
    }
  };
  const ellCells = (cx: number, cy: number, rx: number, ry: number) => {
    const out: [number, number][] = [];
    const i0 = Math.floor((cx - rx) / s.x) - 1, i1 = Math.ceil((cx + rx) / s.x) + 1, j0 = Math.floor((cy - ry) / s.y) - 1, j1 = Math.ceil((cy + ry) / s.y) + 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = (i * s.x - cx) / rx, b = ((j + 0.5) * s.y - cy) / ry;
      if (a * a + b * b <= 1) out.push([i, j]);
    }
    return out;
  };
  const spots = (e: Spot) => {
    const ci = Math.sign(e.x) * Math.round(Math.abs(e.x) / s.x);
    let cells = ellCells(e.x, e.y, e.rx, e.ry);
    if (!cells.length) cells = [[ci, Math.max(0, Math.round(e.y / s.y - 0.5))]];
    return { cells, ci, wide: new Set(cells.map(c => c[0])).size >= 3 };
  };
  for (const e of M.eyes) {
    const s = spots(e);
    for (const [i, j] of s.cells) paintFront(i, j, M.eyeZones, s.wide && i === s.ci ? 'pupil' : 'eye');
  }
  for (const n of M.noses) for (const [i, j] of spots(n).cells) paintFront(i, j, M.noseZones, 'nose');
  if (coat.earInner) for (const v of V.values()) if (v.zone === 'ear' && !V.has(key(v.i, v.j, v.k - 1))) {
    const l = V.get(key(v.i - 1, v.j, v.k)), r = V.get(key(v.i + 1, v.j, v.k));
    if (l && r && l.zone === 'ear' && r.zone === 'ear') v.inner = true;
  }

  // Blöcke zuordnen
  const fam = st.family, dFam = fam === 'terracotta' ? 'concrete' : fam, per = Math.max(1.6, step * 2.4);
  const cells: Cell[] = [];
  const roles: Roles = {}; // Körperteil → Standard-Blöcke, für „Materialien“
  const zoneLabel = { ...ZONE_LABEL, ...A.zoneLabels };
  for (const v of V.values()) {
    let id: string, label = v.inner ? 'Innenohren' : zoneLabel[v.zone] || 'Fell';
    if (v.zone === 'eye') id = st.eyes + '_' + dFam;
    else if (v.zone === 'pupil') id = 'black_' + dFam;
    else if (v.zone === 'nose') id = coat.nose + '_' + dFam;
    else if (v.inner) id = coat.earInner + '_' + dFam;
    else {
      const col = coatColor(coat, v, M, per, st.seed);
      if (col !== coat.fur && !coat.map[v.zone] && !(v.zone === 'face' && coat.map.face)) label = coat.stripe ? 'Streifen' : 'Flecken';
      id = col + '_' + fam;
    }
    const r = roles[label] || (roles[label] = { n: 0, ids: {} });
    r.n++;
    r.ids[id] = (r.ids[id] || 0) + 1;
    const swap = st.swaps[label];
    if (isBlock(swap)) id = swap;
    cells.push([v.i, v.j, v.k, id, label]);
  }
  return { cells, roles, ...bounds(cells) };
}

function finish(fig: Figure, st: BuildSettings, withParts = false): BuildResult {
  const { roles, minI, maxI, minK, maxK, maxJ } = fig;
  let cells = fig.cells;
  const key = (i: number, j: number, k: number) => i + ',' + j + ',' + k;
  // Maße der Figur selbst, vor der Drehung: Breite quer zum Tier, Länge von vorne nach hinten
  const statueH = maxJ + 1, statueW = maxI - minI + 1, statueL = maxK - minK + 1, pedH = st.pedestal ? st.pedH : 0;
  let ped: BuildResult['ped'] = null;
  if (st.pedestal) {
    // Grundfläche: eckig oder rund, automatisch mit Rand oder in eigenen Maßen. Sie wächst, bis die ganze Figur darauf passt.
    const proj = [...new Set(cells.map(c => c[0] + ',' + c[2]))].map(s => s.split(',').map(Number));
    const fw = maxI - minI + 1, fd = maxK - minK + 1, swap = st.facing === 'E' || st.facing === 'W', round = st.pedShape === 'round';
    const custom = st.pedSize === 'custom';
    // Lage der Figur auf einer Grundfläche in eigenen Maßen: Verschiebung nach Osten (x) und Süden (z), in Figurrichtung umgerechnet.
    // Sie wird so begrenzt, dass die Figur nicht über den Rand ragt; 0 = mittig.
    const [wantI, wantK] = custom ? UNROT[st.facing](Math.round(st.pedX), Math.round(st.pedZ)) : [0, 0];
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const place = (w: number, d: number) => {
      const si = w - fw, sk = d - fd, ci = Math.floor(si / 2), ck = Math.floor(sk / 2);
      const fi = clamp(wantI, -ci, si - ci), fk = clamp(wantK, -ck, sk - ck);
      return { i0: minI - ci - fi, k0: minK - ck - fk, fi, fk, room: [-ci, si - ci, -ck, sk - ck] as const };
    };
    const inside = (i: number, k: number, w: number, d: number, p: { i0: number; k0: number }) => {
      if (i < p.i0 || i > p.i0 + w - 1 || k < p.k0 || k > p.k0 + d - 1) return false;
      if (!round) return true;
      const a = (i - (p.i0 + (w - 1) / 2)) / (w / 2), b = (k - (p.k0 + (d - 1) / 2)) / (d / 2);
      return a * a + b * b <= 1.02;
    };
    const misses = (w: number, d: number) => {
      const p = place(w, d);
      let mi = 0, mk = 0;
      for (const [i, k] of proj) if (!inside(i, k, w, d, p)) {
        const a = Math.abs(i - (p.i0 + (w - 1) / 2)) / w, b = Math.abs(k - (p.k0 + (d - 1) / 2)) / d;
        if (a >= b) mi++; else mk++;
      }
      return [mi, mk];
    };
    const reqW = swap ? st.pedD : st.pedW, reqD = swap ? st.pedW : st.pedD;
    let w = custom ? reqW : fw, d = custom ? reqD : fd;
    w = Math.max(w, fw); d = Math.max(d, fd);
    for (let g = 0; g < 200; g++) {
      const [mi, mk] = misses(w, d);
      if (!mi && !mk) break;
      if (mi) w++;
      if (mk) d++;
    }
    if (!custom) { w += 2 * st.pedMargin; d += 2 * st.pedMargin; }
    const p = place(w, d);
    for (let j = -pedH; j < 0; j++) for (let i = p.i0; i < p.i0 + w; i++) for (let k = p.k0; k < p.k0 + d; k++)
      if (inside(i, k, w, d, p)) cells.push([i, j, k, st.pedMat]);
    ped = { w: swap ? d : w, d: swap ? w : d, adjusted: custom && (w !== reqW || d !== reqD) };
    if (custom) {
      // tatsächliche Lage und möglicher Spielraum, zurück in Himmelsrichtungen
      const rot = ROT[st.facing], [x, z] = rot(p.fi, p.fk).map(v => v + 0);
      const [i0, i1, k0, k1] = p.room, corners = [rot(i0, k0), rot(i1, k1)];
      ped.x = x;
      ped.z = z;
      ped.room = {
        x: [Math.min(corners[0][0], corners[1][0]) + 0, Math.max(corners[0][0], corners[1][0]) + 0],
        z: [Math.min(corners[0][1], corners[1][1]) + 0, Math.max(corners[0][1], corners[1][1]) + 0],
      };
    }
  }

  if (st.hollow) {
    const S = new Set(cells.map(c => key(c[0], c[1], c[2])));
    cells = cells.filter(([i, j, k]) => !(S.has(key(i + 1, j, k)) && S.has(key(i - 1, j, k)) && S.has(key(i, j + 1, k))
      && S.has(key(i, j - 1, k)) && S.has(key(i, j, k + 1)) && S.has(key(i, j, k - 1))));
  }

  // Drehen: Modell schaut nach Norden (-z); Minecraft: +x = Osten, +z = Süden
  const rot = ROT[st.facing], quarter = QUARTERS[st.facing];
  let mx = 1e9, my = 1e9, mz = 1e9, Mx = -1e9, My = -1e9, Mz = -1e9;
  const out = cells.map(([i, j, k, id, label]) => {
    const [x, z] = rot(i, k);
    if (x < mx) mx = x;
    if (x > Mx) Mx = x;
    if (j < my) my = j;
    if (j > My) My = j;
    if (z < mz) mz = z;
    if (z > Mz) Mz = z;
    return [x, j, z, rotateState(id, quarter), label] as const;
  });
  if (!out.length) mx = my = mz = Mx = My = Mz = 0;
  const W = Mx - mx + 1, H = My - my + 1, D = Mz - mz + 1;
  const pal: (string | null)[] = [null], palIdx: Record<string, number> = {}, grid = new Uint16Array(W * H * D);
  const counts: Record<string, number> = {};
  for (const [x0, y0, z0, id] of out) {
    if (!(id in palIdx)) { palIdx[id] = pal.length; pal.push(id); }
    grid[((y0 - my) * D + z0 - mz) * W + x0 - mx] = palIdx[id];
    counts[id] = (counts[id] || 0) + 1;
  }
  // je Körperteil: Name und sein häufigster Standard-Block
  const roleList = Object.entries(roles).sort((a, b) => b[1].n - a[1].n)
    .map(([label, r]) => [label, Object.entries(r.ids).sort((a, b) => b[1] - a[1])[0][0]] as [string, string]);
  const [ox, oz] = rot(0, 0);
  let parts: BuildResult['parts'];
  if (withParts) {
    // Teil je Feld, 0 = keiner (Sockel, leer)
    const names: string[] = [], idx = new Map<string, number>(), data = new Uint8Array(W * H * D);
    for (const [x0, y0, z0, , label] of out) {
      if (!label) continue;
      let n = idx.get(label);
      if (n === undefined) { if (names.length >= 255) continue; idx.set(label, n = names.length + 1); names.push(label); }
      data[((y0 - my) * D + z0 - mz) * W + x0 - mx] = n;
    }
    parts = { names, data };
  }
  return { W, H, D, grid, pal, counts, total: out.length, statueH, statueW, statueL, pedH, ped, roles: roleList, origin: [ox - mx, 0 - my, oz - mz], ...(parts ? { parts } : {}) };
}
