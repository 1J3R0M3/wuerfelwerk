/* Vorlagen laden: prüfen, übersetzen und einmal probeweise mit allen Optionen durchrechnen */

import { EYES } from '../eyes';
import { RANGES } from '../settings';
import type { AnimalDef } from '../types';
import { buildStatue } from '../voxelize';
import { compileTemplate, optionCombos } from './compile';
import { validateTemplate } from './validate';

export type LoadResult = { ok: true; def: AnimalDef } | { ok: false; errors: string[] };

const EYE_COLORS = EYES.map(e => e[0]);

export function loadTemplate(raw: unknown, builtin = false): LoadResult {
  const v = validateTemplate(raw, EYE_COLORS);
  if (!v.ok) return v;
  let def: AnimalDef;
  try {
    def = compileTemplate(v.template, builtin);
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
  }

  // Jede Kombination der Optionen bei kleinster und größter Kopf- und Statuengröße durchrechnen
  const errors: string[] = [];
  const base = { animal: def.id, coat: def.defaults.coat, eyes: def.defaults.eyes, scale: 1.2, meshH: 24, width: 1, length: 1, family: 'concrete' as const, head: 1,
    facing: 'N' as const, hollow: false, pedestal: false, pedShape: 'rect' as const, pedSize: 'auto' as const, pedMargin: 0, pedW: 20,
    pedD: 20, pedX: 0, pedZ: 0, pedH: 1, pedMat: 'stone_bricks', seed: 7, swaps: {}, swapBy: 'block' as const, partSwaps: {} };
  for (const opts of optionCombos(def)) {
    const desc = Object.entries(opts).map(([k, val]) => `${k}=${val}`).join(', ') || 'Standard';
    try {
      for (const head of [0.8, 1.4]) for (const step of [1 / (RANGES.scale.min * Math.min(RANGES.width.min, RANGES.length.min)), 1 / def.maxScale]) def.make({ ...base, opts, head }, step);
    } catch (e) {
      errors.push(`Bei ${desc}: ${e instanceof Error ? e.message : String(e)}`);
      if (errors.length >= 5) break;
    }
  }
  if (!errors.length) {
    try {
      buildStatue(def, { ...base, opts: def.defaults.opts });
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, def };
}

export { FORMAT, FORMAT_VERSION, type TemplateJSON } from './format';
