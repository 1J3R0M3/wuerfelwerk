/*
 * Zustand des Editors: geöffnete Vorlage, Auswahl, Rückgängig/Wiederholen und der Entwurf im Browser.
 * Der Editor bearbeitet entweder eine Vorlage (Formen und Blöcke) oder ein Bauwerk bzw. 3D-Modell (nur Blöcke).
 * Rückgängig gilt für beides in der Reihenfolge, in der man es getan hat.
 * Die Vorlage wird direkt bearbeitet (tief reaktiv). Nach jeder abgeschlossenen Änderung (Ziehen beendet,
 * Feld verlassen, Teil hinzugefügt …) ruft die Oberfläche commit() auf: das merkt den Stand für „Rückgängig“.
 */

import { BUILTIN } from '../core/animals';
import { EYES } from '../core/eyes';
import {
  clone, copyTemplate, evalEnv, pretty, evalPart, flipPart, freeId, movePart, newPart, partCenter, starterTemplate, tidy, type ShapeKind, type V3,
} from '../core/editor/doc';
import { History } from '../core/editor/history';
import { compileTemplate } from '../core/template/compile';
import { FORMAT, type TemplateJSON } from '../core/template/format';
import { validateTemplate } from '../core/template/validate';
import type { AnimalDef } from '../core/types';
import { download } from './download';
import { addFile, chooseBauwerk, settings } from './state.svelte';
import { chooseFigure } from './figures.svelte';
import { ui } from './ui.svelte';
import { library } from './templates.svelte';
import { brush, redo as blockRedo, setTool, undo as blockUndo, type BrushCtx } from './brush.svelte';

export type Sel = { kind: 'part' | 'eye' | 'nose'; i: number };
export type ViewName = '3d' | 'front' | 'side' | 'top';
export type EditorTab = 'parts' | 'blocks' | 'figure' | 'source';

const STORE = 'tierstatue-werkstatt';
const EYE_COLORS = EYES.map(e => e[0]);

interface Draft {
  doc: TemplateJSON;
  /** id einer eigenen Vorlage, die beim Speichern ersetzt wird; sonst null */
  editing: string | null;
}

export const editor = $state({
  open: false,
  /** Bauwerk oder 3D-Modell, dessen Blöcke bearbeitet werden; null: die Vorlage in doc */
  subject: null as string | null,
  /** Begrüßung im Editor: frisch geladenes 3D-Modell oder neues Bauwerk */
  hello: null as 'model' | 'build' | null,
  doc: null as TemplateJSON | null,
  editing: null as string | null,
  sel: null as Sel | null,
  /** Vorschau: gewählte Optionen und Fell */
  opts: {} as Record<string, string>,
  coat: '',
  scale: 1.2,
  view: '3d' as ViewName,
  /** alle Formen durchsichtig zeigen (sonst nur die gewählte) */
  shapes: true,
  tab: 'parts' as EditorTab,
  /** rechte Leiste eingeklappt */
  panelClosed: false,
  /** nur bis zu dieser Ebene zeigen und bearbeiten; null: alle */
  layer: null as number | null,
  canUndo: false,
  canRedo: false,
  /** Änderungen seit dem Öffnen bzw. dem letzten Übernehmen */
  dirty: false,
  /** Meldungen beim Übernehmen */
  saveErrors: [] as string[],
});

let history = new History('');
/* Reihenfolge der Schritte über Vorlage und Blöcke hinweg */
let order: ('doc' | 'blocks')[] = [], undone: ('doc' | 'blocks')[] = [];

function syncHistory() {
  editor.canUndo = order.length > 0;
  editor.canRedo = undone.length > 0;
}
function resetOrder() {
  order = [];
  undone = [];
}

const snapshot = () => JSON.stringify(editor.doc);

function persist() {
  try {
    if (!editor.doc) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ doc: editor.doc, editing: editor.editing, open: editor.open && !editor.subject, dirty: editor.dirty }));
  } catch { /* Speicher voll oder gesperrt */ }
}

