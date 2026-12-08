/*
 * 3D-Modelle in Archiven: 3MF (Bambu Studio, PrusaSlicer, MakerWorld) und ZIP-Dateien mit STL, OBJ oder 3MF darin.
 *
 * 3MF ist ein ZIP mit XML. Gelesen werden Bauteile samt Verschiebung und Drehung, Farben nach dem 3MF-Standard
 * (basematerials, colorgroup) und die Filamentfarben von Bambu Studio und PrusaSlicer, auch bemalte Flächen.
 * Hilfskörper der Slicer (Modifier, Stützen-Blocker) gehören nicht zur Figur und fallen weg.
 * Jede Farbe bzw. jedes Teil wird eine Gruppe, die später einen eigenen Block bekommt.
 */

import { COLORS, colorHex, type ColorName } from '../blocks';
import { isZip, readZip, ZipError, type ZipEntry } from '../zip';
import { checkCount, MAX_TRIANGLES, MeshError, ONE_GROUP, parseMesh, parseOBJ, parseSTL, type MeshGroup, type ParsedMesh } from './parse';

/** Schritte für die Ladeanzeige */
export type Progress = (stage: string) => void;

/** Höchstens so viele Teile oder Farben; der Rest geht in die nächstliegende Farbe */
export const MAX_GROUPS = 24;

const COLOR_DE: Record<ColorName, string> = {
  white: 'Weiß', light_gray: 'Hellgrau', gray: 'Grau', black: 'Schwarz', brown: 'Braun', red: 'Rot', orange: 'Orange', yellow: 'Gelb',
  lime: 'Hellgrün', green: 'Grün', cyan: 'Türkis', light_blue: 'Hellblau', blue: 'Blau', purple: 'Violett', magenta: 'Magenta', pink: 'Rosa',
};
const hexRgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const DYES = COLORS.map(c => [c, hexRgb(colorHex(c))] as const);

/** Deutscher Name der nächstliegenden Grundfarbe */
export function colorName(rgb: readonly number[]): string {
  let best: ColorName = 'white', d = Infinity;
  for (const [c, v] of DYES) {
    const dr = rgb[0] - v[0], dg = rgb[1] - v[1], db = rgb[2] - v[2], e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (e < d) { d = e; best = c; }
  }
  return COLOR_DE[best];
}

/* ---------- Bemalung (paint_color) ---------- */

/**
 * Bemalte Dreiecke speichern Bambu Studio und PrusaSlicer als Baum aus Teildreiecken, hexadezimal und von hinten
 * gelesen: je Knoten 2 Bit Anzahl der Teilungen, bei Blättern 2 Bit Zustand (3 heißt: 4 weitere Bit + 3).
 * Zustand n ist Filament n, 0 heißt unbemalt. Zurück kommt der Zustand mit der größten Fläche.
 */
export function paintState(code: string): number {
  let pos = code.length - 1, nib = 0, left = 0;
  const bit = () => {
    if (!left) {
      if (pos < 0) throw new Error('zu kurz');
      nib = parseInt(code[pos--], 16);
      if (Number.isNaN(nib)) throw new Error('kein Hex');
      left = 4;
    }
    const b = nib & 1;
    nib >>= 1;
    left--;
    return b;
  };
  const bits = (n: number) => { let v = 0; for (let i = 0; i < n; i++) v |= bit() << i; return v; };
  const area = new Map<number, number>();
  const node = (w: number, depth: number) => {
    if (depth > 24) throw new Error('zu tief');
    const split = bits(2);
    if (split) {
      bits(2);
      const kids = split + 1;
      for (let c = 0; c < kids; c++) node(w / kids, depth + 1);
    } else {
      let st = bits(2);
      if (st === 3) st = 3 + bits(4);
      area.set(st, (area.get(st) ?? 0) + w);
    }
  };
  try { node(1, 0); } catch { return 0; }
  let best = 0, max = -1;
  for (const [st, a] of area) if (a > max) { max = a; best = st; }
  return best;
}

/* ---------- XML lesen, ohne DOM: die Dateien sind oft Hunderte MB groß ---------- */

