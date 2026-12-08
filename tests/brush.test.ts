/* Block-Pinsel: Änderungen bleiben bei Drehung und Sockel an ihrem Platz, Raster wächst und schrumpft, Strahl trifft */
import { describe, expect, it } from 'vitest';
import {
  applyEdits, blockAt, editCell, figToGrid, gridToFig, groundCell, raycast, shapeAt, shapeKey, type Edits, type V3,
} from '../src/core/brush';
import { BUILTIN } from '../src/core/animals';
import { buildInput, defaultSettings } from '../src/core/settings';
import type { BuildResult, BuildSettings, Facing } from '../src/core/types';
import { buildStatue } from '../src/core/voxelize';

const cat = BUILTIN.cat;
const st = (o: Partial<BuildSettings> = {}): BuildSettings => ({ ...buildInput(defaultSettings(cat)), ...o });
const build = (o: Partial<BuildSettings> = {}) => buildStatue(cat, st(o));

/** Kleines Raster von Hand: 3 × 2 × 3, unten voll, oben nur die Mitte */
function tiny(): BuildResult {
  const W = 3, H = 2, D = 3, grid = new Uint16Array(W * H * D);
  for (let i = 0; i < 9; i++) grid[i] = 1;
  grid[(1 * D + 1) * W + 1] = 2;
  return {
    W, H, D, grid, pal: [null, 'stone', 'oak_stairs[facing=north]'], counts: { stone: 9, 'oak_stairs[facing=north]': 1 }, total: 10,
    statueH: 2, statueW: 3, statueL: 3, pedH: 0, ped: null, origin: [1, 0, 1], roles: [],
  };
}

describe('Koordinaten', () => {
  it('Figur → Raster → Figur in jeder Richtung', () => {
    for (const f of ['N', 'E', 'S', 'W'] as Facing[]) {
      const R = build({ facing: f });
      for (const c of [[0, 0, 0], [2, 5, -3], [-4, 1, 2]] as V3[]) expect(gridToFig(R, f, figToGrid(R, f, c))).toEqual(c);
    }
  });

  it('dieselbe Stelle der Figur, egal wohin sie schaut und ob ein Sockel da ist', () => {
    const N = build({ facing: 'N', pedestal: false }), E = build({ facing: 'E', pedestal: true, pedH: 2 });
    // Schnauzenspitze: der vorderste Block der Figur in Ebene 9 (nur Norden ist vorne = kleines z)
    const fig: V3 = [0, 9, -3];
    expect(blockAt(E, figToGrid(E, 'E', fig))).toBe(blockAt(N, figToGrid(N, 'N', fig)));
  });
});

describe('Änderungen anwenden', () => {
  it('setzt, übermalt, entfernt und zählt neu', () => {
    const R = tiny(), e: Edits = { '0,0,0': 'gold_block', '-1,0,-1': null, '1,1,1': 'stone' };
    const A = applyEdits(R, e, 'N');
    expect(blockAt(A, [1, 0, 1])).toBe('gold_block');
    expect(blockAt(A, [0, 0, 0])).toBeNull();
    expect(blockAt(A, [2, 1, 2])).toBe('stone');
    expect(A.total).toBe(10);
    expect(A.counts).toEqual({ stone: 8, gold_block: 1, 'oak_stairs[facing=north]': 1 });
    expect(A.pal.filter(Boolean)).toHaveLength(3);
  });

  it('wächst nach außen und oben, nie unter den Boden', () => {
    const R = tiny(), A = applyEdits(R, { '-3,0,0': 'stone', '0,3,0': 'stone', '0,-1,0': 'stone' }, 'N');
    expect([A.W, A.H, A.D]).toEqual([5, 4, 3]);
    expect(A.origin).toEqual([3, 0, 1]);
    expect(blockAt(A, [0, 0, 1])).toBe('stone');
    expect(blockAt(A, [3, 3, 1])).toBe('stone');
    expect(A.total).toBe(12);
  });

  it('schrumpft, wenn Ränder leer werden', () => {
    const R = tiny(), e: Edits = {};
    for (let z = -1; z <= 1; z++) e[`-1,0,${z}`] = null;
    e['0,1,0'] = null;
    const A = applyEdits(R, e, 'N');
    expect([A.W, A.H, A.D]).toEqual([2, 1, 3]);
    expect(A.origin).toEqual([0, 0, 1]);
    expect(A.total).toBe(6);
  });

  it('dreht Blockzustände mit', () => {
    const R = tiny(), base = { ...R };
    const e = editCell({}, base, R, 'E', [0, 0, 0], 'oak_stairs[facing=east]');
    expect(Object.values(e)).toEqual(['oak_stairs[facing=north]']);
    expect(blockAt(applyEdits(R, e, 'E'), [0, 0, 0])).toBe('oak_stairs[facing=east]');
  });

  it('zurück auf den gebauten Block heißt: keine Änderung', () => {
    const R = tiny();
    let e = editCell({}, R, R, 'N', [1, 1, 1], null);
    expect(e).toEqual({ '0,1,0': null });
    const A = applyEdits(R, e, 'N');
    e = editCell(e, R, A, 'N', [1, 1, 1], 'oak_stairs[facing=north]');
    expect(e).toEqual({});
    expect(editCell(e, R, R, 'N', [0, 0, 0], 'stone')).toBe(e);
  });

  it('bleibt beim echten Tier über Drehung und Sockel hinweg am Platz', () => {
    const base = build({ facing: 'N', pedestal: false });
    const top = base.H - 1, x = [...Array(base.W).keys()].find(x => [...Array(base.D).keys()].some(z => blockAt(base, [x, top, z])))!;
    const z = [...Array(base.D).keys()].find(z => blockAt(base, [x, top, z]))!;
    const e = editCell({}, base, base, 'N', [x, top + 1, z], 'gold_block');
    for (const f of ['N', 'E', 'S', 'W'] as Facing[]) {
      const B = build({ facing: f, pedestal: true, pedH: 3 }), A = applyEdits(B, e, f);
      const c = figToGrid(A, f, gridToFig(base, 'N', [x, top + 1, z]));
      expect(blockAt(A, c)).toBe('gold_block');
      expect(blockAt(A, [c[0], c[1] - 1, c[2]])).not.toBeNull();
      expect(A.H).toBe(B.H + 1);
      expect(A.total).toBe(B.total + 1);
    }
  });
});

