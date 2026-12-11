import { describe, expect, it } from 'vitest';
import { buildStatue } from '../src/core/voxelize';
import { buildCommands } from '../src/core/commands';
import { materialSummary, stacks } from '../src/core/materials';
import { BUILTIN } from '../src/core/animals';
import { buildInput, defaultSettings, sanitize, scaleRange, switchAnimal } from '../src/core/settings';
import type { BuildResult } from '../src/core/types';
import { sample } from './sample';

const cat = BUILTIN.cat, cow = BUILTIN.cow;

/* Befehle wieder in ein Raster zurückspielen und mit dem Original vergleichen */
function replay(cmds: string[], W: number, H: number, D: number, pal: (string | null)[]) {
  const grid = new Uint16Array(W * H * D), idx = new Map(pal.map((id, i) => [`minecraft:${id}`, i]));
  const n = (s: string) => s === '~' ? 0 : +s.slice(1);
  for (const c of cmds) {
    const p = c.replace(/^\//, '').split(' ');
    const [x0, y0, z0] = [n(p[1]) - 1, n(p[2]), n(p[3]) - 1];
    const [x1, y1, z1, id] = p[0] === 'fill' ? [n(p[4]) - 1, n(p[5]), n(p[6]) - 1, p[7]] : [x0, y0, z0, p[4]];
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) grid[(y * D + z) * W + x] = idx.get(id)!;
  }
  return grid;
}

/* Anzahl der Teile, die nicht über Flächen mit der untersten Ebene verbunden sind */
function floatingParts(R: BuildResult) {
  const { W, H, D, grid } = R, seen = new Uint8Array(W * H * D), at = (x: number, y: number, z: number) => (y * D + z) * W + x;
  const stack: [number, number, number][] = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (grid[at(x, 0, z)]) { seen[at(x, 0, z)] = 1; stack.push([x, 0, z]); }
  while (stack.length) {
    const [x, y, z] = stack.pop()!;
    for (const [a, b, c] of [[x + 1, y, z], [x - 1, y, z], [x, y + 1, z], [x, y - 1, z], [x, y, z + 1], [x, y, z - 1]]) {
      if (a < 0 || b < 0 || c < 0 || a >= W || b >= H || c >= D || seen[at(a, b, c)] || !grid[at(a, b, c)]) continue;
      seen[at(a, b, c)] = 1; stack.push([a, b, c]);
    }
  }
  let n = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] && !seen[i]) n++;
  return n;
}

describe('Befehle', () => {
  it('bauen genau das Raster nach', () => {
    for (const def of [cat, cow]) {
      const R = buildStatue(def, { ...buildInput(defaultSettings(def)), hollow: true, facing: 'E' });
      const cmds = buildCommands(R, true);
      expect(cmds.every(c => c.startsWith('/'))).toBe(true);
      expect(Array.from(replay(cmds, R.W, R.H, R.D, R.pal))).toEqual(Array.from(R.grid));
    }
  });
});

describe('Kuh-Optionen', () => {
  const base = { ...buildInput(defaultSettings(cow)), pedestal: false };
  const roles = (opts: Record<string, string>) => buildStatue(cow, { ...base, opts: { ...base.opts, ...opts } }).roles.map(r => r[0]);
  it('liegend ist niedriger als stehend', () => {
    const H = (pose: string) => buildStatue(cow, { ...base, opts: { ...base.opts, pose } }).statueH;
    expect(H('lie')).toBeLessThan(H('stand') - 2);
  });
  it('Euter lässt sich abschalten und fehlt im Liegen', () => {
    expect(roles({})).toContain('Euter');
    expect(roles({ udder: 'no' })).not.toContain('Euter');
    expect(roles({ pose: 'lie' })).not.toContain('Euter');
  });
  it('Kuhglocke bringt Halsband und Glocke in jeder Haltung', () => {
    expect(roles({})).not.toContain('Glocke');
    for (const pose of ['stand', 'graze', 'lie']) expect(roles({ pose, bell: 'bell' })).toEqual(expect.arrayContaining(['Halsband', 'Glocke']));
  });
  it('Unterseite verändert nur die liegende Kuh', () => {
    const grid = (opts: Record<string, string>) => Array.from(buildStatue(cow, { ...base, opts: { ...base.opts, ...opts } }).grid);
    expect(grid({ base: 'round' })).toEqual(grid({ base: 'wide' }));
    expect(grid({ pose: 'lie', base: 'round' })).not.toEqual(grid({ pose: 'lie', base: 'wide' }));
  });
});

