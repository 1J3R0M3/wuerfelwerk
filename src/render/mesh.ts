/*
 * Dreiecksnetze für die 3D-Vorschau, ohne Three.js, damit es sich in Node testen lässt.
 * Nur sichtbare Flächen kommen hinein: Seiten, an die ein anderer Block grenzt, fallen weg.
 * Unterseiten fehlen ganz, weil die Kamera immer von oben schaut.
 */

import { GROUND } from '../core/blocks';
import { blockInfo } from '../core/blockinfo';
import { hash3 } from '../core/noise';
import { blockPattern, patternIndex } from '../core/textures';
import type { BuildResult } from '../core/types';

export interface MeshData {
  /** je Ecke x, y, z in Blöcken */
  pos: Float32Array;
  /** je Ecke Farbe als Bytes (sRGB, schon schattiert) */
  col: Uint8Array;
  /** je Ecke Lage in der Fläche, 0..n; ganzzahlige Werte sind Blockkanten */
  uv: Float32Array;
  /** je Ecke 1, wenn die Fläche die oberste gezeigte Ebene markiert */
  hl: Uint8Array;
  /** je Ecke Texturlage u, v (in Blöcken, v nach oben) und Nummer des Musters */
  tex: Float32Array;
  index: Uint32Array;
  faces: number;
}

type V3 = readonly [number, number, number];
interface FaceDef { n: V3; c: readonly [V3, V3, V3, V3]; f: number }

/** Flächen eines Blocks, Ecken gegen den Uhrzeigersinn von außen gesehen. f: feste Schattierung wie im Spiel */
export const FACES: readonly FaceDef[] = [
  { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], f: 1 },
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], f: 0.7 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], f: 0.7 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], f: 0.84 },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], f: 0.84 },
];
const UV = [[0, 0], [0, 1], [1, 1], [1, 0]] as const;
const UV_FLAT = UV.flat();

export const rgbOf = (hex: string): V3 => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Wie shade() in der Canvas-Ansicht: ganz dunkle Blöcke bleiben erkennbar */
function shaded(rgb: V3, f: number): V3 {
  return [Math.min(255, Math.max(rgb[0], 22) * f) | 0, Math.min(255, Math.max(rgb[1], 22) * f) | 0, Math.min(255, Math.max(rgb[2], 26) * f) | 0];
}

/** Texturlage einer Ecke aus ihrer Lage im Raum: oben x/z, an den Seiten waagerecht und y */
function texUV(n: V3, p: readonly number[]): [number, number] {
  return n[1] ? [p[0], p[2]] : n[0] ? [p[2], p[1]] : [p[0], p[1]];
}

class Writer {
  pos: Float32Array; col: Uint8Array; uv: Float32Array; hl: Uint8Array; tex: Float32Array; n = 0;
  constructor(faces: number) {
    this.pos = new Float32Array(faces * 12);
    this.col = new Uint8Array(faces * 12);
    this.uv = new Float32Array(faces * 8);
    this.hl = new Uint8Array(faces * 4);
    this.tex = new Float32Array(faces * 12);
  }
  /** Fläche mit vier Ecken; su/sv: Ausdehnung in Blöcken (für die Kantenlinien); normal und pat für die Textur */
  quad(corners: readonly V3[], rgb: V3, hl = 0, su = 1, sv = 1, edges = true, normal: V3 = [0, 1, 0], pat = 0) {
    const v = this.n * 4;
    for (let c = 0; c < 4; c++) {
      const t = texUV(normal, corners[c]);
      this.tex[(v + c) * 3] = t[0];
      this.tex[(v + c) * 3 + 1] = t[1];
      this.tex[(v + c) * 3 + 2] = pat;
      this.pos.set(corners[c], (v + c) * 3);
      this.col.set(rgb, (v + c) * 3);
      // ohne Kanten: alle Ecken mitten in einem Block, dann zeichnet der Shader keine Linie
      this.uv[(v + c) * 2] = edges ? UV[c][0] * su : 0.5;
      this.uv[(v + c) * 2 + 1] = edges ? UV[c][1] * sv : 0.5;
      this.hl[v + c] = hl;
    }
    this.n++;
  }
  done(): MeshData {
    return { pos: this.pos.subarray(0, this.n * 12), col: this.col.subarray(0, this.n * 12), uv: this.uv.subarray(0, this.n * 8), hl: this.hl.subarray(0, this.n * 4), tex: this.tex.subarray(0, this.n * 12), index: quadIndex(this.n), faces: this.n };
  }
}