describe('Form', () => {
  it('Größe und Optionen bestimmen den Schlüssel, Farbe und Sockel nicht', () => {
    const k = (o: Partial<BuildSettings>) => shapeKey(shapeAt(cat, st(o)));
    expect(k({ facing: 'E', pedestal: false, coat: 'black', family: 'wool', hollow: true })).toBe(k({}));
    expect(k({ scale: 1.5 })).not.toBe(k({}));
    expect(k({ opts: { ...st().opts, pose: 'lie' } })).not.toBe(k({}));
    // Reihenfolge der Optionen egal
    const o = st().opts, rev = Object.fromEntries(Object.entries(o).reverse());
    expect(k({ opts: rev })).toBe(k({ opts: o }));
  });
});

describe('Strahl', () => {
  it('trifft den ersten Block und nennt die Fläche', () => {
    const R = tiny();
    // von oben in die Mitte
    expect(raycast(R, [1.5, 10, 1.5], [0, -1, 0])).toEqual({ cell: [1, 1, 1], normal: [0, 1, 0] });
    // von oben neben die Mitte: auf die untere Lage
    expect(raycast(R, [0.5, 10, 0.5], [0, -1, 0])).toEqual({ cell: [0, 0, 0], normal: [0, 1, 0] });
    // von Westen schräg
    const h = raycast(R, [-5, 0.5, 1.5], [1, 0.0001, 0]);
    expect(h).toEqual({ cell: [0, 0, 1], normal: [-1, 0, 0] });
    // daneben
    expect(raycast(R, [10, 10, 10], [0, -1, 0])).toBeNull();
  });

  it('Blöcke über der gezeigten Ebene zählen nicht', () => {
    expect(raycast(tiny(), [1.5, 10, 1.5], [0, -1, 0], 0)).toEqual({ cell: [1, 0, 1], normal: [0, 1, 0] });
  });

  it('schräg wie die Kamera', () => {
    const R = tiny(), d: V3 = [0.5, -0.6, 0.6], n = Math.hypot(...d);
    const h = raycast(R, [-20, 25, -22], d.map(v => v / n) as V3);
    expect(h).not.toBeNull();
    expect(blockAt(R, h!.cell)).not.toBeNull();
  });

  it('Boden', () => {
    expect(groundCell([2.5, 10, -1.5], [0, -1, 0])).toEqual([2, 0, -2]);
    expect(groundCell([0, 10, 0], [0, 1, 0])).toBeNull();
  });
});

import { boxCells, editCells, lineCells, mirrorAxis, mirrored, sphereCells } from '../src/core/brush';
import { blockPattern, patternAtlas, patternIndex, PATTERN_COUNT, TEX } from '../src/core/textures';
import type { StructureDef } from '../src/core/types';

