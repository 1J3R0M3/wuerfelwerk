/*
 * Schritt 5: Berechnung im Web Worker und Dreiecksnetze für die Three.js-Vorschau.
 * Der Worker-Kern läuft hier direkt in Node; die Ergebnisse müssen genau denen ohne Worker entsprechen.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN } from '../src/core/animals';
import { loadTemplate } from '../src/core/template';
import { buildInput, defaultSettings } from '../src/core/settings';
import type { BuildResult, StructureDef } from '../src/core/types';
import { buildStatue } from '../src/core/voxelize';
import { Builder } from '../src/lib/builder.svelte';
import { FACES, groundMesh, statueMesh, WORLD_PAD } from '../src/render/mesh';
import { createHandler, type BuildReply } from '../src/worker/handler';
import { sample } from './sample';

const fallback = buildInput(defaultSettings(BUILTIN.cat));
const same = (a: BuildResult, b: BuildResult) => {
  expect([a.W, a.H, a.D, a.total, a.statueH, a.pedH]).toEqual([b.W, b.H, b.D, b.total, b.statueH, b.pedH]);
  expect(a.pal).toEqual(b.pal);
  expect(Array.from(a.grid)).toEqual(Array.from(b.grid));
  expect(a.counts).toEqual(b.counts);
  expect(a.roles).toEqual(b.roles);
  expect(a.ped).toEqual(b.ped);
};
const ok = (r: BuildReply) => {
  if (!('R' in r)) throw new Error('Worker kennt das Bauwerk nicht');
  return r;
};

const pig = JSON.parse(readFileSync(new URL('../beispiele/schwein.wuerfelwerk.json', import.meta.url), 'utf8'));

function smallStructure(): StructureDef {
  const W = 3, H = 2, D = 2, data = new Uint16Array(W * H * D);
  data[0] = 1;
  data[(1 * D + 1) * W + 2] = 2;
  return {
    kind: 'structure', id: 'bau-test', fileName: 'test.schem', bytes: new Uint8Array(4), format: 'schem', name: 'Test',
    W, H, D, palette: ['', 'stone', 'oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]'], data, blockCount: 2, warnings: [],
  };
}

describe('Worker-Kern', () => {
  it('mitgelieferte Tiere: gleiches Raster wie ohne Worker (30 Stichproben)', () => {
    const handle = createHandler();
    sample(30, 5).forEach((st, n) => {
      const r = ok(handle({ n, subject: { kind: 'builtin', id: st.animal }, settings: st, fallback }));
      expect(r.n).toBe(n);
      expect(r.error).toBeNull();
      same(r.R, buildStatue(BUILTIN[st.animal], st));
    });
  }, 20_000); // baut 60 Statuen: allein gut 2 s, neben den anderen Testdateien auch mal über 5 s

  it('eigene Vorlage: einmal mit Inhalt, danach reicht der Schlüssel', () => {
    const loaded = loadTemplate(pig);
    if (!loaded.ok) throw new Error(loaded.errors.join('\n'));
    const def = loaded.def, handle = createHandler();
    const st = { ...buildInput(defaultSettings(def)), scale: 1.5, facing: 'E' as const };
    const first = ok(handle({ n: 1, subject: { kind: 'template', key: 'schwein#1', source: def.source }, settings: st, fallback }));
    same(first.R, buildStatue(def, st));
    const again = ok(handle({ n: 2, subject: { kind: 'cached', key: 'schwein#1' }, settings: { ...st, hollow: true }, fallback }));
    same(again.R, buildStatue(def, { ...st, hollow: true }));
  });

  it('Bauwerk mit gedrehten Treppen und Sockel', () => {
    const S = smallStructure(), handle = createHandler();
    const { bytes: _b, ...structure } = S;
    const st = { ...buildInput(defaultSettings(S)), facing: 'W' as const, pedestal: true };
    same(ok(handle({ n: 1, subject: { kind: 'structure', key: 'bau#1', structure }, settings: st, fallback })).R, buildStatue(S, st));
  });

  it('unbekannter Schlüssel: Worker bittet um den Inhalt', () => {
    const r = createHandler()({ n: 4, subject: { kind: 'cached', key: 'weg#9' }, settings: fallback, fallback });
    expect(r).toEqual({ n: 4, missing: 'weg#9' });
  });

  it('vergisst alte Bauwerke, wenn zu viele geladen werden', () => {
    const S = smallStructure(), handle = createHandler();
    const { bytes: _b, ...structure } = S;
    const st = buildInput(defaultSettings(S));
    for (let i = 0; i < 8; i++) handle({ n: i, subject: { kind: 'structure', key: `bau#${i}`, structure }, settings: st, fallback });
    expect('missing' in handle({ n: 9, subject: { kind: 'cached', key: 'bau#0' }, settings: st, fallback })).toBe(true);
    expect('R' in handle({ n: 10, subject: { kind: 'cached', key: 'bau#7' }, settings: st, fallback })).toBe(true);
  });

  it('scheiternde Vorlage: Katze und Fehlermeldung', () => {
    const broken = structuredClone(pig);
    broken.parts = [];
    const r = ok(createHandler()({ n: 1, subject: { kind: 'template', key: 'kaputt#1', source: broken }, settings: buildInput(defaultSettings(BUILTIN.cat)), fallback }));
    expect(r.error).toBeTruthy();
    same(r.R, buildStatue(BUILTIN.cat, fallback));
  });
});

describe('Builder ohne Worker (z. B. alter Browser)', () => {
  it('rechnet direkt und überspringt unveränderte Anfragen', () => {
    const st = buildInput(defaultSettings(BUILTIN.cow));
    const b = new Builder(BUILTIN.cow, st);
    expect(b.usesWorker).toBe(false);
    const first = b.built;
    same(first.R, buildStatue(BUILTIN.cow, st));
    b.request(BUILTIN.cow, { ...st });
    expect(b.built).toBe(first);
    b.request(BUILTIN.cow, { ...st, scale: 2 });
    same(b.built.R, buildStatue(BUILTIN.cow, { ...st, scale: 2 }));
    expect(b.busy).toBe(false);
  });
});

/* ---------- Dreiecksnetze ---------- */

