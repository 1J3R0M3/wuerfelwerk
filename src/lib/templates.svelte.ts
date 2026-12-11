/*
 * Bibliothek: mitgelieferte Tiere, selbst geladene Vorlagen (JSON), importierte Bauwerke
 * (.schem, .litematic, .nbt, .vox), 3D-Modelle (.stl, .obj, .3mf, ZIP) und eigene Bauwerke aus dem Editor.
 * Alles bleibt im Browser gespeichert: Dateien in IndexedDB, der Rest in localStorage.
 */

import { BUILTIN } from '../core/animals';
import { importStructure } from '../core/import';
import { MESH_EXTENSIONS, MeshError, parseModelFile, type Progress } from '../core/mesh';
import { loadTemplate } from '../core/template';
import type { AnimalDef, BuildResult, MeshDef, PartMap, StructureDef, StructureOrigin, Subject } from '../core/types';
import { freeName, structureFromBuild } from '../core/bauwerk';
import { exportFile } from '../core/export';
import { isZip } from '../core/zip';
import { download } from './download';
import { idbAll, idbAvailable, idbDelete, idbPut } from './idb';

const STORE = 'tierstatue-vorlagen';
/* früher: Dateien als Base64 in localStorage. Wird beim Start nach IndexedDB umgezogen. */
const STORE_IMPORTS = 'tierstatue-importe';
const STORE_MESHES = 'tierstatue-modelle';
const STORE_OWN = 'tierstatue-eigenbau';
/** id-Anfang gespeicherter Bauwerke (aus Figuren oder Kopien); importierte Dateien heißen bau-… */
const SAVED = 'bauwerk-';
/** größte Vorlagendatei */
export const MAX_FILE = 256 * 1024;
/** größte Bauwerk-Datei */
export const MAX_IMPORT = 64 * 1024 * 1024;
/** größte 3D-Modell-Datei: 3MF von MakerWorld und STL aus Scans sind oft sehr groß */
export const MAX_MESH = 500 * 1024 * 1024;
/** ohne IndexedDB werden Dateien bis zu dieser Größe in localStorage gemerkt */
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

/** Eigenes Bauwerk: startet leer, die Blöcke stehen als Änderungen des Pinsels (brush.svelte.ts) */
function ownBuild(id: string, name: string): StructureDef {
  return {
    kind: 'structure', id, name, format: 'own', fileName: name, bytes: new Uint8Array(),
    W: 1, H: 1, D: 1, palette: [''], data: new Uint16Array(1), blockCount: 0, warnings: [],
  };
}
function restoreOwn(): StructureDef[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORE_OWN) || '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap(e => e && typeof e.id === 'string' && /^eigen-[a-z0-9]+$/.test(e.id) && typeof e.name === 'string'
      ? [ownBuild(e.id, e.name.slice(0, 60) || 'Mein Bauwerk')] : []);
  } catch {
    return [];
  }
}

let custom = $state.raw<AnimalDef[]>(restoreTemplates());
let structures = $state.raw<StructureDef[]>(restoreOwn());
let meshes = $state.raw<MeshDef[]>([]);
let useIdb = false;

const isOwn = (d: StructureDef) => d.format === 'own';
function persistOwn() {
  try { localStorage.setItem(STORE_OWN, JSON.stringify(structures.filter(isOwn).map(d => ({ id: d.id, name: d.name })))); } catch { /* voll */ }
}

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

/** Ohne IndexedDB: Originaldateien als Base64 in localStorage; true, wenn alles gespeichert werden konnte */
function persistFiles(key: string, list: { fileName: string; bytes: Uint8Array }[]): boolean {
  const keep = list.filter(s => s.bytes.length <= MAX_REMEMBER);
  try {
    localStorage.setItem(key, JSON.stringify(keep.map(s => ({ fileName: s.fileName, data: toB64(s.bytes) }))));
    return keep.length === list.length;
  } catch {
    return false;
  }
}

/** Eine Datei merken; true, wenn es geklappt hat */
async function remember(kind: 'structure' | 'mesh', d: StructureDef | MeshDef): Promise<boolean> {
  const extra = d.kind === 'structure' ? { name: d.name, ...(d.parts ? { parts: d.parts } : {}), ...(d.origin ? { origin: d.origin } : {}) } : {};
  if (useIdb && await idbPut({ id: d.id, kind, fileName: d.fileName, bytes: d.bytes, ...extra })) return true;
  return kind === 'mesh' ? persistFiles(STORE_MESHES, meshes) : persistFiles(STORE_IMPORTS, structures.filter(s => !isOwn(s)));
}
function drop(kind: 'structure' | 'mesh', id: string) {
  if (useIdb) void idbDelete(id);
  else if (kind === 'mesh') persistFiles(STORE_MESHES, meshes);
  else persistFiles(STORE_IMPORTS, structures.filter(s => !isOwn(s)));
}

