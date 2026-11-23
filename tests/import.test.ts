/*
 * Import: Testdateien in allen Formaten werden hier nach den Formatbeschreibungen erzeugt
 * und müssen beim Einlesen genau das ursprüngliche Bauwerk ergeben.
 */
import { describe, expect, it } from 'vitest';
import { gzip } from '../src/core/gzip';
import { LongArray, readNBT, tag, writeNBT, type T } from '../src/core/nbt';
import { importStructure, type Imported } from '../src/core/import';
import { nearestBlock } from '../src/core/import/vox';
import { rotateState } from '../src/core/blockstate';
import { blockInfo, fullId } from '../src/core/blockinfo';
import { buildStatue } from '../src/core/voxelize';
import { buildCommands } from '../src/core/commands';
import { buildInput, defaultSettings, sanitize, switchAnimal } from '../src/core/settings';
import { BUILTIN } from '../src/core/animals';
import type { StructureDef } from '../src/core/types';

type Cell = [x: number, y: number, z: number, state: string];
const W = 3, H = 2, D = 4;
const CELLS: Cell[] = [
  [0, 0, 0, 'stone'],
  [2, 0, 3, 'oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]'],
  [1, 0, 1, 'stone'],
  [1, 1, 2, 'white_wool'],
  [0, 1, 3, 'oak_fence[east=true,north=false,south=false,waterlogged=false,west=false]'],
];
const sorted = (c: string[]) => [...c].sort();
const expected = sorted(CELLS.map(c => c.join(',')));

function cellsOf(im: Imported, dx = 0, dy = 0, dz = 0) {
  const out: string[] = [];
  for (let y = 0; y < im.H; y++) for (let z = 0; z < im.D; z++) for (let x = 0; x < im.W; x++) {
    const p = im.data[(y * im.D + z) * im.W + x];
    if (p) out.push([x + dx, y + dy, z + dz, im.palette[p]].join(','));
  }
  return sorted(out);
}

const props = (state: string): Record<string, T> | null => {
  const m = state.match(/\[(.*)\]$/);
  return m ? Object.fromEntries(m[1].split(',').map(p => { const [k, v] = p.split('='); return [k, tag.string(v)]; })) : null;
};
const paletteEntry = (state: string) => {
  const p = props(state), name = 'minecraft:' + state.split('[')[0];
  return tag.compound(p ? { Name: tag.string(name), Properties: tag.compound(p) } : { Name: tag.string(name) });
};
const varints = (vals: number[]) => {
  const out: number[] = [];
  for (let v of vals) { while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v >>>= 7; } out.push(v); }
  return new Uint8Array(out);
};

/** WorldEdit-Schematic v2 (Version 3 legt alles unter Blocks ab) */
function makeSchem(version: 2 | 3, pad = 0) {
  const w = W + pad, h = H + pad, d = D + pad;
  const states = ['minecraft:air', ...new Set(CELLS.map(c => 'minecraft:' + c[3]))];
  // für Tests mit vielen Einträgen: Palette künstlich vergrößern, damit Varints mehrere Bytes brauchen
  for (let i = 0; i < 200; i++) states.push(`minecraft:test_block_${i}`);
  const idx = new Map(states.map((s, i) => [s, i]));
  const vals = new Array(w * h * d).fill(0);
  for (const [x, y, z, s] of CELLS) vals[x + z * w + y * w * d] = idx.get('minecraft:' + s)!;
  vals[vals.length - 1] = idx.get('minecraft:test_block_199')!;
  const palette = tag.compound(Object.fromEntries(states.map((s, i) => [s, tag.int(i)])));
  const dims = { Width: tag.short(w), Height: tag.short(h), Length: tag.short(d) };
  if (version === 2) return writeNBT('Schematic', { Version: tag.int(2), DataVersion: tag.int(3700), ...dims, Palette: palette, PaletteMax: tag.int(states.length), BlockData: tag.byteArray(varints(vals)), Metadata: tag.compound({ Name: tag.string('Testhaus'), Author: tag.string('Tester') }) });
  return writeNBT('', { Schematic: tag.compound({ Version: tag.int(3), DataVersion: tag.int(3700), ...dims, Blocks: tag.compound({ Palette: palette, Data: tag.byteArray(varints(vals)) }) }) });
}