/** sichtbare Flächen zählen, unabhängig vom Netz-Code */
function visibleFaces(R: BuildResult, maxY: number) {
  const { W, D, grid } = R, at = (x: number, y: number, z: number) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y <= maxY && grid[(y * D + z) * W + x] !== 0;
  let n = 0;
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++)
    if (at(x, y, z)) for (const f of FACES) if (!at(x + f.n[0], y + f.n[1], z + f.n[2])) n++;
  return n;
}

describe('Netz der Statue', () => {
  const R = buildStatue(BUILTIN.cat, { ...fallback, pedestal: true });

  it('enthält genau die sichtbaren Flächen, ohne Unterseiten', () => {
    const m = statueMesh(R);
    expect(m.faces).toBe(visibleFaces(R, R.H - 1));
    expect(m.pos.length).toBe(m.faces * 12);
    expect(m.index.length).toBe(m.faces * 6);
    expect(Math.max(...m.index)).toBe(m.faces * 4 - 1);
    // alle Ecken innerhalb des Bauwerks
    for (let i = 0; i < m.pos.length; i += 3) {
      expect(m.pos[i]).toBeGreaterThanOrEqual(0); expect(m.pos[i]).toBeLessThanOrEqual(R.W);
      expect(m.pos[i + 1]).toBeGreaterThanOrEqual(0); expect(m.pos[i + 1]).toBeLessThanOrEqual(R.H);
    }
  });

  it('jede Fläche liegt am richtigen Block, mit Ecken und Farbe wie in FACES', () => {
    const R2 = buildStatue(BUILTIN.cow, { ...buildInput(defaultSettings(BUILTIN.cow)), hollow: true, facing: 'E' });
    const { W, D, grid } = R2, want = new Set<string>(), got = new Set<string>();
    const at = (x: number, y: number, z: number) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < R2.H && grid[(y * D + z) * W + x] !== 0;
    for (let y = 0; y < R2.H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (at(x, y, z))
      FACES.forEach((f, fi) => { if (!at(x + f.n[0], y + f.n[1], z + f.n[2])) want.add(f.c.map(c => [x + c[0], y + c[1], z + c[2]].join(',')).join(' ') + '|' + fi + '|' + grid[(y * D + z) * W + x]); });
    const m = statueMesh(R2), colorOf = new Map<string, number>();
    for (let f = 0; f < m.faces; f++) {
      const corners = [0, 1, 2, 3].map(c => Array.from(m.pos.subarray(f * 12 + c * 3, f * 12 + c * 3 + 3)));
      // Fläche und Block aus den Ecken zurückgewinnen
      const fi = FACES.findIndex(fd => { const base = corners[0].map((v, i) => v - fd.c[0][i]); return fd.c.every((c, ci) => c.every((v, i) => base[i] + v === corners[ci][i])) && at(base[0], base[1], base[2]) && !at(base[0] + fd.n[0], base[1] + fd.n[1], base[2] + fd.n[2]); });
      expect(fi).toBeGreaterThanOrEqual(0);
      const b = corners[0].map((v, i) => v - FACES[fi].c[0][i]), p = grid[(b[1] * D + b[2]) * W + b[0]];
      got.add(corners.map(c => c.join(',')).join(' ') + '|' + fi + '|' + p);
      const key = `${p}|${fi}`, rgb = m.col[f * 12] * 65536 + m.col[f * 12 + 1] * 256 + m.col[f * 12 + 2];
      if (colorOf.has(key)) expect(rgb).toBe(colorOf.get(key));
      else colorOf.set(key, rgb);
    }
    expect(got).toEqual(want);
  });

  it('Flächen zeigen nach außen (gegen den Uhrzeigersinn von außen)', () => {
    for (const f of FACES) {
      const [a, b, c] = f.c, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
      expect([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]).toEqual([...f.n]);
    }
  });

  it('Schnitt: nur bis zur Ebene, ihre Oberseite ist markiert', () => {
    const y = R.pedH + 3, m = statueMesh(R, y, true);
    expect(m.faces).toBe(visibleFaces(R, y));
    let marked = 0;
    for (let f = 0; f < m.faces; f++) {
      expect(m.pos[f * 12 + 1]).toBeLessThanOrEqual(y + 1);
      if (m.hl[f * 4]) { marked++; for (let c = 0; c < 4; c++) expect(m.pos[f * 12 + c * 3 + 1]).toBe(y + 1); }
    }
    let cells = 0;
    for (let i = y * R.W * R.D; i < (y + 1) * R.W * R.D; i++) if (R.grid[i]) cells++;
    expect(marked).toBe(cells);
  });

  it('dunkle Blöcke bleiben sichtbar, Seiten sind dunkler als Oberseiten', () => {
    const black = buildStatue(BUILTIN.cat, { ...fallback, swaps: { Fell: 'black_concrete' } });
    const m = statueMesh(black);
    for (let i = 0; i < m.col.length; i += 3) expect(m.col[i]).toBeGreaterThanOrEqual(15);
    const tops: number[] = [], sides: number[] = [];
    for (let f = 0; f < m.faces; f++) {
      const ys = [0, 1, 2, 3].map(c => m.pos[f * 12 + c * 3 + 1]);
      (ys.every(v => v === ys[0]) ? tops : sides).push(m.col[f * 12]);
    }
    expect(Math.max(...sides)).toBeLessThan(Math.max(...tops) + 1);
  });
});

describe('Netz der Flachland-Welt', () => {
  it('Grasdecke mit Rand, vier Schichten an den Seiten', () => {
    const m = groundMesh(10, 6), tiles = (10 + 2 * WORLD_PAD) * (6 + 2 * WORLD_PAD), perim = 2 * (30 + 26);
    expect(m.faces).toBe(tiles + perim * 5);
    let minY = 0;
    for (let i = 1; i < m.pos.length; i += 3) minY = Math.min(minY, m.pos[i]);
    expect(minY).toBe(-4);
  });

  it('große Bauwerke: Grasdecke als eine Fläche, Kantenlinien über uv', () => {
    const m = groundMesh(400, 300);
    expect(m.faces).toBe(1 + 2 * (420 + 320) * 5);
    expect(Math.max(...m.uv.subarray(0, 8))).toBe(420);
  });
});
