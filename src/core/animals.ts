/* Mitgelieferte Tiere. Jedes Tier ist eine JSON-Vorlage in src/templates/. */

import cat from '../templates/cat.json';
import cow from '../templates/cow.json';
import { loadTemplate } from './template';
import type { AnimalDef } from './types';

function builtin(raw: unknown): AnimalDef {
  const r = loadTemplate(raw, true);
  if (!r.ok) throw new Error(`Mitgelieferte Vorlage ist fehlerhaft:\n${r.errors.join('\n')}`);
  return r.def;
}

export const BUILTIN: Record<string, AnimalDef> = Object.fromEntries([cat, cow].map(builtin).map(d => [d.id, d]));

export { EYES } from './eyes';
