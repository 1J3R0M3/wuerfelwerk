/*
 * Vergleich mit der alten Einzeldatei (legacy/katzenstatue.html):
 * Die neue TypeScript-Berechnung muss für viele Einstellungen Block für Block dasselbe Ergebnis liefern.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStatue } from '../src/core/voxelize';
import { ANIMALS } from '../src/core/animals';
import { defaultSettings, buildInput } from '../src/core/settings';
import type { BuildResult, BuildSettings } from '../src/core/types';

const html = readFileSync(new URL('../legacy/katzenstatue.html', import.meta.url), 'utf8');
const slice = (from: string, to: string) => html.slice(html.indexOf(from), html.indexOf(to));
// Nur die reinen Rechenteile der alten Datei, ohne Oberfläche
const legacySrc = slice('/* ---------------- Blöcke', '/* ---------------- Form aufbauen')
  + slice('/* ---------------- Formen', '/* ---------------- Farben');
const legacy = new Function(legacySrc + '\nreturn { compute };')() as { compute: (st: unknown) => BuildResult };

const norm = (R: BuildResult) => ({
  W: R.W, H: R.H, D: R.D, grid: Array.from(R.grid), pal: R.pal, counts: R.counts, total: R.total,
  statueH: R.statueH, pedH: R.pedH, ped: R.ped, roles: R.roles,
});

/* einfache, feste Zufallsfolge für reproduzierbare Stichproben */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = <T>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];

function sample(n: number): BuildSettings[] {
  const r = rng(42), out: BuildSettings[] = [];
  for (let c = 0; c < n; c++) {
    const animal = pick(r, Object.keys(ANIMALS)), A = ANIMALS[animal];
    const s = buildInput(defaultSettings(animal));
    Object.assign(s, {
      pose: pick(r, A.poses)[0], tail: pick(r, A.tails)[0], coat: pick(r, Object.keys(A.coats)),
      eyes: pick(r, ['lime', 'yellow', 'light_blue', 'orange', 'black'] as const),
      scale: pick(r, [0.8, 1.0, 1.2, 1.5, 2.0, 2.4]), family: pick(r, ['concrete', 'wool', 'terracotta'] as const),
      head: pick(r, [0.8, 1.0, 1.15, 1.4]), facing: pick(r, ['N', 'E', 'S', 'W'] as const), hollow: r() < 0.3,
      base: pick(r, ['round', 'flat', 'wide'] as const), horns: pick(r, ['none', 'short', 'long'] as const),
      pedestal: r() < 0.8, pedShape: pick(r, ['rect', 'round'] as const), pedSize: pick(r, ['auto', 'custom'] as const),
      pedMargin: pick(r, [0, 1, 3]), pedW: pick(r, [5, 14, 30]), pedD: pick(r, [5, 20, 40]), pedH: pick(r, [1, 2, 4]),
      pedMat: pick(r, ['stone_bricks', 'quartz_block', 'oak_planks']), seed: pick(r, [7, 62, 1234]),
      swaps: r() < 0.3 ? { Fell: 'gold_block', Augen: 'diamond_block', Flecken: 'red_wool' } : {},
    });
    out.push(s);
  }
  return out;
}

describe('gleiches Ergebnis wie die alte Version', () => {
  it('Standard-Katze', () => {
    const s = buildInput(defaultSettings('cat'));
    expect(norm(buildStatue(s))).toEqual(norm(legacy.compute(structuredClone(s))));
  });
  it('Standard-Kuh', () => {
    const s = buildInput(defaultSettings('cow'));
    expect(norm(buildStatue(s))).toEqual(norm(legacy.compute(structuredClone(s))));
  });
  it.each(sample(80).map((s, i) => [i, s] as const))('Stichprobe %i', (_i, s) => {
    expect(norm(buildStatue(s))).toEqual(norm(legacy.compute(structuredClone(s))));
  });
});
