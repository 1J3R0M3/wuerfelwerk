import { describe, expect, it } from 'vitest';
import { BUILTIN } from '../src/core/animals';
import { applyEdits, cellKey, gridToFig, shapeAt, shapeKey, type Edits, type V3 } from '../src/core/brush';
import { bakeFigure, bakeStructure, freeName, structureFromBuild } from '../src/core/bauwerk';
import { migrateFigures, migrationJobs, type BrushStore } from '../src/core/migrate';
import { rowKeys } from '../src/core/plan';
import { buildInput, defaultPreset, defaultSettings, figureInput, sanitize, sanitizeBuild } from '../src/core/settings';
import type { BuildResult, BuildSettings, Settings } from '../src/core/types';
import { buildStatue, NO_PART } from '../src/core/voxelize';

const cat = BUILTIN.cat, cow = BUILTIN.cow;
const meta = (id = 'bauwerk-test') => ({ id, name: 'Test', fileName: 'test.schem', bytes: new Uint8Array() });

/** Ein paar Blöcke der Figur (ohne Sockel) in Figur-Koordinaten */
function figCells(R: BuildResult, facing: BuildSettings['facing'], n: number): V3[] {
  const out: V3[] = [];
  for (let y = R.pedH + 2; y < R.H && out.length < n; y++) for (let z = 0; z < R.D && out.length < n; z++) for (let x = 0; x < R.W && out.length < n; x++)
    if (R.grid[(y * R.D + z) * R.W + x] && (x + z) % 3 === 0) out.push(gridToFig(R, facing, [x, y, z]));
  return out;
}

describe('Bauwerk aus Figur', () => {
  it('jeder Block der Figur gehört zu einem Teil', () => {
    const { R, parts } = bakeFigure(cat, figureInput(cat, defaultPreset(cat)));
    expect(R.pedH).toBe(0);
    expect(parts.data.length).toBe(R.W * R.H * R.D);
    for (let n = 0; n < R.grid.length; n++) expect(!!R.grid[n]).toBe(!!parts.data[n]);
    expect(parts.names).toContain('Augen');
  });

  it('Tausch nach Teilen ändert nur den gewählten Teil, Tausch nach Blockart wirkt wie bisher', () => {
    const { R, parts } = bakeFigure(cat, figureInput(cat, defaultPreset(cat)));
    const S = structureFromBuild(R, parts, meta());
    const eyes = parts.data.filter(v => v && parts.names[v - 1] === 'Augen').length;
    const st = buildInput(defaultSettings(S));
    const byPart = buildStatue(S, { ...st, pedestal: false, swapBy: 'part', partSwaps: { Augen: 'gold_block' } });
    expect(byPart.counts.gold_block).toBe(eyes);
    expect(byPart.roles.map(r => r[0])).toContain('Augen');
    const byBlock = buildStatue(S, { ...st, pedestal: false, swapBy: 'block', partSwaps: { Augen: 'gold_block' } });
    expect(byBlock.counts.gold_block).toBeUndefined();
  });

  it('von Hand geänderte Blöcke gehören zu keinem Teil mehr', () => {
    const base = bakeFigure(cat, figureInput(cat, defaultPreset(cat)));
    const [a, b] = figCells(base.R, 'N', 2);
    const top: V3 = [0, base.R.H + 1, 0];
    const edits: Edits = { [cellKey(a)]: 'diamond_block', [cellKey(b)]: null, [cellKey(top)]: 'gold_block' };
    const { R, parts } = bakeFigure(cat, figureInput(cat, defaultPreset(cat)), edits);
    const S = structureFromBuild(R, parts, meta());
    const r = buildStatue(S, { ...buildInput(defaultSettings(S)), pedestal: false, swapBy: 'part', partSwaps: {} });
    expect(r.roles.map(x => x[0])).toContain(NO_PART);
    const label = (id: string) => { for (let n = 0; n < R.grid.length; n++) if (R.pal[R.grid[n]] === id) return parts.names[parts.data[n] - 1] ?? NO_PART; };
    expect(label('diamond_block')).toBe(NO_PART);
    expect(label('gold_block')).toBe(NO_PART);
  });

  it('Klonen eines Bauwerks samt Änderungen ergibt dasselbe Raster', () => {
    const { R, parts } = bakeFigure(cow, figureInput(cow, defaultPreset(cow)));
    const S = structureFromBuild(R, parts, meta());
    const edits: Edits = { [cellKey(figCells(R, 'N', 1)[0])]: 'gold_block' };
    const clone = bakeStructure(S, edits);
    const want = applyEdits(buildStatue(S, { ...buildInput(defaultSettings(S)), pedestal: false }), edits, 'N');
    expect(Array.from(clone.R.grid)).toEqual(Array.from(want.grid));
    expect(clone.parts?.data.length).toBe(clone.R.W * clone.R.H * clone.R.D);
  });

  it('freie Namen', () => {
    expect(freeName('Katze', [])).toBe('Katze');
    expect(freeName('Katze', ['Katze', 'Katze 2'])).toBe('Katze 3');
  });
});