async function toStructure(bytes: Uint8Array, fileName: string): Promise<{ ok: true; def: StructureDef } | { ok: false; errors: string[] }> {
  const r = await importStructure(bytes, fileName);
  if (!r.ok) return r;
  return { ok: true, def: { ...r.imported, kind: 'structure', id: fileId(bytes), fileName, bytes } };
}

type MeshResult = { ok: true; def: MeshDef } | { ok: false; errors: string[] };

async function toMesh(bytes: Uint8Array, fileName: string, progress?: Progress): Promise<MeshResult | null> {
  try {
    const m = await parseModelFile(bytes, fileName, progress);
    if (!m) return null;
    const name = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim().slice(0, 60) || '3D-Modell';
    return { ok: true, def: { ...m, kind: 'mesh', id: fileId(bytes, 'modell-'), name, fileName, bytes } };
  } catch (e) {
    if (e instanceof MeshError) return { ok: false, errors: [e.message] };
    return { ok: false, errors: [`Das 3D-Modell konnte nicht gelesen werden: ${e instanceof Error ? e.message : String(e)}`] };
  }
}

const isMeshName = (name: string) => [...MESH_EXTENSIONS, '.zip'].some(e => name.toLowerCase().endsWith(e));

function storedFiles(key: string): { fileName: string; bytes: Uint8Array }[] {
  const list: unknown = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(list)) return [];
  return list.flatMap(e => e && typeof e.fileName === 'string' && typeof e.data === 'string' ? [{ fileName: e.fileName, bytes: fromB64(e.data) }] : []);
}

/** Beim Start: gespeicherte Bauwerke und 3D-Modelle wieder einlesen, alte Einträge aus localStorage umziehen */
export async function restoreImports() {
  useIdb = await idbAvailable();
  const files: { id?: string; kind: 'structure' | 'mesh'; fileName: string; bytes: Uint8Array; name?: string; parts?: PartMap; origin?: StructureOrigin }[] = [];
  if (useIdb) files.push(...await idbAll());
  let legacy = 0;
  try {
    for (const e of storedFiles(STORE_IMPORTS)) { files.push({ kind: 'structure', ...e }); legacy++; }
    for (const e of storedFiles(STORE_MESHES)) { files.push({ kind: 'mesh', ...e }); legacy++; }
  } catch { /* defekter Speicher */ }
  const own = structures.filter(isOwn), out: StructureDef[] = [], models: MeshDef[] = [];
  for (const f of files) {
    try {
      if (f.kind === 'structure') {
        const r = await toStructure(f.bytes, f.fileName);
        if (!r.ok) continue;
        const d: StructureDef = { ...r.def };
        // aus einer Figur gespeichert: eigene id; umbenannt: eigener Name; Teile nur, wenn sie zum Raster passen
        if (f.id?.startsWith(SAVED)) d.id = f.id;
        if (typeof f.name === 'string' && f.name.trim()) d.name = f.name.trim().slice(0, 60);
        if (f.parts && Array.isArray(f.parts.names) && f.parts.data?.length === d.W * d.H * d.D) d.parts = { names: f.parts.names, data: f.parts.data };
        if (f.origin && typeof f.origin.figure === 'string') d.origin = { figure: f.origin.figure, name: String(f.origin.name ?? '') };
        if (!out.some(x => x.id === d.id)) out.push(d);
      } else {
        const r = await toMesh(f.bytes, f.fileName);
        if (r?.ok && !models.some(d => d.id === r.def.id)) models.push(r.def);
      }
    } catch { /* einzelne kaputte Datei überspringen */ }
  }
  structures = [...own, ...out];
  meshes = models;
  if (useIdb && legacy) {
    let moved = true;
    for (const d of out) moved = await idbPut({ id: d.id, kind: 'structure', fileName: d.fileName, bytes: d.bytes }) && moved;
    for (const d of models) moved = await idbPut({ id: d.id, kind: 'mesh', fileName: d.fileName, bytes: d.bytes }) && moved;
    if (moved) try { localStorage.removeItem(STORE_IMPORTS); localStorage.removeItem(STORE_MESHES); } catch { /* egal */ }
  }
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
    const s = structures.find(d => d.id === id);
    if (s) {
      structures = structures.filter(d => d.id !== id);
      if (isOwn(s)) persistOwn(); else drop('structure', id);
    }
    if (meshes.some(d => d.id === id)) { meshes = meshes.filter(d => d.id !== id); drop('mesh', id); }
  },
  /** Neues, leeres eigenes Bauwerk */
  newBuild(name = 'Mein Bauwerk'): StructureDef {
    const taken = new Set(structures.map(d => d.name));
    let n = name, k = 1;
    while (taken.has(n)) n = `${name} ${++k}`;
    const d = ownBuild('eigen-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), n);
    structures = [...structures, d];
    persistOwn();
    return d;
  },
  /** Bauwerk umbenennen: eigene in localStorage, alle anderen mit ihrer Datei in IndexedDB */
  rename(id: string, name: string) {
    const clean = name.trim().slice(0, 60), d = structures.find(x => x.id === id);
    if (!clean || !d || d.name === clean) return;
    const next: StructureDef = isOwn(d) ? { ...d, name: clean, fileName: clean } : { ...d, name: clean };
    structures = structures.map(x => x.id === id ? next : x);
    if (isOwn(d)) persistOwn();
    else void remember('structure', next);
  },
  /**
   * Gebautes Raster als neues Bauwerk speichern (aus einer Figur oder als Kopie eines Bauwerks).
   * Gespeichert wird es als .schem-Datei, so kann man es auch exportieren und wieder laden.
   */
  async saveBuild(R: BuildResult, parts: PartMap | undefined, name: string, origin?: StructureOrigin): Promise<{ def: StructureDef; saved: boolean }> {
    const clean = freeName(name, structures.map(d => d.name));
    const id = SAVED + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    const bytes = await exportFile(R, 'schem', { name: clean });
    const def = structureFromBuild(R, parts, { id, name: clean, fileName: clean + '.schem', bytes, origin });
    structures = [...structures, def];
    return { def, saved: await remember('structure', def) };
  },
};

