/* Gemeinsamer Zustand der Oberfläche */

import { defaultSettings, sanitizeBuild, switchAnimal } from '../core/settings';
import type { Settings, StructureDef, Subject } from '../core/types';
import { library, readFile } from './templates.svelte';
import { forget } from './brush.svelte';
import { chooseFigure, forgetFigure } from './figures.svelte';
import { ui } from './ui.svelte';
import { BUILD_KEY } from './keys';

/**
 * Einstellungen fürs Bauen: gewähltes Bauwerk (animal, leer = keins), Drehung, Sockel, Hohlbau, Tausch
 * und Ansicht. Figuren haben ihre eigenen Presets (figures.svelte.ts).
 * Gespeichert in wuerfelwerk-bauen-v1; beim ersten Start nach dem Umbau übernimmt lib/migrate.ts die alten Werte.
 */

function load(): Settings {
  try {
    return sanitizeBuild(JSON.parse(localStorage.getItem(BUILD_KEY) || 'null'), library.all);
  } catch {
    return sanitizeBuild(null, library.all);
  }
}
export const settings = $state(load());

export function saveBuildSettings(s: Settings) {
  try { localStorage.setItem(BUILD_KEY, JSON.stringify(s)); } catch { /* privates Fenster o. Ä. */ }
}

/** Gewähltes Bauwerk oder null */
export const bauwerkDef = (): StructureDef | null => {
  const d = settings.animal ? library.all[settings.animal] : null;
  return d?.kind === 'structure' ? d : null;
};

/** Bauwerk wählen. Aus Figuren gespeicherte Bauwerke tauschen beim ersten Mal nach Teilen, wie früher die Figuren. */
export function chooseBauwerk(id: string) {
  const d = library.all[id];
  if (d?.kind !== 'structure' || id === settings.animal) return;
  const known = Object.hasOwn(settings.per, id);
  switchAnimal(settings, id, library.all);
  if (!known && d.parts) settings.swapBy = 'part';
}

/** Figur oder Bauwerk wählen, je nachdem, was es ist */
export function choose(d: Subject) {
  if (d.kind === 'structure') chooseBauwerk(d.id);
  else chooseFigure(d.id);
}

/** Bauen-Einstellungen auf Standard; das gewählte Bauwerk bleibt */
export function resetSettings() {
  const keep = { animal: settings.animal, per: settings.per };
  Object.assign(settings, defaultSettings(library.all.cat), keep);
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
    // gewählt wird das Geladene; bei gleicher Datei passt chooseFigure das Preset an die neue Fassung an
    choose(r.def);
    ui.tab = r.def.kind === 'structure' ? 'bauwerke' : 'figuren';
    return r.def;
  }
  ui.tab = fileStatus.kind === 'structure' ? 'bauwerke' : 'figuren';
  fileStatus.message = `„${file.name}“ konnte nicht geladen werden:`;
  fileStatus.errors = r.errors;
  fileStatus.alert = true;
  return null;
}

export function removeEntry(id: string) {
  if (library.all[id]?.kind === 'structure') {
    if (settings.animal === id) settings.animal = '';
    delete settings.per[id];
  } else forgetFigure(id);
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
