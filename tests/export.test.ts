/*
 * Export: jede Datei wird mit dem eigenen Import wieder eingelesen und muss Block für Block
 * denselben Bauplan ergeben, inklusive Blockzuständen.
 */
import { describe, expect, it } from 'vitest';
import { exportFile, fileSlug, schemNBT, type ExportFormat } from '../src/core/export';
import { importStructure } from '../src/core/import';
import { gunzip } from '../src/core/gzip';
import { readNBT, type Compound } from '../src/core/nbt';
import { buildStatue } from '../src/core/voxelize';
import { buildInput, defaultSettings } from '../src/core/settings';
import { BUILTIN } from '../src/core/animals';
import { parseState } from '../src/core/blockstate';
import type { BuildResult, StructureDef } from '../src/core/types';

const FORMATS: ExportFormat[] = ['schem', 'litematic', 'nbt'];

/** alle belegten Felder als „x,y,z,zustand“ */
function cells(W: number, H: number, D: number, grid: Uint16Array, pal: (string | null)[]) {
  const out: string[] = [];
  for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const v = grid[(y * D + z) * W + x];
    if (v) out.push(`${x},${y},${z},${pal[v]}`);
  }
  return out.sort();
}

async function roundTrip(R: BuildResult, f: ExportFormat) {
  const bytes = await exportFile(R, f, { name: 'Test', dataVersion: 3700 });
  const r = await importStructure(bytes, 'test.' + f);
  if (!r.ok) throw new Error(r.errors.join('\n'));
  const im = r.imported;
  expect([im.W, im.H, im.D]).toEqual([R.W, R.H, R.D]);
  expect(cells(im.W, im.H, im.D, im.data, im.palette)).toEqual(cells(R.W, R.H, R.D, R.grid, R.pal));
  expect(im.dataVersion).toBe(3700);
  return im;
}

/** künstlicher Bauplan mit vielen verschiedenen Blöcken: 7 Bit je Block, Werte über Long-Grenzen */
function manyIds(): BuildResult {
  const W = 5, H = 4, D = 4, n = 70, pal: (string | null)[] = [null];
  // jeder Zustand nur einmal, wie in jedem echten Bauplan; Treppen in alle vier Richtungen
  const DIRS = ['north', 'east', 'south', 'west'];
  for (let i = 0; i < n; i++) pal.push(i % 3 || i > 9 ? `test_block_${i}` : `oak_stairs[facing=${DIRS[i / 3]},half=bottom,shape=straight,waterlogged=false]`);
  pal.splice(2, 1, 'create:shaft[axis=x]');
  const grid = new Uint16Array(W * H * D);
  for (let i = 0; i < grid.length; i++) grid[i] = i % 7 === 5 ? 0 : 1 + (i * 3) % n;
  // Ecken belegen, damit beim Einlesen nichts abgeschnitten wird
  for (const i of [0, grid.length - 1]) grid[i] = 1;
  const counts: Record<string, number> = {};
  let total = 0;
  for (const v of grid) if (v) { counts[pal[v]!] = (counts[pal[v]!] ?? 0) + 1; total++; }
  return { W, H, D, grid, pal, counts, total, statueH: H, statueW: W, statueL: D, pedH: 0, ped: null, roles: [], origin: [0, 0, 0] };
}

describe('Export und wieder einlesen', () => {
  it.each(FORMATS)('Katze mit Sockel als %s', async f => {
    await roundTrip(buildStatue(BUILTIN.cat, buildInput(defaultSettings(BUILTIN.cat))), f);
  });
  it.each(FORMATS)('hohle Kuh nach Osten, mit eigenen Blöcken, als %s', async f => {
    const s = { ...buildInput(defaultSettings(BUILTIN.cow)), hollow: true, facing: 'E' as const, swaps: { Hörner: 'gold_block' } };
    await roundTrip(buildStatue(BUILTIN.cow, s), f);
  });
  it.each(FORMATS)('70 verschiedene Blöcke mit Zuständen und fremdem Namensraum als %s', async f => {
    await roundTrip(manyIds(), f);
  });
  it('gedrehtes Bauwerk behält gedrehte Treppen', async () => {
    const base = manyIds();
    const S: StructureDef = { kind: 'structure', id: 'bau-x', fileName: 'x.schem', bytes: new Uint8Array(), format: 'schem', name: 'X',
      W: base.W, H: base.H, D: base.D, palette: base.pal.map(p => p ?? ''), data: base.grid, blockCount: base.total, warnings: [] };
    const R = buildStatue(S, { ...buildInput(defaultSettings(S)), pedestal: false, facing: 'S' });
    const im = await roundTrip(R, 'litematic');
    expect(im.palette).toContain('oak_stairs[facing=south,half=bottom,shape=straight,waterlogged=false]');
    expect(im.palette).toContain('oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]');
  });
});

describe('Dateiinhalt', () => {
  it('.schem: Version 2, Luft an Stelle 0, Einfügepunkt wie bei den Befehlen', async () => {
    const R = buildStatue(BUILTIN.cat, buildInput(defaultSettings(BUILTIN.cat)));
    const { name, value } = readNBT(schemNBT(R, { name: 'Katzenstatue' }));
    expect(name).toBe('Schematic');
    expect(value.Version).toBe(2);
    expect(value.DataVersion).toBe(3465);
    expect((value.Palette as Compound)['minecraft:air']).toBe(0);
    expect(value.Metadata).toMatchObject({ Name: 'Katzenstatue', WEOffsetX: 1, WEOffsetY: 0, WEOffsetZ: 1 });
  });
  it('alle Dateien sind gzip-komprimiert', async () => {
    const R = manyIds();
    for (const f of FORMATS) {
      const b = await exportFile(R, f, { name: 'x' });
      expect([b[0], b[1]]).toEqual([0x1f, 0x8b]);
      expect(readNBT(await gunzip(b)).value).toBeTruthy();
    }
  });
});

describe('Hilfen', () => {
  it('Dateinamen', () => {
    expect(fileSlug('Katzenstatue')).toBe('katzenstatue');
    expect(fileSlug('Kleines Haus (Größe 2)')).toBe('kleines_haus_groesse_2');
    expect(fileSlug('***')).toBe('bauwerk');
  });
  it('Blockzustand zerlegen', () => {
    expect(parseState('oak_stairs[facing=north,half=bottom]')).toEqual({ name: 'minecraft:oak_stairs', props: { facing: 'north', half: 'bottom' } });
    expect(parseState('create:shaft')).toEqual({ name: 'create:shaft', props: {} });
  });
});