/** Optionen und Fell der Vorschau an die Vorlage anpassen */
function fitPreview() {
  const t = editor.doc;
  if (!t) return;
  const opts: Record<string, string> = {};
  for (const o of t.options) opts[o.key] = o.choices.some(c => c[0] === editor.opts[o.key]) ? editor.opts[o.key] : o.default;
  editor.opts = opts;
  if (!Object.hasOwn(t.coats, editor.coat)) editor.coat = Object.hasOwn(t.coats, t.defaults.coat) ? t.defaults.coat : Object.keys(t.coats)[0] ?? '';
  const s = editor.sel;
  if (s && !(s.kind === 'part' ? t.parts[s.i] : (s.kind === 'eye' ? t.eyes : t.nose)?.spots[s.i])) editor.sel = null;
}

/** Ungespeicherte Änderungen nicht stillschweigend überschreiben */
function mayReplace() {
  if (!editor.doc || !editor.dirty) return true;
  try { return confirm(`Der Entwurf „${editor.doc.name}“ hat Änderungen, die noch nicht übernommen sind. Trotzdem neu anfangen?`); } catch { return true; }
}

function start(doc: TemplateJSON, editing: string | null) {
  editor.subject = null;
  editor.layer = null;
  setTool('select');
  resetOrder();
  editor.doc = doc;
  editor.dirty = false;
  editor.editing = editing;
  editor.sel = null;
  editor.opts = {};
  editor.coat = '';
  editor.saveErrors = [];
  editor.tab = 'parts';
  editor.open = true;
  fitPreview();
  history.reset(snapshot());
  syncHistory();
  persist();
}

const taken = (id: string) => Object.hasOwn(library.all, id) || Object.hasOwn(BUILTIN, id);

/** Neue Figur aus der Startvorlage */
export function openNew() {
  if (!mayReplace()) return;
  start(starterTemplate(freeId('meine-figur', taken)), null);
}

/** Vorhandenes Tier bearbeiten: eigene Vorlagen direkt, mitgelieferte als Kopie */
export function openFrom(def: AnimalDef) {
  if (!mayReplace()) return;
  if (!def.builtin) start(clone(def.source), def.id);
  else start(copyTemplate(def.source, freeId(`${def.id}-eigen`, taken), `${def.name} (Kopie)`.slice(0, 40)), null);
}

/** Kopie einer Figur im Editor öffnen; das Original bleibt unverändert */
export function cloneFigure(def: AnimalDef) {
  if (!mayReplace()) return;
  start(copyTemplate(def.source, freeId(`${def.id}-kopie`, taken), `${def.name} (Kopie)`.slice(0, 40)), null);
}

/** Entwurf von früher weiterbearbeiten */
export function resume() {
  if (!editor.doc) return;
  if (editor.subject) { editor.subject = null; resetOrder(); syncHistory(); }
  editor.layer = null;
  if (brush.tool !== 'select') setTool('select');
  editor.open = true;
  persist();
}

/** Blöcke eines Bauwerks bearbeiten; die Vorlage im Entwurf bleibt unberührt. Figuren ändert man über ihre Formen. */
export function openSubject(id: string, hello: 'model' | 'build' | null = null) {
  if (library.all[id]?.kind !== 'structure') return;
  editor.subject = id;
  editor.layer = null;
  editor.hello = hello;
  if (brush.tool === 'select') setTool('add');
  resetOrder();
  syncHistory();
  editor.open = true;
}

/** Datei laden: Figuren erscheinen im Reiter „Figuren“, Bauwerke im Reiter „Bauwerke“ */
export async function loadFile(file: File) {
  await addFile(file);
}

/** Neues, leeres Bauwerk anlegen und im Editor öffnen */
export function newBuild() {
  const d = library.newBuild();
  chooseBauwerk(d.id);
  ui.tab = 'bauwerke';
  // Eigene Bauwerke beginnen auf leerer Fläche: kein Sockel (lässt sich unter Einstellungen wieder einschalten)
  settings.pedestal = false;
  setTool('add');
  openSubject(d.id, 'build');
}

export function hasDraft() {
  return !!editor.doc;
}

export function close() {
  editor.open = false;
  editor.subject = null;
  editor.hello = null;
  persist();
}