/** Bits wie Litematica packen: fortlaufend, Werte dürfen über Long-Grenzen gehen */
function pack(vals: number[], paletteLen: number) {
  const bits = Math.max(2, 32 - Math.clz32(paletteLen - 1)), longs = Math.ceil(vals.length * bits / 64), w = new Uint32Array(longs * 2);
  vals.forEach((v, n) => {
    for (let b = 0; b < bits; b++) if ((v >>> b) & 1) { const bit = n * bits + b; w[bit >>> 5] |= 1 << (bit & 31); }
  });
  return new LongArray(w);
}

function makeLitematic() {
  // Region A: Ebene y = 0, normale Größe. Region B: Ebene y = 1, mit negativer Größe angegeben.
  const region = (pos: [number, number, number], size: [number, number, number], y: number) => {
    const sx = Math.abs(size[0]), sz = Math.abs(size[2]);
    const states = ['air', ...new Set(CELLS.filter(c => c[1] === y).map(c => c[3]))];
    for (let i = 0; i < 40; i++) states.push(`test_block_${i}`); // > 32 Einträge: 6 Bit je Block, Werte über Long-Grenzen
    const vals = new Array(sx * sz).fill(0);
    for (const [x, cy, z, s] of CELLS) if (cy === y) vals[z * sx + x] = states.indexOf(s);
    return tag.compound({
      Position: tag.compound({ x: tag.int(pos[0]), y: tag.int(pos[1]), z: tag.int(pos[2]) }),
      Size: tag.compound({ x: tag.int(size[0]), y: tag.int(size[1]), z: tag.int(size[2]) }),
      BlockStatePalette: tag.list('compound', states.map(paletteEntry)),
      BlockStates: tag.longArray(pack(vals, states.length)),
    });
  };
  return writeNBT('', {
    Version: tag.int(6), MinecraftDataVersion: tag.int(3700),
    Metadata: tag.compound({ Name: tag.string('Litehaus'), Author: tag.string('Tester') }),
    Regions: tag.compound({ unten: region([10, 64, 10], [3, 1, 4], 0), oben: region([12, 65, 13], [-3, 1, -4], 1) }),
  });
}

function makeStructure() {
  const states = ['air', ...new Set(CELLS.map(c => c[3]))];
  return writeNBT('', {
    DataVersion: tag.int(3700),
    size: tag.list('int', [tag.int(W), tag.int(H), tag.int(D)]),
    palette: tag.list('compound', states.map(paletteEntry)),
    blocks: tag.list('compound', CELLS.map(([x, y, z, s]) => tag.compound({ pos: tag.list('int', [tag.int(x), tag.int(y), tag.int(z)]), state: tag.int(states.indexOf(s)) }))),
    entities: tag.list('compound', []),
  });
}

const run = (b: Uint8Array, name: string) => importStructure(b, name);
async function ok(b: Uint8Array, name: string) {
  const r = await run(b, name);
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.imported;
}