describe('Größe je Tier', () => {
  it('die Kuh wird bei größter Größe mindestens 32 Blöcke hoch, die Katze bleibt bei 2,8', () => {
    expect(scaleRange(cat).max).toBe(2.8);
    expect(scaleRange(cow).max).toBe(4);
    const s = { ...buildInput(defaultSettings(cow)), scale: scaleRange(cow).max };
    expect(buildStatue(cow, s).statueH).toBeGreaterThanOrEqual(32);
  });
  it('gespeicherte Größe wird je Tier begrenzt', () => {
    expect(sanitize({ animal: 'cow', scale: 3.3 }, BUILTIN).scale).toBe(3.3);
    expect(sanitize({ animal: 'cat', scale: 3.3 }, BUILTIN).scale).toBe(2.8);
  });
  it('Wechsel von großer Kuh zur Katze begrenzt die Größe', () => {
    const s = defaultSettings(cow);
    s.scale = 3.3;
    switchAnimal(s, 'cat', BUILTIN);
    expect(s.scale).toBe(2.8);
  });
});

describe('Breite und Länge', () => {
  const base = { ...buildInput(defaultSettings(cow)), scale: 3, pedestal: false };
  it('stauchen die Figur, die Höhe bleibt', () => {
    const R = buildStatue(cow, base), S = buildStatue(cow, { ...base, length: 0.6, width: 0.8 });
    expect(S.statueH).toBe(R.statueH);
    expect(S.statueL).toBeLessThan(R.statueL * 0.7);
    expect(S.statueW).toBeLessThan(R.statueW);
    expect(S.D).toBe(S.statueL);
  });
  it('Maße der Figur passen zur Drehung', () => {
    const R = buildStatue(cow, { ...base, facing: 'E' });
    expect([R.W, R.D]).toEqual([R.statueL, R.statueW]);
  });
  it('gestauchte Figur hat keine schwebenden Teile', () => {
    for (const s of sample(20, 3)) {
      const st = { ...s, width: 0.5, length: 1.5, hollow: false };
      expect(floatingParts(buildStatue(BUILTIN[s.animal], st))).toBe(0);
    }
  });
  it('gespeicherte Werte werden begrenzt', () => {
    const s = sanitize({ animal: 'cow', width: 9, length: 0.1 }, BUILTIN);
    expect([s.width, s.length]).toEqual([1.5, 0.5]);
  });
});

describe('schwebende Teile', () => {
  it('lange Hörner bei kleiner Größe: ohne Verbinden schwebt etwas, mit Verbinden nicht', () => {
    const s = { ...buildInput(defaultSettings(cow)), opts: { ...cow.defaults.opts, horns: 'long' }, pedestal: false };
    expect(floatingParts(buildStatue(cow, s, { connect: false }))).toBeGreaterThan(0);
    expect(floatingParts(buildStatue(cow, s))).toBe(0);
  });
  it('in keiner Stichprobe schwebt ein Block', () => {
    for (const s of sample(60, 7)) expect(floatingParts(buildStatue(BUILTIN[s.animal], { ...s, hollow: false }))).toBe(0);
  });
});

describe('Sockel', () => {
  it('eigene Maße werden vergrößert, wenn die Figur nicht passt', () => {
    const R = buildStatue(cow, { ...buildInput(defaultSettings(cow)), pedSize: 'custom', pedW: 5, pedD: 5 });
    expect(R.ped!.adjusted).toBe(true);
    expect(R.ped!.w).toBeGreaterThan(5);
  });
  /** Kleinstes und größtes x und z der Figur (ohne Sockel) im Raster */
  const figBox = (R: ReturnType<typeof buildStatue>) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let y = R.pedH; y < R.H; y++) for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++) {
      if (!R.grid[(y * R.D + z) * R.W + x]) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    return { x0, x1, z0, z1 };
  };
  const custom = (facing: 'N' | 'E' | 'S' | 'W', pedX: number, pedZ: number, pedShape: 'rect' | 'round' = 'rect') =>
    buildStatue(cat, { ...buildInput(defaultSettings(cat)), facing, pedShape, pedSize: 'custom', pedW: 24, pedD: 24, pedX, pedZ });

  it('eigene Maße: die Figur lässt sich in jeder Blickrichtung nach Osten und Süden verschieben', () => {
    for (const f of ['N', 'E', 'S', 'W'] as const) {
      const mid = custom(f, 0, 0), moved = custom(f, 3, -2);
      expect(mid.ped!.x).toBe(0);
      expect(moved.ped!.x).toBe(3);
      expect(moved.ped!.z).toBe(-2);
      expect([moved.W, moved.D]).toEqual([mid.W, mid.D]);
      const a = figBox(mid), b = figBox(moved);
      expect(b.x0 - a.x0).toBe(3);
      expect(b.z0 - a.z0).toBe(-2);
    }
  });
  it('eigene Maße: weiter als bis zum Rand geht es nicht', () => {
    for (const f of ['N', 'E', 'S', 'W'] as const) {
      const R = custom(f, 30, -30), box = figBox(R);
      expect(R.ped!.x).toBe(R.ped!.room!.x[1]);
      expect(R.ped!.z).toBe(R.ped!.room!.z[0]);
      expect(box.x1).toBe(R.W - 1);
      expect(box.z0).toBe(0);
      expect(R.ped!.w).toBe(24);
    }
  });
  it('eigene Maße, rund und verschoben: unter jeder Spalte der Figur liegt Sockel', () => {
    const R = custom('E', 4, 3, 'round'), top = R.pedH - 1;
    for (let y = R.pedH; y < R.H; y++) for (let z = 0; z < R.D; z++) for (let x = 0; x < R.W; x++)
      if (R.grid[(y * R.D + z) * R.W + x]) expect(R.grid[(top * R.D + z) * R.W + x]).not.toBe(0);
  });
  it('automatische Größe ignoriert die Verschiebung', () => {
    const a = buildStatue(cat, buildInput(defaultSettings(cat)));
    const b = buildStatue(cat, { ...buildInput(defaultSettings(cat)), pedX: 5, pedZ: 5 });
    expect(Array.from(b.grid)).toEqual(Array.from(a.grid));
    expect(b.ped!.x).toBeUndefined();
  });
  it('erste Ebene ist voll belegt', () => {
    const R = buildStatue(cat, buildInput(defaultSettings(cat)));
    expect(R.pedH).toBe(1);
    expect(Array.from(R.grid.subarray(0, R.W * R.D)).every(v => v !== 0)).toBe(true);
  });
});

