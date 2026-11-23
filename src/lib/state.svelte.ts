/* Gemeinsamer Zustand der Oberfläche */

import { defaultSettings, loadSettings, switchAnimal, validAnimalState } from '../core/settings';
import { library, readTemplateFile } from './templates.svelte';

/** Alle Einstellungen. Wird beim Start aus dem Browser-Speicher geladen. */
export const settings = $state(loadSettings(library.all));

export const animalDef = () => library.all[settings.animal] ?? library.all.cat;

export function chooseAnimal(id: string) {
  switchAnimal(settings, id, library.all);
}

/** Alles auf Standard, das aktuelle Tier bleibt */
export function resetSettings() {
  Object.assign(settings, defaultSettings(animalDef()));
}

/** Rückmeldung zum letzten Laden einer Vorlage */
export const templateStatus = $state<{ message: string; errors: string[] }>({ message: '', errors: [] });

/** Vorlagendatei laden und das neue Tier gleich anzeigen */
export async function addTemplateFile(file: File) {
  const r = await readTemplateFile(file);
  if (r.ok) {
    templateStatus.errors = [];
    templateStatus.message = `„${r.def.name}“ ${r.replaced ? 'aktualisiert' : 'geladen'}.`;
    // gleiche Vorlage neu geladen: Auswahl an die neue Fassung anpassen
    if (settings.animal === r.def.id) validAnimalState(settings, r.def);
    else chooseAnimal(r.def.id);
  } else {
    templateStatus.message = `„${file.name}“ konnte nicht geladen werden:`;
    templateStatus.errors = r.errors;
  }
}

export function removeTemplate(id: string) {
  if (settings.animal === id) chooseAnimal('cat');
  delete settings.per[id];
  library.remove(id);
  templateStatus.message = '';
  templateStatus.errors = [];
}

/** Zählt hoch, wenn sich Farbschema oder Schriften ändern: Canvas-Ansichten zeichnen dann neu */
export const theme = $state({ tick: 0 });

export function watchTheme() {
  const bump = () => { theme.tick++; };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bump); } catch { /* alter Browser */ }
  new MutationObserver(bump).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.fonts?.ready.then(bump);
}
