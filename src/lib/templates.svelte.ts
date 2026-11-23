/*
 * Bibliothek: mitgelieferte Tiere, selbst geladene Vorlagen (JSON) und importierte Bauwerke
 * (.schem, .litematic, .nbt, .vox). Beides bleibt im Browser gespeichert.
 */

import { BUILTIN } from '../core/animals';
import { importStructure } from '../core/import';
import { loadTemplate } from '../core/template';
import type { AnimalDef, StructureDef, Subject } from '../core/types';

const STORE = 'tierstatue-vorlagen';
const STORE_IMPORTS = 'tierstatue-importe';
/** größte Vorlagendatei */
export const MAX_FILE = 256 * 1024;
/** größte Bauwerk-Datei */
export const MAX_IMPORT = 16 * 1024 * 1024;
/** Bauwerke bis zu dieser Größe werden im Browser gemerkt */
const MAX_REMEMBER = 2 * 1024 * 1024;

function restoreTemplates(): AnimalDef[] {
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

let custom = $state.raw<AnimalDef[]>(restoreTemplates());
let structures = $state.raw<StructureDef[]>([]);

function persist() {
  try { localStorage.setItem(STORE, JSON.stringify(custom.map(d => d.source))); } catch { /* Speicher voll oder gesperrt */ }
}

/* ---------- Bauwerke speichern: Originaldatei als Base64 ---------- */

const toB64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Gleiche Datei → gleiche id, damit ein zweiter Import das Bauwerk ersetzt statt verdoppelt */
function fileId(b: Uint8Array) {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return 'bau-' + (h >>> 0).toString(16).padStart(8, '0');
}

/** true, wenn alles gespeichert werden konnte */
function persistImports(): boolean {
  const keep = structures.filter(s => s.bytes.length <= MAX_REMEMBER);
  try {
    localStorage.setItem(STORE_IMPORTS, JSON.stringify(keep.map(s => ({ fileName: s.fileName, data: toB64(s.bytes) }))));
    return keep.length === structures.length;
  } catch {
    return false;
  }
}

async function toStructure(bytes: Uint8Array, fileName: string): Promise<{ ok: true; def: StructureDef } | { ok: false; errors: string[] }> {
  const r = await importStructure(bytes, fileName);
  if (!r.ok) return r;
  return { ok: true, def: { ...r.imported, kind: 'structure', id: fileId(bytes), fileName, bytes } };
}

/** Beim Start: gespeicherte Bauwerke wieder einlesen */
export async function restoreImports() {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORE_IMPORTS) || '[]');
    if (!Array.isArray(list)) return;
    const out: StructureDef[] = [];
    for (const e of list) {
      if (!e || typeof e.fileName !== 'string' || typeof e.data !== 'string') continue;
      const r = await toStructure(fromB64(e.data), e.fileName);
      if (r.ok) out.push(r.def);
    }
    structures = out;
  } catch { /* defekter Speicher: ohne Importe starten */ }
}

export type AddResult = { ok: true; def: Subject; replaced: boolean; notes: string[] } | { ok: false; errors: string[] };

export const library = {
  /** alles nach id: mitgelieferte Tiere, eigene Vorlagen, Bauwerke */
  get all(): Record<string, Subject> {
    return { ...BUILTIN, ...Object.fromEntries(custom.map(d => [d.id, d])), ...Object.fromEntries(structures.map(d => [d.id, d])) };
  },
  get custom(): AnimalDef[] {
    return custom;
  },
  get structures(): StructureDef[] {
    return structures;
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
    return { ok: true, def: r.def, replaced, notes: [] };
  },
  remove(id: string) {
    if (custom.some(d => d.id === id)) { custom = custom.filter(d => d.id !== id); persist(); }
    if (structures.some(d => d.id === id)) { structures = structures.filter(d => d.id !== id); persistImports(); }
  },
};

const isJsonFile = (file: File, head: Uint8Array) => {
  if (/\.json$/i.test(file.name)) return true;
  for (const b of head) { if (b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0xef || b === 0xbb || b === 0xbf) continue; return b === 0x7b; }
  return false;
};

/** Datei lesen: JSON-Vorlage oder Bauwerk */
export async function readFile(file: File): Promise<AddResult> {
  if (file.size > MAX_IMPORT) return { ok: false, errors: [`Die Datei ist zu groß (höchstens ${MAX_IMPORT / 1024 / 1024} MB).`] };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isJsonFile(file, bytes.subarray(0, 16))) {
    if (file.size > MAX_FILE) return { ok: false, errors: [`Vorlagendateien dürfen höchstens ${MAX_FILE / 1024} KB groß sein.`] };
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) {
      return { ok: false, errors: [`„${file.name}“ ist keine gültige JSON-Datei: ${e instanceof Error ? e.message : String(e)}`] };
    }
    return library.add(raw);
  }
  const r = await toStructure(bytes, file.name);
  if (!r.ok) return r;
  const replaced = structures.some(d => d.id === r.def.id);
  structures = [...structures.filter(d => d.id !== r.def.id), r.def];
  const notes = [...r.def.warnings];
  if (!persistImports()) notes.push('Das Bauwerk ist zu groß, um es im Browser zu merken. Nach dem Neuladen der Seite musst du es neu importieren.');
  return { ok: true, def: r.def, replaced, notes };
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
