/* Vorlagen-Bibliothek: mitgelieferte Tiere und selbst geladene Vorlagen (im Browser gespeichert) */

import { BUILTIN } from '../core/animals';
import { loadTemplate } from '../core/template';
import type { AnimalDef } from '../core/types';

const STORE = 'tierstatue-vorlagen';
/** größte Vorlagendatei */
export const MAX_FILE = 256 * 1024;

function restore(): AnimalDef[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORE) || '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap(raw => {
      const r = loadTemplate(raw);
      return r.ok && !Object.hasOwn(BUILTIN, r.def.id) ? [r.def] : [];
    });
  } catch {
    return [];
  }
}

let custom = $state.raw<AnimalDef[]>(restore());

function persist() {
  try { localStorage.setItem(STORE, JSON.stringify(custom.map(d => d.source))); } catch { /* Speicher voll oder gesperrt */ }
}

export type AddResult = { ok: true; def: AnimalDef; replaced: boolean } | { ok: false; errors: string[] };

export const library = {
  /** alle Tiere nach id, mitgelieferte zuerst */
  get all(): Record<string, AnimalDef> {
    return { ...BUILTIN, ...Object.fromEntries(custom.map(d => [d.id, d])) };
  },
  get custom(): AnimalDef[] {
    return custom;
  },
  /** Vorlage aus geparstem JSON hinzufügen. Gleiche id ersetzt eine eigene Vorlage. */
  add(raw: unknown): AddResult {
    const r = loadTemplate(raw);
    if (!r.ok) return r;
    if (Object.hasOwn(BUILTIN, r.def.id))
      return { ok: false, errors: [`Die id „${r.def.id}“ gehört zu einem mitgelieferten Tier. Bitte in der Vorlage eine andere id wählen.`] };
    const replaced = custom.some(d => d.id === r.def.id);
    custom = [...custom.filter(d => d.id !== r.def.id), r.def];
    persist();
    return { ok: true, def: r.def, replaced };
  },
  remove(id: string) {
    custom = custom.filter(d => d.id !== id);
    persist();
  },
};

/** Datei lesen und als Vorlage hinzufügen */
export async function readTemplateFile(file: File): Promise<AddResult> {
  if (file.size > MAX_FILE) return { ok: false, errors: [`Die Datei ist zu groß (höchstens ${MAX_FILE / 1024} KB).`] };
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch (e) {
    return { ok: false, errors: [`„${file.name}“ ist keine gültige JSON-Datei: ${e instanceof Error ? e.message : String(e)}`] };
  }
  return library.add(raw);
}

/** Vorlage als Datei herunterladen, z. B. als Ausgangspunkt für ein eigenes Tier */
export function downloadTemplate(def: AnimalDef) {
  const blob = new Blob([JSON.stringify(def.source, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url;
  a.download = `${def.id}.tierstatue.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