const isJsonFile = (file: File, head: Uint8Array) => {
  if (/\.json$/i.test(file.name)) return true;
  for (const b of head) { if (b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0xef || b === 0xbb || b === 0xbf) continue; return b === 0x7b; }
  return false;
};

const tooBig = (max: number) => ({ ok: false as const, errors: [`Die Datei ist zu groß (höchstens ${max / 1024 / 1024} MB).`] });

/** Datei lesen: JSON-Vorlage, Bauwerk oder 3D-Modell. progress meldet die Schritte für die Ladeanzeige. */
export async function readFile(file: File, progress: Progress = () => {}): Promise<AddResult> {
  if (file.size > MAX_MESH) return tooBig(MAX_MESH);
  progress('liest die Datei');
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
  const m = isMeshName(file.name) || isZip(bytes) || !known ? await toMesh(bytes, file.name, progress) : null;
  if (m) {
    if (!m.ok) return m;
    progress('speichert das Modell im Browser');
    const replaced = meshes.some(d => d.id === m.def.id);
    meshes = [...meshes.filter(d => d.id !== m.def.id), m.def];
    const notes = [...m.def.warnings];
    if (!await remember('mesh', m.def)) notes.push('Das Modell ließ sich nicht im Browser speichern. Nach dem Neuladen der Seite musst du es neu laden.');
    return { ok: true, def: m.def, replaced, notes };
  }
  if (file.size > MAX_IMPORT) return tooBig(MAX_IMPORT);
  const r = await toStructure(bytes, file.name);
  if (!r.ok) return r;
  const replaced = structures.some(d => d.id === r.def.id);
  structures = [...structures.filter(d => d.id !== r.def.id), r.def];
  const notes = [...r.def.warnings];
  if (!await remember('structure', r.def)) notes.push('Das Bauwerk ließ sich nicht im Browser speichern. Nach dem Neuladen der Seite musst du es neu importieren.');
  return { ok: true, def: r.def, replaced, notes };
}

/** Vorlage als Datei herunterladen, z. B. als Ausgangspunkt für ein eigenes Tier */
export function downloadTemplate(def: AnimalDef) {
  download(JSON.stringify(def.source, null, 2) + '\n', `${def.id}.wuerfelwerk.json`, 'application/json');
}