const attr = (tag: string, name: string): string | undefined => {
  const i = tag.indexOf(' ' + name + '="');
  if (i < 0) {
    // auch mit Zeilenumbruch oder Tab davor
    const m = new RegExp(`[\\s]${name.replace(':', '\\:')}="([^"]*)"`).exec(tag);
    return m ? m[1] : undefined;
  }
  const s = i + name.length + 3;
  return tag.slice(s, tag.indexOf('"', s));
};
/** wie attr, aber für Namen mit beliebigem Namensraum, z. B. p:path */
const attrNs = (tag: string, name: string) => attr(tag, name) ?? new RegExp(`\\s\\w+:${name}="([^"]*)"`).exec(tag)?.[1];
const local = (name: string) => { const i = name.indexOf(':'); return i < 0 ? name : name.slice(i + 1); };
const decodeXml = (s: string) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e: string) =>
  e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'amp' ? '&' : e === 'quot' ? '"' : e === 'apos' ? "'"
    : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));

/** 3MF-Matrix: zwölf Zahlen, Zeilenvektor mal Matrix */
type M = number[];
const ID: M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
function parseM(s: string | undefined): M {
  if (!s) return ID;
  const v = s.trim().split(/\s+/).map(Number);
  return v.length === 12 && v.every(Number.isFinite) ? v : ID;
}
/** erst a, dann b */
function mul(a: M, b: M): M {
  const o = new Array<number>(12);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    let s = r === 3 ? b[9 + c] : 0;
    for (let k = 0; k < 3; k++) s += a[r * 3 + k] * b[k * 3 + c];
    o[r * 3 + c] = s;
  }
  return o;
}

interface Comp { objectid: string; path?: string; T: M }
interface Obj {
  id: string;
  name?: string;
  type: string;
  verts: number[];
  /** je Dreieck drei Eckpunkte */
  tris: number[];
  /** je Dreieck Farbe als 0xRRGGBB, −1 ohne */
  col: number[];
  /** je Dreieck Bemalung (Filament), 0 ohne */
  paint: number[];
  comps: Comp[];
}
interface ModelFile { objects: Map<string, Obj>; items: { objectid: string; T: M; printable: boolean }[] }