describe('NBT', () => {
  it('liest, was es schreibt', () => {
    const b = writeNBT('x', { a: tag.byte(-3), b: tag.short(300), c: tag.int(-70000), d: tag.long(-5n), e: tag.float(1.5), f: tag.double(-2.25),
      g: tag.string('Grüße'), h: tag.list('int', [tag.int(1), tag.int(2)]), i: tag.intArray([7, -8]), j: tag.longArray(new LongArray(new Uint32Array([1, 2]))),
      k: tag.list('compound', []), l: tag.byteArray(new Uint8Array([255, 1])) });
    const { name, value } = readNBT(b);
    expect(name).toBe('x');
    expect(value).toMatchObject({ a: -3, b: 300, c: -70000, d: -5n, e: 1.5, f: -2.25, g: 'Grüße', h: [1, 2], k: [] });
    expect(Array.from(value.i as Int32Array)).toEqual([7, -8]);
    expect(Array.from((value.j as LongArray).words)).toEqual([1, 2]);
    expect(Array.from(value.l as Int8Array)).toEqual([-1, 1]);
  });
  it('lehnt abgeschnittene Dateien ab', () => {
    const b = writeNBT('', { a: tag.string('Hallo') });
    expect(() => readNBT(b.slice(0, b.length - 3))).toThrow(/unvollständig/);
  });
});

describe('Import', () => {
  it('.schem Version 2 (gzip)', async () => {
    const im = await ok(await gzip(makeSchem(2)), 'haus.schem');
    expect(im.format).toBe('schem');
    expect(im.name).toBe('Testhaus');
    expect(im.author).toBe('Tester');
    // der Testblock in der letzten Ecke gehört dazu
    expect(cellsOf(im).filter(c => !c.includes('test_block'))).toEqual(expected);
  });
  it('.schem Version 3 und leere Ränder werden abgeschnitten', async () => {
    const im = await ok(await gzip(makeSchem(3)), 'haus.schem');
    expect(cellsOf(im).filter(c => !c.includes('test_block'))).toEqual(expected);
  });
  it('.litematic mit zwei Regionen, eine mit negativer Größe', async () => {
    const im = await ok(await gzip(makeLitematic()), 'haus.litematic');
    expect(im.format).toBe('litematic');
    expect(im.name).toBe('Litehaus');
    expect(cellsOf(im)).toEqual(expected);
    expect(im.warnings.join(' ')).toMatch(/2 Regionen/);
  });
  it('.nbt aus dem Strukturblock, auch ohne gzip', async () => {
    for (const bytes of [await gzip(makeStructure()), makeStructure()]) {
      const im = await ok(bytes, 'mein_haus.nbt');
      expect(im.format).toBe('nbt');
      expect(im.name).toBe('mein_haus');
      expect(cellsOf(im)).toEqual(expected);
    }
  });
  it('.vox: Achsen umrechnen, Farben zuordnen, Durchsichtiges weglassen', async () => {
    const rgba = new Uint8Array(1024);
    const setColor = (i: number, hex: string, a = 255) => { const n = parseInt(hex.slice(1), 16); rgba.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, a], (i - 1) * 4); };
    setColor(1, blockInfo('red_concrete').hex);
    setColor(2, blockInfo('gold_block').hex);
    setColor(3, '#ffffff', 0);
    // Modell 2 × 3 × 2 (x, Tiefe y, Höhe z); Voxel: [x, y, z, Farbe]
    const vox: number[][] = [[0, 0, 0, 1], [1, 2, 0, 1], [1, 2, 1, 2], [0, 1, 1, 3]];
    const chunk = (id: string, body: Uint8Array, children = new Uint8Array()) => {
      const h = new Uint8Array(12 + body.length + children.length), dv = new DataView(h.buffer);
      h.set([...id].map(c => c.charCodeAt(0)));
      dv.setInt32(4, body.length, true); dv.setInt32(8, children.length, true);
      h.set(body, 12); h.set(children, 12 + body.length);
      return h;
    };
    const i32 = (...v: number[]) => { const b = new Uint8Array(v.length * 4), dv = new DataView(b.buffer); v.forEach((x, i) => dv.setInt32(i * 4, x, true)); return b; };
    const xyzi = new Uint8Array([...i32(vox.length), ...vox.flat()]);
    const kids = new Uint8Array([...chunk('SIZE', i32(2, 3, 2)), ...chunk('XYZI', xyzi), ...chunk('RGBA', rgba)]);
    const file = new Uint8Array([...'VOX '].map(c => c.charCodeAt(0)).concat([150, 0, 0, 0]).concat([...chunk('MAIN', new Uint8Array(), kids)]));
    const im = await ok(file, 'figur.vox');
    expect(im.format).toBe('vox');
    // vox (x, y, z) → Minecraft (x, z, Tiefe − 1 − y); danach werden leere Ränder abgeschnitten
    expect(cellsOf(im)).toEqual(sorted(['0,0,2,red_concrete', '1,0,0,red_concrete', '1,1,0,gold_block']));
    expect(im.warnings.join(' ')).toMatch(/1 durchsichtige/);
  });
  it('verständliche Fehler', async () => {
    const r1 = await run(new TextEncoder().encode('Hallo Welt'), 'x.schem');
    expect(!r1.ok && r1.errors[0]).toMatch(/Keine NBT-Datei/);
    const legacy = writeNBT('Schematic', { Width: tag.short(1), Height: tag.short(1), Length: tag.short(1), Blocks: tag.byteArray(new Uint8Array([1])), Data: tag.byteArray(new Uint8Array([0])), Materials: tag.string('Alpha') });
    const r2 = await run(legacy, 'alt.schematic');
    expect(!r2.ok && r2.errors[0]).toMatch(/vor Minecraft 1\.13/);
    const r3 = await run(new Uint8Array([0x1f, 0x8b, 1, 2, 3]), 'kaputt.schem');
    expect(!r3.ok && r3.errors[0]).toMatch(/beschädigt/);
    const air = writeNBT('', { size: tag.list('int', [tag.int(1), tag.int(1), tag.int(1)]), palette: tag.list('compound', [paletteEntry('air')]),
      blocks: tag.list('compound', [tag.compound({ pos: tag.list('int', [tag.int(0), tag.int(0), tag.int(0)]), state: tag.int(0) })]) });
    const r4 = await run(air, 'luft.nbt');
    expect(!r4.ok && r4.errors[0]).toMatch(/nur Luft/);
  });
});

