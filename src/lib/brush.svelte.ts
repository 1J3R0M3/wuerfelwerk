/*
 * Zustand des Block-Pinsels im Editor: Werkzeug, Block, gespeicherte Änderungen je Figur und Form, Rückgängig.
 * Die Änderungen liegen in einem eigenen Speicher; „Alles zurücksetzen“ lässt sie stehen.
 */

import { applyEdits, blockAt, editCell, shapeAt, shapeKey, type Edits, type ShapeAt, type V3 } from '../core/brush';
import { History } from '../core/editor/history';
import type { BuildResult, Facing } from '../core/types';
import type { Built } from './builder.svelte';

/** select: Formen wählen und ziehen; die anderen arbeiten an einzelnen Blöcken */
export type Tool = 'select' | 'add' | 'paint' | 'erase' | 'pick';
export type BlockTool = Exclude<Tool, 'select'>;

export const BLOCK_TOOLS: [BlockTool, string, string, string][] = [
  ['add', 'Setzen', 'Block an die angeklickte Fläche setzen; Ziehen setzt mehrere in einer Ebene', 'S'],
  ['paint', 'Malen', 'Vorhandene Blöcke mit dem gewählten Block übermalen', 'M'],
  ['erase', 'Entfernen', 'Blöcke wegnehmen', 'E'],
  ['pick', 'Pipette', 'Block aus der Figur aufnehmen (auch mit Alt+Klick)', 'I'],
];
export const isBlockTool = (t: Tool): t is BlockTool => t !== 'select';

const KEY = 'tierstatue-pinsel-v1';

interface Entry { at: ShapeAt; edits: Edits }
/** Figur-ID → Formschlüssel → Änderungen */
type Store = Record<string, Record<string, Entry>>;

export const brush = $state({
  tool: 'select' as Tool,
  /** zuletzt benutztes Werkzeug außer der Pipette, dorthin geht es nach dem Aufnehmen zurück */
  last: 'add' as Exclude<Tool, 'pick'>,
  block: 'stone_bricks',
  /** zählt hoch bei jeder Änderung am Verlauf, damit Knöpfe neu prüfen */
  rev: 0,
});

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const CELL = /^-?\d+,-?\d+,-?\d+$/;
const ID = /^[a-z0-9_.:-]+(\[[a-z0-9_=,.:-]*\])?$/;

function load(): Store {
  const out: Store = {};
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!isObj(raw)) return out;
    for (const [id, per] of Object.entries(raw)) {
      if (!isObj(per)) continue;
      for (const [key, e] of Object.entries(per)) {
        if (!isObj(e) || !isObj(e.at) || !isObj(e.edits)) continue;
        const edits: Edits = {};
        for (const [c, v] of Object.entries(e.edits)) if (CELL.test(c) && (v === null || (typeof v === 'string' && ID.test(v)))) edits[c] = v;
        if (Object.keys(edits).length) (out[id] ??= {})[key] = { at: e.at as ShapeAt, edits };
      }
    }
  } catch { /* nichts gespeichert oder kaputt */ }
  return out;
}

let store = $state.raw<Store>(load());

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* voll oder privates Fenster */ }
}

/** Was gerade angezeigt wird: gebautes Raster, Änderungen dafür und das Ergebnis */
export interface BrushCtx {
  id: string;
  key: string;
  at: ShapeAt;
  facing: Facing;
  base: BuildResult;
  edits: Edits;
  R: BuildResult;
}

/** Ohne Ergebnis (Vorlage scheitert, Ersatz-Katze) gibt es keinen Pinsel */
export function brushCtx(b: Built): BrushCtx | null {
  if (b.error) return null;
  const at = shapeAt(b.def, b.st), key = shapeKey(at), id = b.def.id;
  const edits = store[id]?.[key]?.edits ?? {};
  return { id, key, at, facing: b.st.facing, base: b.R, edits, R: applyEdits(b.R, edits, b.st.facing) };
}

