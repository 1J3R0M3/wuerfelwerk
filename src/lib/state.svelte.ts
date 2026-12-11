/* Gemeinsamer Zustand der Oberfläche */

import { defaultSettings, loadSettings, switchAnimal, validAnimalState } from '../core/settings';
import type { Subject } from '../core/types';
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

/** Rückmeldung zur zuletzt geladenen Datei; busy und stage für die Ladeanzeige */
export const fileStatus = $state({
  message: '', errors: [] as string[], notes: [] as string[],
  busy: false, stage: '', name: '', size: 0,
  /** Fehler groß anzeigen, bis man ihn wegklickt */
  alert: false,
  /** Art der zuletzt geladenen Datei: die Meldung erscheint im passenden Reiter */
  kind: null as FileKind | null,
  /** zählt hoch bei jeder geladenen Datei; der Reiter wechselt dann zur passenden Art */
  seq: 0,
});

/** Figur (Vorlage oder 3D-Modell) oder Bauwerk */
export type FileKind = 'figure' | 'structure';
/** Endungen der Block-Formate, also von Bauwerken */
export const STRUCTURE_FILE = /\.(schem|schematic|litematic|nbt|vox)$/i;
export const kindOf = (d: Subject): FileKind => d.kind === 'structure' ? 'structure' : 'figure';

/** Vorlage, Bauwerk oder 3D-Modell laden und gleich anzeigen. Gibt die neue Figur zurück oder null. */
export async function addFile(file: File): Promise<Subject | null> {
  fileStatus.message = `„${file.name}“ wird gelesen …`;
  fileStatus.errors = [];
  fileStatus.notes = [];
  fileStatus.busy = true;
  fileStatus.alert = false;
  fileStatus.name = file.name;
  fileStatus.size = file.size;
  fileStatus.stage = '';
  fileStatus.kind = STRUCTURE_FILE.test(file.name) ? 'structure' : 'figure';
  // der Anzeige Zeit geben, bevor das Lesen die Seite beschäftigt
  const breathe = () => new Promise(r => setTimeout(r, 16));
  await breathe();
  const r = await readFile(file, stage => { fileStatus.stage = stage; });
  fileStatus.busy = false;
  fileStatus.seq++;
  if (r.ok) {
    fileStatus.kind = kindOf(r.def);
    fileStatus.notes = r.notes;
    fileStatus.message = `„${r.def.name}“ ${r.replaced ? 'aktualisiert' : 'geladen'}.`;
    // gleiche Datei neu geladen: Auswahl an die neue Fassung anpassen
    if (settings.animal === r.def.id) validAnimalState(settings, r.def);
    else chooseAnimal(r.def.id);
    return r.def;
  }
  fileStatus.message = `„${file.name}“ konnte nicht geladen werden:`;
  fileStatus.errors = r.errors;
  fileStatus.alert = true;
  return null;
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