describe('Blockzustände drehen', () => {
  it('Richtungen, Achsen, Schilder, Zäune, Schienen', () => {
    expect(rotateState('oak_stairs[facing=north,half=bottom]', 1)).toBe('oak_stairs[facing=east,half=bottom]');
    expect(rotateState('oak_stairs[facing=north,half=bottom]', 3)).toBe('oak_stairs[facing=west,half=bottom]');
    expect(rotateState('oak_log[axis=x]', 1)).toBe('oak_log[axis=z]');
    expect(rotateState('oak_log[axis=y]', 1)).toBe('oak_log[axis=y]');
    expect(rotateState('oak_sign[rotation=14]', 1)).toBe('oak_sign[rotation=2]');
    expect(rotateState('oak_fence[east=true,north=false,south=false,west=true]', 1)).toBe('oak_fence[south=true,east=false,west=false,north=true]');
    expect(rotateState('rail[shape=north_east]', 1)).toBe('rail[shape=south_east]');
    expect(rotateState('rail[shape=north_south]', 1)).toBe('rail[shape=east_west]');
    expect(rotateState('rail[shape=east_west]', 1)).toBe('rail[shape=north_south]');
    expect(rotateState('rail[shape=ascending_north]', 2)).toBe('rail[shape=ascending_south]');
    expect(rotateState('stone', 1)).toBe('stone');
    expect(rotateState('lever[face=floor,facing=south]', 4)).toBe('lever[face=floor,facing=south]');
  });
});

describe('Materialliste', () => {
  it('Türen, Betten und hohe Pflanzen zählen einmal', async () => {
    const { isSecondHalf } = await import('../src/core/materials');
    expect(isSecondHalf('oak_door[facing=north,half=upper,hinge=left]')).toBe(true);
    expect(isSecondHalf('oak_door[facing=north,half=lower,hinge=left]')).toBe(false);
    expect(isSecondHalf('red_bed[facing=north,part=head]')).toBe(true);
    expect(isSecondHalf('sunflower[half=upper]')).toBe(true);
    expect(isSecondHalf('oak_slab[type=top]')).toBe(false);
    expect(isSecondHalf('oak_stairs[half=top]')).toBe(false);
  });
});