/** Änderungen derselben Figur bei anderen Einstellungen (Größe, Optionen …) */
export function otherShapes(ctx: BrushCtx): { at: ShapeAt; n: number }[] {
  return Object.entries(store[ctx.id] ?? {}).filter(([k]) => k !== ctx.key).map(([, e]) => ({ at: e.at, n: Object.keys(e.edits).length }));
}

function write(ctx: BrushCtx, edits: Edits) {
  const per = { ...(store[ctx.id] ?? {}) };
  if (Object.keys(edits).length) per[ctx.key] = { at: ctx.at, edits };
  else delete per[ctx.key];
  const next = { ...store };
  if (Object.keys(per).length) next[ctx.id] = per;
  else delete next[ctx.id];
  store = next;
}

/* Rückgängig je Figur und Form, nur solange die Seite offen ist */
const histories = new Map<string, History>();
function history(ctx: BrushCtx) {
  const k = ctx.id + '\n' + ctx.key;
  let h = histories.get(k);
  if (!h) histories.set(k, h = new History(JSON.stringify(ctx.edits)));
  return h;
}

export const canUndo = (ctx: BrushCtx | null) => (void brush.rev, !!ctx && history(ctx).canUndo);
export const canRedo = (ctx: BrushCtx | null) => (void brush.rev, !!ctx && history(ctx).canRedo);

/** Vor dem ersten Block eines Strichs: Verlauf anlegen, damit der Stand davor gemerkt ist */
export function beginStroke(ctx: BrushCtx) {
  history(ctx);
}

/** Nach dem Strich: ein Schritt im Verlauf, speichern. true, wenn sich etwas geändert hat. */
export function endStroke(ctx: BrushCtx): boolean {
  const changed = history(ctx).push(JSON.stringify(ctx.edits));
  if (changed) brush.rev++;
  persist();
  return changed;
}

/**
 * Werkzeug an einer Rasterstelle anwenden. Gibt true zurück, wenn sich etwas geändert hat.
 * Setzen nur auf leere Stellen, Malen und Entfernen nur auf vorhandene Blöcke.
 */
export function applyTool(ctx: BrushCtx, c: V3, tool: Tool = brush.tool): boolean {
  const here = blockAt(ctx.R, c);
  if (tool === 'select') return false;
  if (tool === 'pick') {
    if (here) pick(here);
    return false;
  }
  if (tool === 'add' && here) return false;
  if (tool !== 'add' && !here) return false;
  const next = editCell(ctx.edits, ctx.base, ctx.R, ctx.facing, c, tool === 'erase' ? null : brush.block);
  if (next === ctx.edits) return false;
  write(ctx, next);
  // für weitere Blöcke im selben Strich, bevor die Seite neu rechnet
  ctx.edits = next;
  ctx.R = applyEdits(ctx.base, next, ctx.facing);
  return true;
}

export function pick(id: string) {
  brush.block = id;
  if (brush.tool === 'pick') brush.tool = brush.last;
}

export function setTool(t: Tool) {
  brush.tool = t;
  if (t !== 'pick') brush.last = t;
}

function restore(ctx: BrushCtx, s: string | null) {
  if (s === null) return;
  write(ctx, JSON.parse(s) as Edits);
  brush.rev++;
  persist();
}
export const undo = (ctx: BrushCtx) => restore(ctx, history(ctx).undo());
export const redo = (ctx: BrushCtx) => restore(ctx, history(ctx).redo());

/** Alle Änderungen dieser Form verwerfen; lässt sich rückgängig machen */
export function discard(ctx: BrushCtx) {
  beginStroke(ctx);
  write(ctx, {});
  ctx.edits = {};
  endStroke(ctx);
}

/** Figur wurde entfernt: ihre Änderungen auch */
export function forget(id: string) {
  if (!store[id]) return;
  const next = { ...store };
  delete next[id];
  store = next;
  for (const k of histories.keys()) if (k.startsWith(id + '\n')) histories.delete(k);
  persist();
}