describe('Pinselformen', () => {
  it('Quader, Kugel und Linie', () => {
    expect(boxCells([2, 0, 2], [0, 1, 0])).toHaveLength(18);
    expect(sphereCells([0, 0, 0], 0)).toEqual([[0, 0, 0]]);
    const ball = sphereCells([0, 5, 0], 3);
    expect(ball.length).toBeGreaterThan(100);
    expect(ball.every(c => Math.hypot(c[0], c[1] - 5, c[2]) <= 3.4)).toBe(true);
    const line = lineCells([0, 0, 0], [5, 2, -3]);
    expect(line[0]).toEqual([0, 0, 0]);
    expect(line.at(-1)).toEqual([5, 2, -3]);
    for (let i = 1; i < line.length; i++) expect(Math.max(...line[i].map((v, a) => Math.abs(v - line[i - 1][a])))).toBe(1);
  });

  it('setzt viele Blöcke in einem Schritt und spiegelt quer zur Figur', () => {
    for (const f of ['N', 'E'] as Facing[]) {
      const R = build({ facing: f, pedestal: false });
      const top = R.H; // über der Figur ist alles frei
      const cells = boxCells([0, top, 0], [2, top, 0]);
      const edits = editCells({}, R, R, f, cells.map(c => [c, 'gold_block'] as const));
      expect(Object.keys(edits)).toHaveLength(3);
      const R2 = applyEdits(R, edits, f);
      expect(R2.total).toBe(R.total + 3);
      // nichts zu tun: dieselben Änderungen zurück
      expect(editCells(edits, R, R2, f, cells.map(c => [c, 'gold_block'] as const))).toBe(edits);

      const axis = mirrorAxis(R, f), m = mirrored(R, f, axis, [cells[0]]);
      expect(m).toHaveLength(2);
      const a = gridToFig(R, f, m[0]), b = gridToFig(R, f, m[1]);
      expect(a[0] + b[0]).toBe(axis);
      expect(a[1]).toBe(b[1]);
    }
    // Achse aus den Blöcken: kleinstes plus größtes i
    const R = build({ pedestal: false });
    let lo = Infinity, hi = -Infinity;
    for (let y = 0; y < R.H; y++) for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++)
      if (R.grid[(y * R.D + z) * R.W + x]) { const i = gridToFig(R, 'N', [x, y, z])[0]; lo = Math.min(lo, i); hi = Math.max(hi, i); }
    expect(mirrorAxis(R, 'N')).toBe(lo + hi);
  });
});

describe('Eigenes Bauwerk', () => {
  it('startet leer und wächst mit dem Pinsel', () => {
    const own: StructureDef = {
      kind: 'structure', id: 'eigen-test', name: 'Haus', format: 'own', fileName: 'Haus', bytes: new Uint8Array(),
      W: 1, H: 1, D: 1, palette: [''], data: new Uint16Array(1), blockCount: 0, warnings: [],
    };
    for (const pedestal of [false, true]) {
      const s = { ...buildInput(defaultSettings(cat)), animal: own.id, pedestal };
      const R = buildStatue(own, s);
      expect(R.total).toBe(pedestal ? R.counts[s.pedMat] : 0);
      const cells = boxCells([0, R.origin[1], 0], [3, R.origin[1] + 2, 3]);
      const R2 = applyEdits(R, editCells({}, R, R, 'N', cells.map(c => [c, 'oak_planks'] as const)), 'N');
      expect(R2.counts.oak_planks).toBe(48);
    }
  });
});

describe('Texturen', () => {
  it('ordnet Blöcken passende Muster zu', () => {
    expect(blockPattern('stone_bricks')).toBe(patternIndex('stoneBricks'));
    expect(blockPattern('bricks')).toBe(patternIndex('bricks'));
    expect(blockPattern('oak_planks')).toBe(patternIndex('planks'));
    expect(blockPattern('red_wool')).toBe(patternIndex('wool'));
    expect(blockPattern('red_concrete')).toBe(patternIndex('concrete'));
    expect(blockPattern('gold_block')).toBe(patternIndex('metal'));
    expect(blockPattern('oak_stairs[facing=north]')).toBe(patternIndex('plain'));
    expect(blockPattern('create:shaft')).toBe(patternIndex('plain'));
  });
  it('baut den Atlas mit allen Mustern', () => {
    const a = patternAtlas();
    expect(a.length).toBe(TEX * TEX * PATTERN_COUNT);
    // jedes Muster liegt um die Blockfarbe herum, nicht ganz schwarz oder weiß
    let sum = 0;
    for (const v of a) sum += v;
    expect(sum / a.length).toBeGreaterThan(100);
    expect(sum / a.length).toBeLessThan(150);
  });
});