describe('Blockinfo', () => {
  it('Katalog, Farbblöcke und unbekannte Blöcke', () => {
    expect(blockInfo('gold_block').de).toBe('Goldblock');
    expect(blockInfo('oak_stairs[facing=north]').de).toBe('Oak Stairs');
    expect(blockInfo('red_wool').hex).toBe(blockInfo('red_wool[x=1]').hex);
    expect(blockInfo('light_blue_stained_glass').hex).toBe(blockInfo('light_blue_concrete').hex);
    expect(blockInfo('create:shaft').de).toBe('Shaft (create)');
    expect(blockInfo('irgendwas_neues').hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(fullId('stone')).toBe('minecraft:stone');
    expect(fullId('create:shaft[axis=x]')).toBe('create:shaft[axis=x]');
  });
  it('ähnlichste Farbe für .vox', () => {
    expect(nearestBlock([0xF6, 0xD0, 0x3D])).toBe('gold_block');
  });
});

describe('Bauwerk bauen', () => {
  async function structure(): Promise<StructureDef> {
    const bytes = makeStructure();
    return { ...(await ok(bytes, 'haus.nbt')), kind: 'structure', id: 'bau-test', fileName: 'haus.nbt', bytes };
  }
  it('Drehung dreht auch Treppen und Zäune, Befehle enthalten die Zustände', async () => {
    const S = await structure();
    const st = { ...buildInput(defaultSettings(S)), pedestal: false, facing: 'E' as const };
    const R = buildStatue(S, st);
    expect([R.W, R.H, R.D]).toEqual([D, H, W]);
    expect(Object.keys(R.counts)).toContain('oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]');
    // Eigenschaften behalten ihre Reihenfolge, nur Seiten und Richtungen drehen sich
    expect(Object.keys(R.counts)).toContain('oak_fence[south=true,east=false,west=false,waterlogged=false,north=false]');
    const cmds = buildCommands(R, false).join('\n');
    expect(cmds).toContain('minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]');
    expect(R.total).toBe(CELLS.length);
  });
  it('Blöcke tauschen je Blockart, mit Sockel darunter', async () => {
    const S = await structure();
    const R = buildStatue(S, { ...buildInput(defaultSettings(S)), swaps: { Stein: 'gold_block' }, pedMargin: 0 });
    expect(R.roles.map(r => r[0])).toEqual(['Stein', 'Oak Stairs', 'Weiße Wolle', 'Oak Fence']);
    expect(R.counts.gold_block).toBe(2);
    expect(R.counts.stone).toBeUndefined();
    expect(R.counts.stone_bricks).toBe(W * D);
  });
  it('Einstellungen: Bauwerk wählen und zurück zur Katze', async () => {
    const S = await structure(), reg = { ...BUILTIN, [S.id]: S };
    const s = defaultSettings(BUILTIN.cat);
    s.coat = 'calico';
    switchAnimal(s, S.id, reg);
    expect(s.animal).toBe(S.id);
    expect(s.opts).toEqual({});
    s.swaps = { Stein: 'gold_block' };
    switchAnimal(s, 'cat', reg);
    expect(s.coat).toBe('calico');
    switchAnimal(s, S.id, reg);
    expect(s.swaps).toEqual({ Stein: 'gold_block' });
    // gespeicherte Auswahl eines Bauwerks bleibt erhalten, wenn es geladen ist
    expect(sanitize(JSON.parse(JSON.stringify(s)), reg).animal).toBe(S.id);
    expect(sanitize(JSON.parse(JSON.stringify(s)), BUILTIN).animal).toBe('cat');
  });
});