/** zwei Dreiecke je Fläche: Ecken 0-1-2 und 0-2-3 */
function quadIndex(faces: number) {
  const index = new Uint32Array(faces * 6);
  for (let f = 0, i = 0, v = 0; f < faces; f++, i += 6, v += 4) {
    index[i] = v; index[i + 1] = v + 1; index[i + 2] = v + 2;
    index[i + 3] = v; index[i + 4] = v + 2; index[i + 5] = v + 3;
  }
  return index;
}

/**
 * Blöcke der Statue bis einschließlich Ebene maxY. Ist cut gesetzt, wird die Oberseite dieser Ebene markiert
 * (wie im Ebenenplan) und auch dort gezeigt, wo darüber eigentlich weitere Blöcke liegen.
 */
export function statueMesh(R: BuildResult, maxY = R.H - 1, cut = false): MeshData {
  const { W, H, D, grid, pal } = R;
  const top = Math.min(maxY, H - 1), WD = W * D, cells = (top + 1) * WD;
  // Farbe je Palette und Fläche
  const colors = new Uint8Array(pal.length * FACES.length * 3);
  pal.forEach((id, p) => { if (id) FACES.forEach((fd, f) => colors.set(shaded(rgbOf(blockInfo(id).hex), fd.f), (p * FACES.length + f) * 3)); });
  const pats = Float32Array.from(pal, id => id ? blockPattern(id) : 0);

  // 1. Durchgang: sichtbare Flächen je Block als Bitmaske (Reihenfolge wie FACES), zugleich zählen
  const mask = new Uint8Array(cells);
  let count = 0;
  for (let y = 0, i = 0; y <= top; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++, i++) {
    if (!grid[i]) continue;
    const m = (y === top || !grid[i + WD] ? 1 : 0) | (x === W - 1 || !grid[i + 1] ? 2 : 0) | (x === 0 || !grid[i - 1] ? 4 : 0)
      | (z === D - 1 || !grid[i + W] ? 8 : 0) | (z === 0 || !grid[i - W] ? 16 : 0);
    mask[i] = m;
    count += (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1) + (m >> 4 & 1);
  }

  // 2. Durchgang: Ecken direkt in die Puffer schreiben
  const pos = new Float32Array(count * 12), col = new Uint8Array(count * 12), uv = new Float32Array(count * 8), hl = new Uint8Array(count * 4);
  const tex = new Float32Array(count * 12);
  const corner = Float32Array.from(FACES.flatMap(fd => fd.c.flat()));
  // uv ist für jede Fläche gleich: einmal schreiben, dann verdoppelnd kopieren
  if (count) uv.set(UV_FLAT);
  for (let len = 8; len < uv.length; len *= 2) uv.copyWithin(len, 0, Math.min(len, uv.length - len));
  let n = 0;
  for (let y = 0, i = 0; y <= top; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++, i++) {
    const m = mask[i];
    if (!m) continue;
    const p = grid[i];
    for (let f = 0; f < 5; f++) {
      if (!(m & (1 << f))) continue;
      const c0 = f * 12, o = n * 12, k = (p * 5 + f) * 3;
      const nrm = FACES[f].n;
      for (let c = 0; c < 12; c += 3) {
        const X = x + corner[c0 + c], Y = y + corner[c0 + c + 1], Z = z + corner[c0 + c + 2];
        pos[o + c] = X;
        pos[o + c + 1] = Y;
        pos[o + c + 2] = Z;
        col[o + c] = colors[k];
        col[o + c + 1] = colors[k + 1];
        col[o + c + 2] = colors[k + 2];
        // Textur: oben x/z, Seiten waagerecht und y (v zeigt nach oben)
        tex[o + c] = nrm[1] ? X : nrm[0] ? Z : X;
        tex[o + c + 1] = nrm[1] ? Z : Y;
        tex[o + c + 2] = pats[p];
      }
      if (cut && f === 0 && y === top) hl.fill(1, n * 4, n * 4 + 4);
      n++;
    }
  }
  return { pos, col, uv, hl, tex, index: quadIndex(count), faces: count };
}

