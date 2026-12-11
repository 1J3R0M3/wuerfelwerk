/* Beschriftungen der Einstellungen und Kurzfassungen je Bereich, z. B. „Katze · Sitzend · 17 hoch“ */

import type { Family } from '../core/blocks';
import { EYES } from '../core/eyes';
import { isBlock } from '../core/blocks';
import { blockInfo } from '../core/blockinfo';
import { meshGroupBlock } from '../core/mesh';
import type { BuildResult, Facing, Settings, Subject } from '../core/types';
import type { FigurePreset } from '../core/settings';

export const FAMILY_OPTIONS: [Family, string][] = [['concrete', 'Beton'], ['wool', 'Wolle'], ['terracotta', 'Keramik']];
export const FACING_OPTIONS: [Facing, string][] = [['N', 'Nord'], ['E', 'Ost'], ['S', 'Süd'], ['W', 'West']];
export const TURN_OPTIONS: [Facing, string][] = [['N', 'Original'], ['E', '90° ⟳'], ['S', '180°'], ['W', '90° ⟲']];
export const FAMILY_HINT: Record<Family, string> = {
  concrete: 'Beton hat die kräftigsten Farben.',
  wool: 'Wolle ist leicht zu bekommen, brennt aber.',
  terracotta: 'Augen, Nase und Innenohren sind aus Beton, damit sie kräftig wirken.',
};
export const headText = (h: number) => h < 0.95 ? 'Klein' : h > 1.15 ? 'Groß' : h > 1.02 ? 'Etwas größer' : 'Normal';

const label = <T extends string>(list: readonly (readonly [T, string])[], v: T) => list.find(o => o[0] === v)?.[1] ?? v;

/** Muster: „Rot getigert · Augen Grün · Beton“, bei 3D-Modellen die Blockart bzw. der eine Block */
function lookText(def: Subject, s: FigurePreset): string[] {
  if (def.kind === 'structure') return [];
  if (def.kind === 'mesh') {
    if (def.groups.length > 1) return [`${def.groups.length} ${def.groups.some(g => g.rgb) ? 'Farben' : 'Teile'}`, label(FAMILY_OPTIONS, s.family)];
    return [blockInfo(meshGroupBlock(def.groups[0], s.family)).de];
  }
  return [def.coats[s.coat]?.name ?? '', `Augen ${label(EYES, s.eyes)}`, label(FAMILY_OPTIONS, s.family)].filter(Boolean);
}

/** Reiter „Figuren“: „Katze · Sitzend · Um die Pfoten · 17 hoch · Rot getigert · Augen Grün · Beton“ */
export function figureSummary(def: Subject, s: FigurePreset, R: BuildResult): string {
  if (def.kind === 'structure') return '';
  if (def.kind === 'mesh') return [def.name, `${R.statueH} hoch`, `${R.statueW} × ${R.statueL}`, ...lookText(def, s)].join(' · ');
  const opts = def.options.map(o => label(o.choices, s.opts[o.key]));
  return [def.name, ...opts, `${R.statueH} hoch`, ...lookText(def, s)].join(' · ');
}

/** Reiter „Bauwerke“: „Burg · 31 × 40 × 22“ */
export function structureSummary(def: Subject, R: BuildResult): string {
  return def.kind === 'structure' ? [def.name, `${R.statueW} × ${R.statueL} × ${R.statueH}`].join(' · ') : '';
}

/** Reiter „Bauen“: „Nord · Sockel eckig 15 × 16 · massiv · 2 Materialien getauscht“ */
export function buildSummary(def: Subject, s: Settings, R: BuildResult): string {
  const turn = label(def.kind === 'animal' || (def.kind === 'structure' && def.origin) ? FACING_OPTIONS : TURN_OPTIONS, s.facing);
  const ped = R.ped ? `Sockel ${s.pedShape === 'round' ? 'rund' : 'eckig'} ${R.ped.w} × ${R.ped.d}` : 'ohne Sockel';
  const map = s.swapBy === 'part' ? s.partSwaps : s.swaps;
  const swapped = R.roles.filter(([l]) => isBlock(map[l])).length;
  const swaps = swapped ? `${swapped} ${swapped === 1 ? 'Material' : 'Materialien'} getauscht` : '';
  return [turn, ped, s.hollow ? 'hohl' : 'massiv', swaps].filter(Boolean).join(' · ');
}
