/*
 * 3D-Modelle: STL (binär und Text) und OBJ werden hier aus einfachen Körpern erzeugt
 * und müssen beim Umrechnen die erwartete Blockzahl ergeben.
 */
import { describe, expect, it } from 'vitest';
import { MeshError, parseMesh, voxelizeMesh, MESH_ROLE } from '../src/core/mesh';
import { buildStatue } from '../src/core/voxelize';
import { buildInput, defaultSettings, sanitize, switchAnimal } from '../src/core/settings';
import { BUILTIN } from '../src/core/animals';
import { createHandler } from '../src/worker/handler';
import type { MeshDef } from '../src/core/types';

type V = [number, number, number];
type Tri = [V, V, V];

/** Quader mit nach außen zeigenden Flächen (gegen den Uhrzeigersinn von außen gesehen) */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip: string[] = []): Tri[] {
  const p = (a: number, b: number, c: number): V => [a ? x1 : x0, b ? y1 : y0, c ? z1 : z0];
  const quads: [string, V, V, V, V][] = [
    ['-x', p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
    ['+x', p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
    ['-y', p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
    ['+y', p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)],
    ['-z', p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
    ['+z', p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
  ];
  return quads.filter(q => !skip.includes(q[0])).flatMap(([, a, b, c, d]) => [[a, b, c], [a, c, d]] as Tri[]);
}

const flip = (t: Tri[]): Tri[] => t.map(([a, b, c]) => [a, c, b]);
const positions = (t: Tri[]) => Float32Array.from(t.flat(2));

function binarySTL(t: Tri[]) {
  const b = new Uint8Array(84 + 50 * t.length), dv = new DataView(b.buffer);
  b.set(new TextEncoder().encode('solid aber eigentlich binär'), 0);
  dv.setUint32(80, t.length, true);
  t.forEach((tri, i) => tri.flat().forEach((v, c) => dv.setFloat32(84 + i * 50 + 12 + c * 4, v, true)));
  return b;
}

const asciiSTL = (t: Tri[]) => new TextEncoder().encode(
  `solid test\n${t.map(tri => `facet normal 0 0 0\n outer loop\n${tri.map(v => `  vertex ${v.join(' ')}`).join('\n')}\n endloop\nendfacet`).join('\n')}\nendsolid test\n`);

const yUp = { up: 'y' as const, width: 1, length: 1, thin: false };

describe('Einlesen', () => {
  const cube = box(0, 0, 0, 10, 10, 10);

  it('binäre STL, auch mit „solid“ im Kopf', () => {
    const m = parseMesh(binarySTL(cube), 'würfel.stl')!;
    expect(m.format).toBe('stl');
    expect(m.up).toBe('z');
    expect(m.triCount).toBe(12);
    expect(Array.from(m.positions)).toEqual(Array.from(positions(cube)));
  });

  it('Text-STL', () => {
    const m = parseMesh(asciiSTL(cube), 'würfel.stl')!;
    expect(m.triCount).toBe(12);
    expect(Array.from(m.positions)).toEqual(Array.from(positions(cube)));
  });

  it('erkennt STL auch ohne Endung', () => {
    expect(parseMesh(binarySTL(cube), 'datei')?.format).toBe('stl');
    expect(parseMesh(asciiSTL(cube), 'datei')?.format).toBe('stl');
  });

  it('OBJ mit Vierecken, Texturindizes und negativen Indizes', () => {
    const obj = `# Würfel\no w\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nf 1/1 2/1 3/1 4/1\nf -4 -2 -1\n`;
    const m = parseMesh(new TextEncoder().encode(obj), 'w.obj')!;
    expect(m.format).toBe('obj');
    expect(m.up).toBe('y');
    expect(m.triCount).toBe(3);
  });

  it('meldet kaputte und leere Dateien verständlich', () => {
    expect(() => parseMesh(new Uint8Array(100), 'kaputt.stl')).toThrow(MeshError);
    expect(() => parseMesh(binarySTL([]), 'leer.stl')).toThrow(/keine Dreiecke/);
    expect(parseMesh(new Uint8Array([1, 2, 3]), 'irgendwas.bin')).toBeNull();
  });
});

describe('Umrechnen in Blöcke', () => {
  it('Würfel wird voll und genau so hoch wie gewählt', () => {
    const v = voxelizeMesh(positions(box(0, 0, 0, 5, 5, 5)), { ...yUp, height: 8 });
    expect([v.W, v.H, v.D]).toEqual([8, 8, 8]);
    expect(v.count).toBe(512);
    expect(v.openColumns).toBe(0);
  });

  it('nach innen gedrehte Flächen und überlappende Körper', () => {
    expect(voxelizeMesh(positions(flip(box(0, 0, 0, 5, 5, 5))), { ...yUp, height: 8 }).count).toBe(512);
    // zwei Quader, die sich zur Hälfte überlappen: keine Lücke in der Mitte
    const two = [...box(0, 0, 0, 4, 4, 4), ...box(2, 0, 0, 6, 4, 4)];
    const v = voxelizeMesh(positions(two), { ...yUp, height: 4 });
    expect([v.W, v.H, v.D]).toEqual([6, 4, 4]);
    expect(v.count).toBe(6 * 4 * 4);
  });

  it('hohler Körper bleibt innen hohl', () => {
    // Würfel mit Würfel darin, innen umgekehrt: ein Hohlraum von 4×4×4
    const shell = [...box(0, 0, 0, 8, 8, 8), ...flip(box(2, 2, 2, 6, 6, 6))];
    expect(voxelizeMesh(positions(shell), { ...yUp, height: 8 }).count).toBe(512 - 64);
  });

  it('Modell mit Loch wird trotzdem gefüllt', () => {
    const v = voxelizeMesh(positions(box(0, 0, 0, 6, 6, 6, ['+y'])), { ...yUp, height: 6 });
    expect(v.openColumns).toBeGreaterThan(0);
    expect(v.count).toBe(216);
  });

  it('dünne Teile bleiben nur mit „erhalten“', () => {
    // Sockel 8×1×8 mit einer dünnen Wand von 0,2 Einheiten darauf
    const model = [...box(0, 0, 0, 8, 1, 8), ...box(3.9, 1, 0, 4.1, 8, 8)];
    const off = voxelizeMesh(positions(model), { ...yUp, height: 8 });
    const on = voxelizeMesh(positions(model), { ...yUp, height: 8, thin: true });
    expect(off.count).toBe(64);
    expect(on.count).toBeGreaterThan(64 + 7 * 8 - 1);
  });

  it('Achse „oben“ und Breite', () => {
    const tall = box(0, 0, 0, 2, 2, 10); // in z lang
    const z = voxelizeMesh(positions(tall), { ...yUp, up: 'z', height: 10 });
    expect([z.W, z.H, z.D]).toEqual([2, 10, 2]);
    const y = voxelizeMesh(positions(tall), { ...yUp, height: 2 });
    expect([y.W, y.H, y.D]).toEqual([2, 2, 10]);
    const wide = voxelizeMesh(positions(tall), { ...yUp, up: 'z', height: 10, width: 1.5 });
    expect(wide.W).toBe(3);
    expect(() => voxelizeMesh(positions(box(0, 0, 0, 10, 0, 10)), { ...yUp, height: 8 })).toThrow(/flach/);
  });

  it('zu große Modelle werden abgelehnt', () => {
    expect(() => voxelizeMesh(positions(box(0, 0, 0, 100, 1, 1)), { ...yUp, height: 4 })).toThrow(/breit/);
  });
});

describe('Bauen', () => {
  const m = parseMesh(binarySTL(box(0, 0, 0, 10, 10, 20)), 'figur.stl')!;
  const def: MeshDef = { ...m, kind: 'mesh', id: 'modell-test', name: 'Figur', fileName: 'figur.stl', bytes: new Uint8Array(0) };

  it('Standardblock, Sockel, eigener Block', () => {
    const st = { ...buildInput(defaultSettings(def)), meshH: 10 };
    expect(st.opts).toEqual({ up: 'z', thin: 'keep' });
    const R = buildStatue(def, st);
    expect(R.statueH).toBe(10);
    expect(R.roles).toEqual([[MESH_ROLE, 'smooth_stone']]);
    expect(R.counts.smooth_stone).toBe(5 * 5 * 10); // 10 × 10 × 20, z oben, auf 10 Blöcke Höhe
    expect(R.pedH).toBe(1);
    const gold = buildStatue(def, { ...st, swaps: { [MESH_ROLE]: 'gold_block' } });
    expect(gold.counts.gold_block).toBe(250);
  });

  it('Einstellungen je Modell werden gemerkt und geprüft', () => {
    const reg = { ...BUILTIN, [def.id]: def };
    const s = defaultSettings(BUILTIN.cat);
    switchAnimal(s, def.id, reg);
    expect(s.opts).toEqual({ up: 'z', thin: 'keep' });
    s.opts.up = 'y';
    switchAnimal(s, 'cat', reg);
    switchAnimal(s, def.id, reg);
    expect(s.opts.up).toBe('y');
    expect(sanitize({ animal: def.id, opts: { up: 'w' }, meshH: 999 }, reg)).toMatchObject({ opts: { up: 'z', thin: 'keep' }, meshH: 128 });
  });

  it('läuft im Worker-Kern und merkt sich das Modell', () => {
    const handle = createHandler(), st = { ...buildInput(defaultSettings(def)), meshH: 10 };
    const { bytes: _b, ...mesh } = def;
    const first = handle({ n: 1, subject: { kind: 'mesh', key: 'k', mesh }, settings: st, fallback: st });
    expect('R' in first && first.error).toBe(null);
    const again = handle({ n: 2, subject: { kind: 'cached', key: 'k' }, settings: { ...st, meshH: 20 }, fallback: st });
    expect('R' in again && again.R.statueH).toBe(20);
  });
});
