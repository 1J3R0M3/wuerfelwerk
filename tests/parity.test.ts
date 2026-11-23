/*
 * Vergleich mit der alten Einzeldatei (legacy/katzenstatue.html):
 * Katze und Kuh aus den JSON-Vorlagen müssen für viele Einstellungen Block für Block dasselbe ergeben.
 * (Ohne das Verbinden schwebender Teile, das gab es früher noch nicht.)
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStatue } from '../src/core/voxelize';
import { BUILTIN } from '../src/core/animals';
import { defaultSettings, buildInput } from '../src/core/settings';
import type { BuildResult, BuildSettings } from '../src/core/types';
import { sample } from './sample';

const html = readFileSync(new URL('../legacy/katzenstatue.html', import.meta.url), 'utf8');
const slice = (from: string, to: string) => html.slice(html.indexOf(from), html.indexOf(to));
// Nur die reinen Rechenteile der alten Datei, ohne Oberfläche
const legacySrc = slice('/* ---------------- Blöcke', '/* ---------------- Form aufbauen')
  + slice('/* ---------------- Formen', '/* ---------------- Farben');
const legacy = new Function(legacySrc + '\nreturn { compute };')() as { compute: (st: unknown) => BuildResult };

/** neue Einstellungen → Form der alten Version */
const toLegacy = (s: BuildSettings) => {
  const { opts, ...rest } = structuredClone(s);
  return { ...rest, pose: opts.pose, tail: opts.tail, base: opts.base ?? 'flat', horns: opts.horns ?? 'short' };
};

const norm = (R: BuildResult) => ({
  W: R.W, H: R.H, D: R.D, grid: Array.from(R.grid), pal: R.pal, counts: R.counts, total: R.total,
  statueH: R.statueH, pedH: R.pedH, ped: R.ped, roles: R.roles,
});

const same = (s: BuildSettings) =>
  expect(norm(buildStatue(BUILTIN[s.animal], s, { connect: false }))).toEqual(norm(legacy.compute(toLegacy(s))));

describe('JSON-Vorlagen ergeben dasselbe wie die alte Version', () => {
  it('Standard-Katze', () => same(buildInput(defaultSettings(BUILTIN.cat))));
  it('Standard-Kuh', () => same(buildInput(defaultSettings(BUILTIN.cow))));
  it.each(sample(80).map((s, i) => [i, s] as const))('Stichprobe %i', (_i, s) => same(s));
});
