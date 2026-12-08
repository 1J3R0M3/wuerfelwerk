/* Mitgelieferte Figuren. Jede ist eine JSON-Vorlage in src/templates/; die Reihenfolge hier ist die in der Auswahl. */

import cat from '../templates/cat.json';
import chicken from '../templates/chicken.json';
import cow from '../templates/cow.json';
import dog from '../templates/dog.json';
import fox from '../templates/fox.json';
import penguin from '../templates/penguin.json';
import pig from '../templates/pig.json';
import rabbit from '../templates/rabbit.json';
import sheep from '../templates/sheep.json';
import snowman from '../templates/snowman.json';
import { loadTemplate } from './template';
import type { AnimalDef } from './types';

function builtin(raw: unknown): AnimalDef {
  const r = loadTemplate(raw, true);
  if (!r.ok) throw new Error(`Mitgelieferte Vorlage ist fehlerhaft:\n${r.errors.join('\n')}`);
  return r.def;
}

export const BUILTIN: Record<string, AnimalDef> = Object.fromEntries(
  [cat, dog, fox, rabbit, cow, pig, sheep, chicken, penguin, snowman].map(builtin).map(d => [d.id, d]));

export { EYES } from './eyes';
