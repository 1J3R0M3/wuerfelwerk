/* Beschriftungen der Einstellungen und Kurzfassungen je Bereich, z. B. „Katze · Sitzend · 17 hoch“ */

import type { Family } from '../core/blocks';
import { EYES } from '../core/eyes';
import { isBlock } from '../core/blocks';
import { blockInfo } from '../core/blockinfo';
import { meshGroupBlock } from '../core/mesh';
import type { BuildResult, Facing, Settings, Subject } from '../core/types';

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

/** „Katze · Sitzend · Um die Pfoten · 17 hoch · Nord“ */
export function figureSummary(def: Subject, s: Settings, R: BuildResult): string {
  if (def.kind === 'structure') return [def.name, `${R.statueH} hoch`, label(TURN_OPTIONS, s.facing)].join(' · ');
  if (def.kind === 'mesh') return [def.name, `${R.statueH} hoch`, `${R.statueW} × ${R.statueL}`, label(TURN_OPTIONS, s.facing)].join(' · ');
  const opts = def.options.map(o => label(o.choices, s.opts[o.key]));
  return [def.name, ...opts, `${R.statueH} hoch`, label(FACING_OPTIONS, s.facing)].join(' · ');
}

/** „Rot getigert · Augen Grün · Beton · 2 Blöcke getauscht“ */
export function lookSummary(def: Subject, s: Settings, R: BuildResult): string {
  const swapped = R.roles.filter(([l]) => isBlock(s.swaps[l])).length;
  const swaps = swapped ? `${swapped} ${swapped === 1 ? 'Block' : 'Blöcke'} getauscht` : '';
  if (def.kind === 'structure') return swaps || 'Originalblöcke';
  if (def.kind === 'mesh') {
    if (def.groups.length > 1) return [`${def.groups.length} ${def.groups.some(g => g.rgb) ? 'Farben' : 'Teile'}`, label(FAMILY_OPTIONS, s.family), swaps].filter(Boolean).join(' · ');
    const g = def.groups[0], id = isBlock(s.swaps[g.name]) ? s.swaps[g.name] : meshGroupBlock(g, s.family);
    return `Figur aus ${blockInfo(id).de}`;
  }
  return [def.coats[s.coat]?.name, `Augen ${label(EYES, s.eyes)}`, label(FAMILY_OPTIONS, s.family), swaps].filter(Boolean).join(' · ');
}

/** „Sockel eckig 15 × 16 · massiv“ */
export function buildSummary(s: Settings, R: BuildResult): string {
  const ped = R.ped ? `Sockel ${s.pedShape === 'round' ? 'rund' : 'eckig'} ${R.ped.w} × ${R.ped.d}` : 'ohne Sockel';
  return `${ped} · ${s.hollow ? 'hohl' : 'massiv'}`;
}
