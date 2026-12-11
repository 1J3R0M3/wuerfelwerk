/*
 * Aktionen über mehrere Stores: Figur als Bauwerk speichern, Bauwerk klonen.
 * Beide rechnen einmal auf der Seite (nicht im Worker), weil zu jedem Block auch der Teil der Figur gebraucht wird.
 */

import { bakeFigure, bakeStructure } from '../core/bauwerk';
import { figureInput } from '../core/settings';
import type { StructureDef } from '../core/types';
import { editsOf } from './brush.svelte';
import { figureDef, preset } from './figures.svelte';
import { chooseBauwerk } from './state.svelte';
import { library } from './templates.svelte';
import { ui } from './ui.svelte';

export const actions = $state({ busy: false, message: '', bad: false });

const breathe = () => new Promise(r => setTimeout(r, 16));

async function run(work: () => Promise<StructureDef>, done: (d: StructureDef, saved: boolean) => string) {
  if (actions.busy) return;
  actions.busy = true;
  actions.message = '';
  actions.bad = false;
  // der Anzeige Zeit geben, bevor das Rechnen die Seite beschäftigt
  await breathe();
  try {
    const d = await work();
    chooseBauwerk(d.id);
    actions.message = done(d, savedLast);
  } catch (e) {
    actions.message = `Das ging nicht: ${e instanceof Error ? e.message : String(e)}`;
    actions.bad = true;
  } finally {
    actions.busy = false;
  }
}
let savedLast = true;
const notSaved = ' Es ließ sich aber nicht im Browser speichern und ist nach dem Neuladen weg.';

/** Gewählte Figur mit ihrem Preset als neues Bauwerk festhalten und gleich zum Bauen wechseln */
export function saveFigureAsBauwerk() {
  return run(async () => {
    const def = figureDef();
    const { R, parts } = bakeFigure(def, figureInput(def, $state.snapshot(preset())));
    const r = await library.saveBuild(R, parts, def.name, { figure: def.id, name: def.name });
    savedLast = r.saved;
    ui.tab = 'bauen';
    return r.def;
  }, (d, saved) => `„${d.name}“ ist als Bauwerk gespeichert.${saved ? '' : notSaved}`);
}

/** Bauwerk samt Änderungen von Hand als neues Bauwerk kopieren */
export function cloneBauwerk(src: StructureDef) {
  return run(async () => {
    const { R, parts } = bakeStructure(src, editsOf(src.id));
    const r = await library.saveBuild(R, parts, `${src.name} (Kopie)`, src.origin);
    savedLast = r.saved;
    return r.def;
  }, (d, saved) => `„${d.name}“ angelegt.${saved ? '' : notSaved}`);
}
