/*
 * Übernahme der Daten aus der Zeit vor dem Umbau (Figuren → Bauwerke → Bauen).
 *
 * Früher gab es eine Auswahl für alles, Größe und Blockart galten für alle Figuren, und man konnte auch Tiere
 * und 3D-Modelle Block für Block ändern. Jetzt hat jede Figur ihr eigenes Preset, gebaut wird immer ein Bauwerk,
 * und nur Bauwerke lassen sich blockweise ändern. Diese Funktionen rechnen nur aus, was zu tun ist; gespeichert
 * wird in lib/migrate.ts. Alte Speicherschlüssel werden nie gelöscht.
 */

import { shapeAt, shapeKey, type Edits, type ShapeAt } from './brush';
import { defaultPreset, figureInput, sanitizePreset, type FigurePreset, type Registry } from './settings';
import type { FigureDef, Settings } from './types';

/** Gewählte Figur und Preset je Figur */
export interface FigureState { id: string; presets: Record<string, FigurePreset> }

const isFigure = (reg: Registry, id: string) => Object.hasOwn(reg, id) && reg[id].kind !== 'structure';

/** Presets aus den alten Einstellungen: Optionen, Fell und Augen je Figur, Größe und Blockart galten für alle */
export function migrateFigures(old: Settings, reg: Registry): FigureState {
  const global = { family: old.family, seed: old.seed, scale: old.scale, width: old.width, length: old.length, head: old.head, meshH: old.meshH };
  const presets: Record<string, FigurePreset> = {};
  for (const [a, m] of Object.entries(old.per)) {
    if (isFigure(reg, a)) presets[a] = sanitizePreset({ ...global, opts: m.opts, coat: m.coat, eyes: m.eyes }, reg[a] as FigureDef);
  }
  if (isFigure(reg, old.animal)) {
    presets[old.animal] = sanitizePreset({ ...global, opts: old.opts, coat: old.coat, eyes: old.eyes }, reg[old.animal] as FigureDef);
  }
  return { id: isFigure(reg, old.animal) ? old.animal : 'cat', presets };
}

/** Block-Pinsel: Figur-ID → Formschlüssel → Änderungen */
export type BrushStore = Record<string, Record<string, { at: ShapeAt; edits: Edits }>>;

/** Ein Bauwerk, das aus einer Figur entstehen soll */
export interface MigrationJob {
  figure: string;
  name: string;
  preset: FigurePreset;
  /** Änderungen von Hand in Figur-Koordinaten */
  edits: Edits;
  /** Tausch je Körperteil wie früher: wird beim Bauwerk zum Tausch „nach Teilen“ */
  swaps: Record<string, string>;
  /** abgehakte Reihen und angesehene Ebene, die zu diesem Bauwerk gehören */
  done?: string[];
  layer?: number;
  /** war früher gewählt: wird das gewählte Bauwerk */
  current: boolean;
}

/** Preset mit den Formwerten eines gespeicherten Pinsel-Eintrags */
function withShape(p: FigurePreset, at: ShapeAt): FigurePreset {
  const out = { ...p, opts: { ...p.opts } };
  if (at.opts) out.opts = { ...at.opts };
  for (const k of ['scale', 'head', 'width', 'length', 'meshH'] as const) if (typeof at[k] === 'number') out[k] = at[k];
  return out;
}

/**
 * Was aus Figuren zu Bauwerken wird: jede Form einer Figur mit Änderungen von Hand („Katze (bearbeitet)“)
 * und jede Figur mit abgehakten Reihen. Die Haken gehen an das Bauwerk mit der Form, die die Figur gerade hat.
 */
export function migrationJobs(old: Settings, figs: FigureState, brush: BrushStore, done: Record<string, string[]>,
  layers: Record<string, number>, reg: Registry): MigrationJob[] {
  const jobs: MigrationJob[] = [];
  for (const [id, def] of Object.entries(reg)) {
    if (def.kind === 'structure') continue;
    const shapes = Object.entries(brush[id] ?? {}).filter(([, e]) => Object.keys(e.edits).length);
    const progress = done[id]?.length ? done[id] : undefined;
    if (!shapes.length && !progress) continue;
    const preset = figs.presets[id] ?? defaultPreset(def);
    const cur = shapeKey(shapeAt(def, figureInput(def, preset)));
    const swaps = id === old.animal ? old.swaps : old.per[id]?.swaps ?? {};
    const mine = (key: string) => key === cur;
    for (const [key, e] of shapes) {
      jobs.push({
        figure: id, name: `${def.name} (bearbeitet)`, preset: withShape(preset, e.at), edits: e.edits, swaps: { ...swaps },
        ...(mine(key) && progress ? { done: progress, layer: layers[id] } : {}), current: id === old.animal && mine(key),
      });
    }
    if (progress && !shapes.some(([key]) => mine(key))) {
      jobs.push({ figure: id, name: def.name, preset, edits: {}, swaps: { ...swaps }, done: progress, layer: layers[id], current: id === old.animal });
    }
  }
  return jobs;
}