/** Rand der Flachland-Welt um die Statue, in Blöcken */
export const WORLD_PAD = 10;
/** Ab dieser Fläche wird die Grasdecke eine einzige Fläche ohne Farbschwankung */
const MAX_TILES = 40_000;

/** Flachland: Gras, drei Schichten Erde, Grundgestein. Oberkante bei y = 0. */
export function groundMesh(W: number, D: number): MeshData {
  const pad = WORLD_PAD, x0 = -pad, x1 = W + pad, z0 = -pad, z1 = D + pad;
  const vary = (x: number, z: number, salt: number) => 0.93 + 0.12 * hash3(x, salt, z, 11);
  const grass = rgbOf(GROUND.grass), dirt = rgbOf(GROUND.dirt), bedrock = rgbOf(GROUND.bedrock);
  const layers: [y: number, rgb: V3][] = [[-1, dirt], [-2, dirt], [-3, dirt], [-4, bedrock]];
  const tiles = (x1 - x0) * (z1 - z0), perimeter = 2 * (x1 - x0 + z1 - z0);
  const big = tiles > MAX_TILES;
  const out = new Writer((big ? 1 : tiles) + perimeter * (layers.length + 1));

  const pG = patternIndex('grass'), pD = patternIndex('dirt'), pB = patternIndex('mottled');
  if (big) out.quad([[x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]], shaded(grass, 1), 0, x1 - x0, z1 - z0, true, [0, 1, 0], pG);
  else for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++)
    out.quad([[x, 0, z], [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, 0, z]], shaded(grass, vary(x, z, 0)), 0, 1, 1, true, [0, 1, 0], pG);

  // Seitenwände: je Richtung eine Reihe Blöcke, oben mit Grasrand
  const e = 0.002;
  for (const fd of FACES.slice(1)) {
    const [nx, , nz] = fd.n;
    const along = nx ? [z0, z1] : [x0, x1];
    for (let t = along[0]; t < along[1]; t++) {
      const x = nx ? (nx > 0 ? x1 - 1 : x0) : t, z = nz ? (nz > 0 ? z1 - 1 : z0) : t;
      for (const [y, rgb] of layers) {
        out.quad(fd.c.map(k => [x + k[0], y + k[1], z + k[2]] as const), shaded(rgb, fd.f * vary(t, y, nx * 3 + nz)), 0, 1, 1, true, fd.n, y === -4 ? pB : pD);
        if (y === -1) {
          // Grasrand: oberes Fünftel der obersten Schicht, minimal nach außen gesetzt
          const lip = fd.c.map(k => [x + k[0] + nx * e, y + 0.8 + k[1] * 0.2, z + k[2] + nz * e] as const);
          out.quad(lip, shaded(grass, fd.f * 0.95), 0, 1, 1, false, fd.n, pG);
        }
      }
    }
  }
  return out.done();
}

/** Außenhaut einer Menge von Blockstellen als Dreiecke (ohne Index), für die Vorschau von Quader, Kugel und Linie */
export function shellMesh(cells: readonly (readonly number[])[]): Float32Array {
  if (!cells.length) return new Float32Array();
  const set = new Set(cells.map(c => c[0] + ',' + c[1] + ',' + c[2]));
  const has = (x: number, y: number, z: number) => set.has(x + ',' + y + ',' + z);
  const ALL: FaceDef[] = [...FACES, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], f: 0.5 }];
  const out: number[] = [];
  for (const k of set) {
    const [x, y, z] = k.split(',').map(Number);
    for (const fd of ALL) {
      if (has(x + fd.n[0], y + fd.n[1], z + fd.n[2])) continue;
      for (const i of [0, 1, 2, 0, 2, 3]) out.push(x + fd.c[i][0], y + fd.c[i][1], z + fd.c[i][2]);
    }
  }
  return Float32Array.from(out);
}