describe('Übernahme alter Daten', () => {
  const old = (over: Partial<Settings>): Settings => ({ ...defaultSettings(cat), ...over });

  it('Haken im Ebenenplan passen nach der Umwandlung in ein Bauwerk weiter', () => {
    for (const facing of ['N', 'E', 'S', 'W'] as const) for (const pedShape of ['rect', 'round'] as const) {
      const s = old({ facing, pedShape, pedSize: 'custom', pedW: 22, pedD: 20, pedX: 2, pedZ: -1, coat: 'calico', scale: 1.4,
        swaps: { Augen: 'gold_block', Fell: 'oak_planks' } });
      // früher: Tier mit Tausch und Sockel, Änderungen von Hand obendrauf
      const plain = buildStatue(cat, buildInput(s));
      const [a, b] = figCells(plain, facing, 2);
      const edits: Edits = { [cellKey(a)]: 'diamond_block', [cellKey(b)]: null, [cellKey([0, plain.statueH, 0])]: 'gold_block' };
      const before = applyEdits(plain, edits, facing);
      // jetzt: Figur als Bauwerk, beim Bauen dieselben Einstellungen und Tausch nach Teilen
      const figs = migrateFigures(s, BUILTIN);
      const { R, parts } = bakeFigure(cat, figureInput(cat, figs.presets.cat), edits);
      const S = structureFromBuild(R, parts, meta());
      const after = buildStatue(S, { ...buildInput(s), animal: S.id, swapBy: 'part', partSwaps: s.swaps, swaps: {} });
      expect(rowKeys(after)).toEqual(rowKeys(before));
    }
  });

  it('Presets: Optionen, Fell und Augen je Figur, Größe und Blockart von früher für alle', () => {
    const s = sanitize({ animal: 'cow', scale: 2, family: 'wool', opts: { pose: 'lie' }, coat: 'brown',
      per: { cat: { opts: { pose: 'lie' }, coat: 'black', eyes: 'lime' } } }, BUILTIN);
    const f = migrateFigures(s, BUILTIN);
    expect(f.id).toBe('cow');
    expect(f.presets.cat.coat).toBe('black');
    expect(f.presets.cat.opts.pose).toBe('lie');
    expect(f.presets.cat.scale).toBe(2);
    expect(f.presets.cow.family).toBe('wool');
    expect(f.presets.cow.coat).toBe(s.coat);
  });

  it('Aufträge: Formen mit Änderungen und Figuren mit Haken werden Bauwerke', () => {
    const s = old({ animal: 'cat', scale: 1.2 });
    const figs = migrateFigures(s, BUILTIN);
    const cur = shapeAt(cat, figureInput(cat, figs.presets.cat)), other = { ...cur, scale: 2 };
    const brush: BrushStore = { cat: { [shapeKey(cur)]: { at: cur, edits: { '0,0,0': null } }, [shapeKey(other)]: { at: other, edits: { '1,1,1': 'stone' } } } };
    const jobs = migrationJobs(s, figs, brush, { cat: ['a'], dog: ['b'] }, { cat: 4 }, BUILTIN);
    expect(jobs).toHaveLength(3);
    const mine = jobs.filter(j => j.figure === 'cat');
    expect(mine.map(j => j.preset.scale).sort()).toEqual([1.2, 2]);
    const withDone = mine.find(j => j.done)!;
    expect(withDone.preset.scale).toBe(1.2);
    expect(withDone.layer).toBe(4);
    expect(withDone.current).toBe(true);
    const dog = jobs.find(j => j.figure === 'dog')!;
    expect(dog.name).toBe('Hund');
    expect(dog.done).toEqual(['b']);
    expect(dog.current).toBe(false);
  });

  it('Bauen: nur Bauwerke bleiben gewählt', () => {
    expect(sanitizeBuild({ animal: 'cat', facing: 'E' }, BUILTIN).animal).toBe('');
    expect(sanitizeBuild({ animal: 'cat', facing: 'E' }, BUILTIN).facing).toBe('E');
  });
});