/** Entwurf verwerfen */
export function discard() {
  editor.doc = null;
  editor.editing = null;
  editor.open = false;
  editor.subject = null;
  editor.sel = null;
  history.reset('');
  resetOrder();
  syncHistory();
  persist();
}

/** Abgeschlossene Änderung merken */
export function commit() {
  if (!editor.doc) return;
  fitPreview();
  if (history.push(snapshot())) { editor.dirty = true; persist(); order.push('doc'); undone = []; }
  editor.saveErrors = [];
  syncHistory();
}

/** Ein Strich mit dem Block-Pinsel ist fertig */
export function noteBlocks() {
  order.push('blocks');
  undone = [];
  syncHistory();
}

function restore(s: string | null) {
  if (s === null) return;
  editor.doc = JSON.parse(s);
  editor.dirty = true;
  fitPreview();
  syncHistory();
  persist();
}
/** Letzten Schritt zurücknehmen, ob an der Vorlage oder an den Blöcken */
export function undo(ctx: BrushCtx | null) {
  const k = order.pop();
  if (!k) return;
  if (k === 'doc') restore(history.undo());
  else if (ctx) blockUndo(ctx);
  undone.push(k);
  syncHistory();
}
export function redo(ctx: BrushCtx | null) {
  const k = undone.pop();
  if (!k) return;
  if (k === 'doc') restore(history.redo());
  else if (ctx) blockRedo(ctx);
  order.push(k);
  syncHistory();
}

/** Ganze Vorlage ersetzen (Quelltext) */
export function replaceDoc(t: TemplateJSON) {
  editor.doc = t;
  commit();
}

/* ---------- Teile ---------- */

const env = () => evalEnv(editor.doc!, editor.opts, 1, 1 / editor.scale);

/** neues Teil oben in der Liste (oben liegende Teile überdecken untere); neben dem gewählten Teil */
export function addPart(kind: ShapeKind) {
  const t = editor.doc;
  if (!t) return;
  let at: V3 = [0, 3, -1];
  const s = editor.sel, cur = s?.kind === 'part' ? t.parts[s.i] : null;
  const n = cur ? evalPart(cur, env()) : null;
  if (n) { const c = partCenter(n); at = [c[0], c[1] + 0.8, c[2] - 0.8]; }
  const p = newPart(kind, at, cur?.zone ?? (kind === 'tube' ? 'leg' : kind === 'pyramid' ? 'ear' : 'body'));
  // bei Varianten: nur in der gerade gezeigten
  if (cur?.when) p.when = clone(cur.when);
  t.parts.unshift(p);
  editor.sel = { kind: 'part', i: 0 };
  commit();
}

export function duplicate() {
  const t = editor.doc, s = editor.sel;
  if (!t || !s) return;
  if (s.kind === 'part') {
    const p = clone(t.parts[s.i]);
    p.id = undefined;
    // gegenüber einsetzen (z. B. zweites Bein); gespiegelte Teile etwas nach hinten, damit man die Kopie sieht
    if (!p.mirror) flipPart(p);
    else movePart(p, [0, 0, 0.8]);
    t.parts.splice(s.i, 0, p);
  } else {
    const f = s.kind === 'eye' ? t.eyes : t.nose;
    if (!f) return;
    const c = clone(f.spots[s.i]);
    c.x = typeof c.x === 'number' ? -c.x : `-(${c.x})`;
    f.spots.splice(s.i + 1, 0, c);
    editor.sel = { kind: s.kind, i: s.i + 1 };
  }
  commit();
}

export function remove() {
  const t = editor.doc, s = editor.sel;
  if (!t || !s) return;
  if (s.kind === 'part') {
    if (t.parts.length <= 1) return;
    t.parts.splice(s.i, 1);
    editor.sel = t.parts.length ? { kind: 'part', i: Math.min(s.i, t.parts.length - 1) } : null;
  } else {
    const key = s.kind === 'eye' ? 'eyes' : 'nose', f = t[key];
    if (!f) return;
    f.spots.splice(s.i, 1);
    if (!f.spots.length) delete t[key];
    editor.sel = null;
  }
  commit();
}

