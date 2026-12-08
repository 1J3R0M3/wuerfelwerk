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
