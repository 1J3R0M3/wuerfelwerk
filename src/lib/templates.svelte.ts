/*
 * Bibliothek: mitgelieferte Tiere, selbst geladene Vorlagen (JSON), importierte Bauwerke
 * (.schem, .litematic, .nbt, .vox) und 3D-Modelle (.stl, .obj). Alles bleibt im Browser gespeichert.
 */

import { BUILTIN } from '../core/animals';
import { importStructure } from '../core/import';
import { MESH_EXTENSIONS, MeshError, parseMesh } from '../core/mesh';
import { loadTemplate } from '../core/template';
import type { AnimalDef, MeshDef, StructureDef, Subject } from '../core/types';
import { download } from './download';

const STORE = 'tierstatue-vorlagen';
const STORE_IMPORTS = 'tierstatue-importe';
const STORE_MESHES = 'tierstatue-modelle';
/** größte Vorlagendatei */
export const MAX_FILE = 256 * 1024;
/** größte Bauwerk-Datei */
export const MAX_IMPORT = 16 * 1024 * 1024;
/** größte 3D-Modell-Datei: STL-Dateien aus Scans sind oft groß */
export const MAX_MESH = 64 * 1024 * 1024;
/** Bauwerke und 3D-Modelle bis zu dieser Größe werden im Browser gemerkt */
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
let meshes = $state.raw<MeshDef[]>([]);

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
function fileId(b: Uint8Array, prefix = 'bau-') {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return prefix + (h >>> 0).toString(16).padStart(8, '0');
}

/** Originaldateien speichern; true, wenn alles gespeichert werden konnte */
function persistFiles(key: string, list: { fileName: string; bytes: Uint8Array }[]): boolean {
  const keep = list.filter(s => s.bytes.length <= MAX_REMEMBER);
  try {
    localStorage.setItem(key, JSON.stringify(keep.map(s => ({ fileName: s.fileName, data: toB64(s.bytes) }))));
    return keep.length === list.length;
  } catch {
    return false;
  }
}
const persistImports = () => persistFiles(STORE_IMPORTS, structures);
const persistMeshes = () => persistFiles(STORE_MESHES, meshes);

async function toStructure(bytes: Uint8Array, fileName: string): Promise<{ ok: true; def: StructureDef } | { ok: false; errors: string[] }> {
  const r = await importStructure(bytes, fileName);
  if (!r.ok) return r;
  return { ok: true, def: { ...r.imported, kind: 'structure', id: fileId(bytes), fileName, bytes } };
}

type MeshResult = { ok: true; def: MeshDef } | { ok: false; errors: string[] };

function toMesh(bytes: Uint8Array, fileName: string): MeshResult | null {
  try {
    const m = parseMesh(bytes, fileName);
    if (!m) return null;
    const name = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim().slice(0, 60) || '3D-Modell';
    return { ok: true, def: { ...m, kind: 'mesh', id: fileId(bytes, 'modell-'), name, fileName, bytes } };
  } catch (e) {
    if (e instanceof MeshError) return { ok: false, errors: [e.message] };
    return { ok: false, errors: [`Das 3D-Modell konnte nicht gelesen werden: ${e instanceof Error ? e.message : String(e)}`] };
  }
}

const isMeshName = (name: string) => MESH_EXTENSIONS.some(e => name.toLowerCase().endsWith(e));

function storedFiles(key: string): { fileName: string; bytes: Uint8Array }[] {
  const list: unknown = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(list)) return [];
  return list.flatMap(e => e && typeof e.fileName === 'string' && typeof e.data === 'string' ? [{ fileName: e.fileName, bytes: fromB64(e.data) }] : []);
}

/** Beim Start: gespeicherte Bauwerke und 3D-Modelle wieder einlesen */
export async function restoreImports() {
  try {
    const out: StructureDef[] = [];
    for (const e of storedFiles(STORE_IMPORTS)) {
      const r = await toStructure(e.bytes, e.fileName);
      if (r.ok) out.push(r.def);
    }
    structures = out;
  } catch { /* defekter Speicher: ohne Importe starten */ }
  try {
    meshes = storedFiles(STORE_MESHES).flatMap(e => {
      const r = toMesh(e.bytes, e.fileName);
      return r?.ok ? [r.def] : [];
    });
  } catch { /* ebenso */ }
}

export type AddResult = { ok: true; def: Subject; replaced: boolean; notes: string[] } | { ok: false; errors: string[] };

export const library = {
  /** alles nach id: mitgelieferte Tiere, eigene Vorlagen, Bauwerke, 3D-Modelle */
  get all(): Record<string, Subject> {
    return {
      ...BUILTIN, ...Object.fromEntries(custom.map(d => [d.id, d])),
      ...Object.fromEntries(structures.map(d => [d.id, d])), ...Object.fromEntries(meshes.map(d => [d.id, d])),
    };
  },
  get custom(): AnimalDef[] {
    return custom;
  },
  get structures(): StructureDef[] {
    return structures;
  },
  get meshes(): MeshDef[] {
    return meshes;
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
    if (meshes.some(d => d.id === id)) { meshes = meshes.filter(d => d.id !== id); persistMeshes(); }
  },
};

const isJsonFile = (file: File, head: Uint8Array) => {
  if (/\.json$/i.test(file.name)) return true;
  for (const b of head) { if (b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0xef || b === 0xbb || b === 0xbf) continue; return b === 0x7b; }
  return false;
};

const tooBig = (max: number) => ({ ok: false as const, errors: [`Die Datei ist zu groß (höchstens ${max / 1024 / 1024} MB).`] });

/** Datei lesen: JSON-Vorlage, Bauwerk oder 3D-Modell */
export async function readFile(file: File): Promise<AddResult> {
  if (file.size > MAX_MESH) return tooBig(MAX_MESH);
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
  // 3D-Modell: an der Endung erkannt, oder am Inhalt, wenn die Endung fehlt
  const known = /\.(schem|litematic|nbt|vox|schematic)$/i.test(file.name);
  const m = isMeshName(file.name) || !known ? toMesh(bytes, file.name) : null;
  if (m) {
    if (!m.ok) return m;
    const replaced = meshes.some(d => d.id === m.def.id);
    meshes = [...meshes.filter(d => d.id !== m.def.id), m.def];
    const notes = [...m.def.warnings];
    if (!persistMeshes()) notes.push('Das Modell ist zu groß, um es im Browser zu merken. Nach dem Neuladen der Seite musst du es neu laden.');
    return { ok: true, def: m.def, replaced, notes };
  }
  if (file.size > MAX_IMPORT) return tooBig(MAX_IMPORT);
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
  download(JSON.stringify(def.source, null, 2) + '\n', `${def.id}.tierstatue.json`, 'application/json');
}