const packHex = (h: string | undefined) => {
  if (!h || !/^#[0-9a-f]{6}/i.test(h)) return -1;
  return parseInt(h.slice(1, 7), 16);
};

function parseModel(text: string): ModelFile {
  const objects = new Map<string, Obj>(), items: ModelFile['items'] = [];
  const props = new Map<string, number[]>(); // basematerials und colorgroup: id → Farben
  let obj: Obj | null = null, group: number[] | null = null;
  let objPid: string | undefined, objP1: string | undefined;
  const re = /<(\/?)([\w:]+)([^>]*)>/g;
  for (let m; (m = re.exec(text));) {
    const close = m[1] === '/', name = local(m[2]), tag = m[3];
    if (close) {
      if (name === 'object') obj = null;
      else if (name === 'basematerials' || name === 'colorgroup') group = null;
      continue;
    }
    switch (name) {
      case 'vertex':
        if (obj) obj.verts.push(+(attr(tag, 'x') ?? NaN), +(attr(tag, 'y') ?? NaN), +(attr(tag, 'z') ?? NaN));
        break;
      case 'triangle': {
        if (!obj) break;
        obj.tris.push(+(attr(tag, 'v1') ?? -1), +(attr(tag, 'v2') ?? -1), +(attr(tag, 'v3') ?? -1));
        const pid = attr(tag, 'pid') ?? objPid, p1 = attr(tag, 'p1') ?? objP1;
        const list = pid !== undefined ? props.get(pid) : undefined;
        obj.col.push(list && p1 !== undefined ? list[+p1] ?? -1 : -1);
        const paint = attr(tag, 'paint_color') ?? attr(tag, 'slic3rpe:mmu_segmentation');
        obj.paint.push(paint ? paintState(paint) : 0);
        if (obj.tris.length / 3 > MAX_TRIANGLES) checkCount(obj.tris.length / 3);
        break;
      }
      case 'object':
        if (tag.endsWith('/')) break;
        obj = { id: attr(tag, 'id') ?? '', name: attr(tag, 'name'), type: attr(tag, 'type') ?? 'model', verts: [], tris: [], col: [], paint: [], comps: [] };
        objPid = attr(tag, 'pid');
        objP1 = attr(tag, 'pindex');
        objects.set(obj.id, obj);
        break;
      case 'component':
        if (obj) obj.comps.push({ objectid: attr(tag, 'objectid') ?? '', path: attrNs(tag, 'path'), T: parseM(attr(tag, 'transform')) });
        break;
      case 'item':
        items.push({ objectid: attr(tag, 'objectid') ?? '', T: parseM(attr(tag, 'transform')), printable: attr(tag, 'printable') !== '0' });
        break;
      case 'basematerials':
      case 'colorgroup':
        props.set(attr(tag, 'id') ?? '', group = []);
        if (tag.endsWith('/')) group = null;
        break;
      case 'base':
        group?.push(packHex(attr(tag, 'displaycolor')));
        break;
      case 'color':
        group?.push(packHex(attr(tag, 'color')));
        break;
    }
  }
  return { objects, items };
}

/* ---------- Slicer-Einstellungen: Filamente je Objekt und Teil ---------- */

interface SlicerInfo {
  /** Objekt-ID → Filament */
  object: Map<string, number>;
  /** „Objekt/Teil“ → Filament und Art; Teile ohne normal_part gehören nicht zur Figur */
  part: Map<string, { extruder?: number; subtype: string; name?: string }>;
  objectName: Map<string, string>;
  /** Filamentfarben, Filament 1 an Stelle 0 */
  colors: number[];
}

function parseSlicer(config: string | null, project: string | null): SlicerInfo {
  const info: SlicerInfo = { object: new Map(), part: new Map(), objectName: new Map(), colors: [] };
  if (config) {
    let objId: string | null = null, partKey: string | null = null;
    const re = /<(\/?)(\w+)([^>]*?)\/?>/g;
    for (let m; (m = re.exec(config));) {
      const close = m[1] === '/', name = m[2], tag = m[3];
      if (close) { if (name === 'part' || name === 'volume') partKey = null; else if (name === 'object') objId = null; continue; }
      if (name === 'object') objId = attr(tag, 'id') ?? null;
      else if ((name === 'part' || name === 'volume') && objId !== null) {
        // Bambu: <part id="…" subtype="…">; PrusaSlicer: <volume firstid lastid>, ohne Teil-ID im Modell
        partKey = objId + '/' + (attr(tag, 'id') ?? attr(tag, 'firstid') ?? '');
        info.part.set(partKey, { subtype: attr(tag, 'subtype') ?? 'normal_part' });
      } else if (name === 'metadata') {
        const key = attr(tag, 'key') ?? attr(tag, 'type'), value = attr(tag, 'value');
        if (value === undefined) continue;
        const p = partKey ? info.part.get(partKey) : undefined;
        if (key === 'extruder') {
          const e = parseInt(value, 10);
          if (!(e > 0)) continue;
          if (p) p.extruder = e;
          else if (objId !== null) info.object.set(objId, e);
        } else if (key === 'name') {
          if (p) p.name = decodeXml(value);
          else if (objId !== null) info.objectName.set(objId, decodeXml(value));
        } else if (key === 'volume_type' && p) {
          p.subtype = value === 'ModelPart' ? 'normal_part' : value;
        }
      }
    }
  }
  if (project) {
    try {
      const j = JSON.parse(project) as Record<string, unknown>;
      const list = j.filament_colour ?? j.filament_color;
      if (Array.isArray(list)) info.colors = list.map(v => packHex(typeof v === 'string' ? v : undefined));
    } catch {
      // PrusaSlicer: Textzeilen „; extruder_colour = #FF0000;#00FF00“
      const m = /^;?\s*(?:extruder_colour|filament_colour)\s*=\s*(.+)$/m.exec(project);
      if (m) info.colors = m[1].split(';').map(s => packHex(s.trim()));
    }
  }
  return info;
}

/* ---------- 3MF zusammensetzen ---------- */

interface Builder3 { pos: number[]; col: number[]; part: string[]; partOf: number[]; warnings: string[] }

const find = (entries: ZipEntry[], path: string) => {
  const p = path.replace(/^\//, '').toLowerCase();
  return entries.find(e => e.name.replace(/^\//, '').toLowerCase() === p);
};
const readText = async (e: ZipEntry | undefined) => e ? new TextDecoder().decode(await e.read()) : null;

async function read3MFEntries(entries: ZipEntry[], progress: Progress): Promise<{ mesh: Builder3; colored: boolean }> {
  const rels = await readText(find(entries, '_rels/.rels'));
  const start = rels && /Target="([^"]+\.model)"/i.exec(rels)?.[1];
  const rootPath = (start || '3D/3dmodel.model').replace(/^\//, '');
  const files = new Map<string, ModelFile>();
  const load = async (path: string) => {
    const key = path.replace(/^\//, '').toLowerCase();
    let f = files.get(key);
    if (f) return f;
    const e = find(entries, key);
    if (!e) throw new MeshError(`Im 3MF fehlt der Teil „${path}“.`);
    progress(`liest ${e.name.replace(/^.*\//, '')}`);
    f = parseModel(await readText(e) ?? '');
    files.set(key, f);
    return f;
  };
  const root = await load(rootPath);
  // Unterdateien vorab laden, damit das Zusammensetzen ohne await geht
  const pending = [rootPath];
  for (let i = 0; i < pending.length; i++) {
    const f = await load(pending[i]);
    for (const o of f.objects.values()) for (const c of o.comps) if (c.path && !files.has(c.path.replace(/^\//, '').toLowerCase())) pending.push(c.path);
  }
  const slicer = parseSlicer(
    await readText(find(entries, 'Metadata/model_settings.config') ?? find(entries, 'Metadata/Slic3r_PE_model.config')),
    await readText(find(entries, 'Metadata/project_settings.config') ?? find(entries, 'Metadata/Slic3r_PE.config')),
  );
  const fil = (e: number | undefined) => e && e > 0 ? slicer.colors[e - 1] ?? -1 : -1;

  const out: Builder3 = { pos: [], col: [], part: [], partOf: [], warnings: [] };
  let skipped = 0, bad = 0;
  const partIndex = new Map<string, number>();
  const emit = (file: ModelFile, id: string, T: M, rootId: string, partName: string, extruder: number | undefined, depth: number) => {
    const o = file.objects.get(id);
    if (!o || depth > 16) return;
    if (o.type !== 'model' && o.type !== 'solidsupport') return;
    for (const c of o.comps) {
      const info = slicer.part.get(rootId + '/' + c.objectid);
      if (info && info.subtype !== 'normal_part') { skipped++; continue; }
      const f = c.path ? files.get(c.path.replace(/^\//, '').toLowerCase()) : file;
      if (f) emit(f, c.objectid, mul(c.T, T), rootId, info?.name ?? partName, info?.extruder ?? extruder, depth + 1);
    }
    if (!o.tris.length) return;
    let pi = partIndex.get(partName);
    if (pi === undefined) { partIndex.set(partName, pi = out.part.length); out.part.push(partName); }
    const v = o.verts, nv = v.length / 3;
    for (let t = 0; t < o.tris.length; t += 3) {
      const a = o.tris[t], b = o.tris[t + 1], c = o.tris[t + 2];
      if (!(a >= 0 && b >= 0 && c >= 0 && a < nv && b < nv && c < nv)) { bad++; continue; }
      let ok = true;
      const start = out.pos.length;
      for (const q of [a, b, c]) {
        const x = v[q * 3], y = v[q * 3 + 1], z = v[q * 3 + 2];
        const X = x * T[0] + y * T[3] + z * T[6] + T[9], Y = x * T[1] + y * T[4] + z * T[7] + T[10], Z = x * T[2] + y * T[5] + z * T[8] + T[11];
        if (!Number.isFinite(X) || !Number.isFinite(Y) || !Number.isFinite(Z)) ok = false;
        out.pos.push(X, Y, Z);
      }
      if (!ok) { out.pos.length = start; bad++; continue; }
      const ti = t / 3, paint = o.paint[ti];
      out.col.push(o.col[ti] >= 0 ? o.col[ti] : paint ? fil(paint) : fil(extruder));
      out.partOf.push(pi);
    }
  };
  for (const it of root.items) {
    if (!it.printable) continue;
    const name = slicer.objectName.get(it.objectid) ?? root.objects.get(it.objectid)?.name ?? `Teil ${partIndex.size + 1}`;
    emit(root, it.objectid, it.T, it.objectid, decodeXml(name), slicer.object.get(it.objectid), 0);
  }
  if (skipped) out.warnings.push(`${skipped} Hilfskörper des Slicers (Modifier, Stützen-Blocker) wurden weggelassen.`);
  if (bad) out.warnings.push(`${bad} defekte Dreiecke wurden weggelassen.`);
  return { mesh: out, colored: out.col.some(c => c >= 0) };
}

/* ---------- Gruppen bilden ---------- */

/**
 * Gruppen aus Farben (wenn es welche gibt) oder aus Teilen. Zu viele Farben werden zusammengelegt:
 * die häufigsten bleiben, der Rest geht zur ähnlichsten.
 */
function groupsOf(col: number[], partOf: number[], parts: string[], colored: boolean): { groups: MeshGroup[]; tri: Uint16Array } {
  const n = partOf.length, tri = new Uint16Array(n);
  if (!colored) {
    if (parts.length <= 1) return { groups: ONE_GROUP, tri };
    const keep = parts.slice(0, MAX_GROUPS);
    for (let t = 0; t < n; t++) tri[t] = Math.min(partOf[t], keep.length - 1);
    // gleiche Namen unterscheidbar machen
    const seen = new Map<string, number>();
    return { groups: keep.map(p => { const k = (seen.get(p) ?? 0) + 1; seen.set(p, k); return { name: k > 1 ? `${p} (${k})` : p }; }), tri };
  }
  // Dreiecke ohne Farbe bekommen die häufigste
  const count = new Map<number, number>();
  for (const c of col) if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1);
  const sorted = [...count.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  const keep = sorted.slice(0, MAX_GROUPS);
  const rgbOf = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as [number, number, number];
  const index = new Map<number, number>();
  keep.forEach((c, i) => index.set(c, i));
  for (const c of sorted.slice(MAX_GROUPS)) {
    const v = rgbOf(c);
    let best = 0, d = Infinity;
    keep.forEach((k, i) => {
      const w = rgbOf(k), e = (v[0] - w[0]) ** 2 + (v[1] - w[1]) ** 2 + (v[2] - w[2]) ** 2;
      if (e < d) { d = e; best = i; }
    });
    index.set(c, best);
  }
  for (let t = 0; t < n; t++) tri[t] = col[t] >= 0 ? index.get(col[t])! : 0;
  const names = new Map<string, number>();
  const groups = keep.map(c => {
    const rgb = rgbOf(c), base = colorName(rgb), k = (names.get(base) ?? 0) + 1;
    names.set(base, k);
    return { name: k > 1 ? `${base} ${k}` : base, rgb };
  });
  // gleich benannte Farben: alle durchnummerieren
  for (const g of groups) if ((names.get(g.name) ?? 0) > 1) g.name += ' 1';
  return { groups, tri };
}

function finish3(b: Builder3, colored: boolean, format: ParsedMesh['format']): ParsedMesh {
  const n = b.partOf.length;
  checkCount(n);
  const { groups, tri } = groupsOf(b.col, b.partOf, b.part, colored);
  return { format, up: 'z', positions: Float32Array.from(b.pos), triCount: n, groups, tri: groups.length > 1 ? tri : undefined, warnings: b.warnings };
}

export async function parse3MF(bytes: Uint8Array, progress: Progress = () => {}): Promise<ParsedMesh> {
  let entries: ZipEntry[];
  try { entries = readZip(bytes); } catch (e) { throw new MeshError(e instanceof ZipError ? e.message : 'Die 3MF-Datei ist beschädigt.'); }
  const { mesh, colored } = await read3MFEntries(entries, progress);
  return finish3(mesh, colored, '3mf');
}

/** ZIP mit Modellen: alle STL, OBJ und 3MF darin werden zu einer Figur, jede Datei ein Teil */
export async function parseZipModels(bytes: Uint8Array, progress: Progress = () => {}): Promise<ParsedMesh> {
  let entries: ZipEntry[];
  try { entries = readZip(bytes); } catch (e) { throw new MeshError(e instanceof ZipError ? e.message : 'Das ZIP-Archiv ist beschädigt.'); }
  // ein 3MF, das als .zip umbenannt wurde
  if (find(entries, '3D/3dmodel.model') || entries.some(e => /\.model$/i.test(e.name))) {
    const { mesh, colored } = await read3MFEntries(entries, progress);
    return finish3(mesh, colored, '3mf');
  }
  const models = entries.filter(e => !/(^|\/)(__MACOSX|\.)/.test(e.name) && /\.(stl|obj|3mf)$/i.test(e.name));
  if (!models.length) throw new MeshError('Im ZIP-Archiv ist kein 3D-Modell (.stl, .obj oder .3mf).');
  if (models.length > 64) throw new MeshError(`Das ZIP-Archiv enthält ${models.length} Modelle. Mehr als 64 auf einmal gehen nicht.`);
  const b: Builder3 = { pos: [], col: [], part: [], partOf: [], warnings: [] };
  let colored = false;
  for (const e of models) {
    const file = e.name.replace(/^.*\//, ''), label = file.replace(/\.[^.]+$/, '');
    progress(`entpackt ${file}`);
    const data = await e.read();
    let m: ParsedMesh;
    try {
      m = /\.3mf$/i.test(file) ? await parse3MF(data, progress) : /\.obj$/i.test(file) ? parseOBJ(data) : parseSTL(data);
    } catch (err) {
      b.warnings.push(`„${file}“ wurde übersprungen: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    // OBJ hat y oben, STL und 3MF z: alles auf z oben bringen, damit die Teile zusammenpassen
    const pos = m.positions;
    for (let t = 0; t < m.triCount; t++) {
      const g = m.tri ? m.tri[t] : 0, grp = m.groups[g];
      const name = m.groups.length > 1 ? `${label}: ${grp.name}` : label;
      let pi = b.part.indexOf(name);
      if (pi < 0) { pi = b.part.length; b.part.push(name); }
      b.partOf.push(pi);
      b.col.push(grp.rgb ? (grp.rgb[0] << 16) | (grp.rgb[1] << 8) | grp.rgb[2] : -1);
      for (let c = 0; c < 9; c += 3) {
        const x = pos[t * 9 + c], y = pos[t * 9 + c + 1], z = pos[t * 9 + c + 2];
        if (m.up === 'y') b.pos.push(x, -z, y); else b.pos.push(x, y, z);
      }
    }
    if (b.partOf.length > MAX_TRIANGLES) checkCount(b.partOf.length);
    if (m.tri && m.groups.some(g => g.rgb)) colored = true;
    b.warnings.push(...m.warnings.map(w => `${file}: ${w}`));
  }
  if (!b.partOf.length) throw new MeshError(b.warnings[0] ?? 'Im ZIP-Archiv ist kein lesbares 3D-Modell.');
  // Farben nur, wenn alle Teile welche haben; sonst nach Dateien
  if (colored && b.col.some(c => c < 0)) colored = false;
  const r = finish3(b, colored, 'zip');
  return { ...r, up: 'z' };
}

/** STL, OBJ, 3MF oder ZIP; null, wenn es kein 3D-Modell ist */
export async function parseModelFile(bytes: Uint8Array, fileName: string, progress: Progress = () => {}): Promise<ParsedMesh | null> {
  if (isZip(bytes)) {
    if (/\.3mf$/i.test(fileName)) return parse3MF(bytes, progress);
    if (/\.(zip|stl|obj)$/i.test(fileName) || !/\.(schem|litematic|nbt|vox)$/i.test(fileName)) return parseZipModels(bytes, progress);
    return null;
  }
  return parseMesh(bytes, fileName);
}