describe('Einstellungen', () => {
  it('kaputte gespeicherte Werte werden ersetzt', () => {
    const s = sanitize({ animal: 'drache', opts: { pose: 'fliegt' }, scale: 99, family: 'gold', pedMat: 'constructor', swaps: { Fell: 'nix', Augen: 'gold_block' } }, BUILTIN);
    expect(s.animal).toBe('cat');
    expect(s.opts).toEqual({ pose: 'sit', tail: 'wrap', base: 'flat' });
    expect(s.scale).toBe(2.8);
    expect(s.family).toBe('concrete');
    expect(s.pedMat).toBe('stone_bricks');
    expect(s.swaps).toEqual({ Augen: 'gold_block' });
  });
  it('Einstellungen der ersten Version werden übernommen', () => {
    const v1 = { animal: 'cow', pose: 'graze', tail: 'side', horns: 'long', base: 'wide', coat: 'angus', eyes: 'black', scale: 1.5,
      per: { cat: { pose: 'lie', tail: 'up', coat: 'calico', eyes: 'yellow', swaps: { Fell: 'gold_block' } } }, swaps: {} };
    const s = sanitize(v1, BUILTIN);
    expect(s.animal).toBe('cow');
    expect(s.opts).toEqual({ pose: 'graze', tail: 'side', horns: 'long', udder: 'yes', bell: 'none', base: 'flat' });
    expect(s.coat).toBe('angus');
    expect(s.scale).toBe(1.5);
    expect(s.per.cat).toEqual({ opts: { pose: 'lie', tail: 'up', base: 'wide' }, coat: 'calico', eyes: 'yellow', swaps: { Fell: 'gold_block' }, swapBy: 'block', partSwaps: {} });
  });
  it('Tierwechsel merkt sich die Auswahl je Tier', () => {
    const s = defaultSettings(cat);
    s.coat = 'calico'; s.opts.pose = 'lie'; s.swaps = { Fell: 'gold_block' };
    switchAnimal(s, 'cow', BUILTIN);
    expect(s.coat).toBe('holstein');
    expect(s.opts).toEqual({ pose: 'stand', tail: 'hang', horns: 'short', udder: 'yes', bell: 'none', base: 'flat' });
    expect(s.swaps).toEqual({});
    switchAnimal(s, 'cat', BUILTIN);
    expect(s.coat).toBe('calico');
    expect(s.opts.pose).toBe('lie');
    expect(s.swaps).toEqual({ Fell: 'gold_block' });
  });
});

it('Stacks', () => {
  expect(stacks(1)).toBe('1 Block');
  expect(stacks(5)).toBe('5 Blöcke');
  expect(stacks(64)).toBe('1 Stack');
  expect(stacks(128)).toBe('2 Stacks');
  expect(stacks(130)).toBe('2 Stacks + 2');
  expect(stacks(6919)).toBe('108 Stacks + 7');
});

it('Materialübersicht zählt Stacks je Blockart', () => {
  const R = buildStatue(cow, buildInput(defaultSettings(cow)));
  const m = materialSummary(R);
  expect(m.total).toBe(R.total);
  expect(m.slots).toBe(m.items.reduce((a, i) => a + Math.ceil(i.n / 64), 0));
  expect(m.slots).toBeGreaterThanOrEqual(Math.ceil(R.total / 64));
  expect(m.boxes).toBe(Math.ceil(m.slots / 27));
  expect(m.items.reduce((a, i) => a + i.share, 0)).toBeCloseTo(100);
});