/** Teil in der Liste nach oben (−1) oder unten (+1) schieben */
export function reorder(d: -1 | 1) {
  const t = editor.doc, s = editor.sel;
  if (!t || s?.kind !== 'part') return;
  const j = s.i + d;
  if (j < 0 || j >= t.parts.length) return;
  [t.parts[s.i], t.parts[j]] = [t.parts[j], t.parts[s.i]];
  editor.sel = { kind: 'part', i: j };
  commit();
}

/** Auge oder Nase hinzufügen; gemalt wird auf Kopf und Gesicht bzw. Schnauze */
export function addSpot(kind: 'eye' | 'nose') {
  const t = editor.doc;
  if (!t) return;
  const key = kind === 'eye' ? 'eyes' : 'nose';
  const zones = new Set(t.parts.map(p => p.zone));
  const on = kind === 'eye' ? ['head', 'face'].filter(z => zones.has(z)) : ['muzzle', 'face', 'head'].filter(z => zones.has(z)).slice(0, 1);
  const f = t[key] ??= { on: on.length ? on : [t.parts[0]?.zone ?? 'head'], spots: [] };
  const head = t.parts.map(p => p.zone === 'head' ? evalPart(p, env()) : null).find(Boolean);
  const c = head ? partCenter(head) : [0, 5, 0];
  f.spots.push(kind === 'eye'
    ? { x: 0.8, y: Math.round((c[1] + 0.5) * 10) / 10, rx: 0.35, ry: 0.35, mirror: true }
    : { x: 0, y: Math.round((c[1] - 0.4) * 10) / 10, rx: 0.3, ry: 0.25 });
  editor.sel = { kind, i: f.spots.length - 1 };
  commit();
}

/* ---------- Vorschau und Übernehmen ---------- */

export type PreviewResult = { ok: true; def: AnimalDef } | { ok: false; errors: string[] };

/** Vorlage prüfen und übersetzen, ohne alle Optionen durchzurechnen (das passiert erst beim Übernehmen) */
export function compileDraft(t: TemplateJSON): PreviewResult {
  const v = validateTemplate(t, EYE_COLORS);
  if (!v.ok) return v;
  try {
    return { ok: true, def: compileTemplate(v.template, false) };
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
  }
}

/** In die Bibliothek übernehmen und im Tool anzeigen */
export function save(): boolean {
  const t = editor.doc;
  if (!t) return false;
  // Eine fremde Vorlage mit gleicher id würde sonst überschrieben
  if (editor.editing !== t.id && taken(t.id)) {
    editor.saveErrors = [`Die id „${t.id}“ ist schon vergeben. Bitte im Reiter „Figur“ unter „Details“ eine andere wählen.`];
    return false;
  }
  const r = library.add(tidy(clone(t)));
  if (!r.ok) {
    editor.saveErrors = r.errors;
    return false;
  }
  editor.editing = t.id;
  editor.dirty = false;
  resetOrder();
  chooseFigure(t.id);
  ui.tab = 'figuren';
  editor.saveErrors = [];
  close();
  return true;
}

export function downloadDraft() {
  const t = editor.doc;
  if (t) download(pretty(tidy(clone(t))) + '\n', `${t.id}.wuerfelwerk.json`, 'application/json');
}

/* Beim Start: Entwurf von früher laden */
try {
  const raw = JSON.parse(localStorage.getItem(STORE) || 'null') as (Draft & { open?: boolean }) | null;
  if (raw && raw.doc && typeof raw.doc === 'object' && Array.isArray(raw.doc.parts)) {
    // Entwürfe aus der Zeit vor Würfelwerk tragen noch den alten Formatnamen
    editor.doc = { ...raw.doc, format: FORMAT };
    editor.editing = typeof raw.editing === 'string' ? raw.editing : null;
    editor.open = !!raw.open;
    editor.dirty = (raw as { dirty?: unknown }).dirty === true;
    fitPreview();
    history.reset(snapshot());
  }
} catch { /* defekter Entwurf: ignorieren */ }
