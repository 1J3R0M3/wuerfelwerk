/* Gemeinsamer Zustand der Oberfläche */

import { defaultSettings, loadSettings, switchAnimal, validAnimalState } from '../core/settings';
import { library, readFile } from './templates.svelte';
import { forget } from './brush.svelte';

/** Alle Einstellungen. Wird beim Start aus dem Browser-Speicher geladen. */
export const settings = $state(loadSettings(library.all));

/** Was gerade gebaut wird: Tier oder importiertes Bauwerk */
export const subject = () => library.all[settings.animal] ?? library.all.cat;

export function chooseAnimal(id: string) {
  switchAnimal(settings, id, library.all);
}

/** Alles auf Standard, das aktuelle Tier bzw. Bauwerk bleibt */
export function resetSettings() {
  Object.assign(settings, defaultSettings(subject()));
}

/** Rückmeldung zur zuletzt geladenen Datei */
export const fileStatus = $state<{ message: string; errors: string[]; notes: string[] }>({ message: '', errors: [], notes: [] });

/** Vorlage oder Bauwerk laden und gleich anzeigen */
export async function addFile(file: File) {
  fileStatus.message = `„${file.name}“ wird gelesen …`;
  fileStatus.errors = [];
  fileStatus.notes = [];
  const r = await readFile(file);
  if (r.ok) {
    fileStatus.notes = r.notes;
    fileStatus.message = `„${r.def.name}“ ${r.replaced ? 'aktualisiert' : 'geladen'}.`;
    // gleiche Datei neu geladen: Auswahl an die neue Fassung anpassen
    if (settings.animal === r.def.id) validAnimalState(settings, r.def);
    else chooseAnimal(r.def.id);
  } else {
    fileStatus.message = `„${file.name}“ konnte nicht geladen werden:`;
    fileStatus.errors = r.errors;
  }
}

export function removeEntry(id: string) {
  if (settings.animal === id) chooseAnimal('cat');
  delete settings.per[id];
  library.remove(id);
  forget(id);
  fileStatus.message = '';
  fileStatus.errors = [];
  fileStatus.notes = [];
}

/** Zählt hoch, wenn sich Farbschema oder Schriften ändern: Canvas-Ansichten zeichnen dann neu */
export const theme = $state({ tick: 0 });

export function watchTheme() {
  const bump = () => { theme.tick++; };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bump); } catch { /* alter Browser */ }
  new MutationObserver(bump).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.fonts?.ready.then(bump);
}
