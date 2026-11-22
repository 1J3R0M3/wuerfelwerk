import { describe, expect, it } from 'vitest';
import { buildStatue } from '../src/core/voxelize';
import { buildCommands } from '../src/core/commands';
import { stacks } from '../src/core/materials';
import { buildInput, defaultSettings, sanitize, switchAnimal } from '../src/core/settings';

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

describe('Befehle', () => {
  it('bauen genau das Raster nach', () => {
    for (const a of ['cat', 'cow']) {
      const R = buildStatue({ ...buildInput(defaultSettings(a)), hollow: true, facing: 'E' });
      const cmds = buildCommands(R, true);
      expect(cmds.every(c => c.startsWith('/'))).toBe(true);
      expect(Array.from(replay(cmds, R.W, R.H, R.D, R.pal))).toEqual(Array.from(R.grid));
    }
  });
});

describe('Sockel', () => {
  it('eigene Maße werden vergrößert, wenn die Figur nicht passt', () => {
    const R = buildStatue({ ...buildInput(defaultSettings('cow')), pedSize: 'custom', pedW: 5, pedD: 5 });
    expect(R.ped!.adjusted).toBe(true);
    expect(R.ped!.w).toBeGreaterThan(5);
  });
  it('erste Ebene ist voll belegt', () => {
    const R = buildStatue(buildInput(defaultSettings('cat')));
    expect(R.pedH).toBe(1);
    const first = Array.from(R.grid.subarray(0, R.W * R.D));
    expect(first.every(v => v !== 0)).toBe(true);
  });
});

describe('Einstellungen', () => {
  it('kaputte gespeicherte Werte werden ersetzt', () => {
    const s = sanitize({ animal: 'drache', scale: 99, family: 'gold', pedMat: 'constructor', swaps: { Fell: 'nix', Augen: 'gold_block' } });
    expect(s.animal).toBe('cat');
    expect(s.scale).toBe(2.8);
    expect(s.family).toBe('concrete');
    expect(s.pedMat).toBe('stone_bricks');
    expect(s.swaps).toEqual({ Augen: 'gold_block' });
  });
  it('Tierwechsel merkt sich die Auswahl je Tier', () => {
    const s = defaultSettings('cat');
    s.coat = 'calico'; s.swaps = { Fell: 'gold_block' };
    switchAnimal(s, 'cow');
    expect(s.coat).toBe('holstein');
    expect(s.swaps).toEqual({});
    switchAnimal(s, 'cat');
    expect(s.coat).toBe('calico');
    expect(s.swaps).toEqual({ Fell: 'gold_block' });
  });
});

it('Stapel', () => {
  expect(stacks(5)).toBe('5');
  expect(stacks(128)).toBe('2 × 64');
  expect(stacks(130)).toBe('2 × 64 + 2');
});
