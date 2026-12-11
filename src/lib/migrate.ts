/*
 * Einmal beim ersten Start nach dem Umbau: alte Einstellungen, Änderungen von Hand an Figuren und abgehakte
 * Reihen übernehmen (was zu tun ist, rechnet core/migrate.ts aus). Läuft vor dem Laden der Oberfläche.
 *
 * Alte Speicherschlüssel bleiben unverändert stehen; neu geschrieben werden wuerfelwerk-figuren-v1,
 * wuerfelwerk-bauen-v1 und ein Merker. Die Haken landen zusätzlich unter den ids der neuen Bauwerke in
 * tierstatue-plan-v1 (ältere Fassungen der Seite übergehen unbekannte ids).
 */

import { bakeFigure } from '../core/bauwerk';
import { migrateFigures, migrationJobs, type BrushStore } from '../core/migrate';
import { figureInput, loadSettings, sanitizeBuild } from '../core/settings';
import type { FigureDef, Settings } from '../core/types';
import { BUILD_KEY, FIGURES_KEY, MIGRATION_KEY } from './keys';
import { library } from './templates.svelte';
const PLAN_KEY = 'tierstatue-plan-v1', BRUSH_KEY = 'tierstatue-pinsel-v1';

/** Hinweis nach der Übernahme: welche Bauwerke aus Figuren entstanden sind */
export interface MigrationNote { v: 1; made: string[]; seen: boolean }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export function readNote(): MigrationNote | null {
  const n = read(MIGRATION_KEY);
  return isObj(n) && Array.isArray(n.made) ? n as unknown as MigrationNote : null;
}

export function noteSeen() {
  const n = readNote();
  if (n) write(MIGRATION_KEY, { ...n, seen: true });
}

/**
 * Nur wenn es noch keine neuen Einstellungen gibt. Wer die Seite zum ersten Mal öffnet, hat keine alten:
 * dann entstehen einfach die Standardwerte.
 */
export async function migrateOldData() {
  try {
    if (localStorage.getItem(MIGRATION_KEY) || localStorage.getItem(FIGURES_KEY) || localStorage.getItem(BUILD_KEY)) return;
  } catch {
    return;
  }
  const reg = library.all;
  const old: Settings = loadSettings(reg);
  const figs = migrateFigures(old, reg);

  const brushRaw = read(BRUSH_KEY), planRaw = read(PLAN_KEY);
  const brush: BrushStore = {};
  if (isObj(brushRaw)) for (const [id, per] of Object.entries(brushRaw)) {
    if (!isObj(per)) continue;
    for (const [k, e] of Object.entries(per)) if (isObj(e) && isObj(e.at) && isObj(e.edits)) (brush[id] ??= {})[k] = e as BrushStore[string][string];
  }
  const plan = isObj(planRaw) ? planRaw : {};
  const done = isObj(plan.done) ? plan.done as Record<string, string[]> : {};
  const layers = isObj(plan.layers) ? plan.layers as Record<string, number> : {};

  const build = sanitizeBuild({ ...old, animal: reg[old.animal]?.kind === 'structure' ? old.animal : '' }, reg);
  const made: string[] = [];
  let planChanged = false;
  for (const job of migrationJobs(old, figs, brush, done, layers, reg)) {
    try {
      const def = reg[job.figure] as FigureDef;
      const { R, parts } = bakeFigure(def, figureInput(def, job.preset), job.edits);
      const { def: s } = await library.saveBuild(R, parts, job.name, { figure: def.id, name: def.name });
      made.push(s.name);
      // früherer Tausch je Körperteil gilt jetzt „nach Teilen“
      const mem = { opts: {}, coat: '', eyes: build.eyes, swaps: {}, swapBy: 'part' as const, partSwaps: { ...job.swaps } };
      if (job.current && !build.animal) Object.assign(build, { animal: s.id, swaps: {}, swapBy: 'part', partSwaps: { ...job.swaps } });
      else build.per[s.id] = mem;
      if (job.done) {
        (plan.done = done)[s.id] = [...job.done];
        if (job.layer !== undefined) (plan.layers = layers)[s.id] = job.layer;
        planChanged = true;
      }
    } catch { /* eine Figur, die sich nicht bauen lässt, überspringen */ }
  }

  write(FIGURES_KEY, figs);
  write(BUILD_KEY, build);
  if (planChanged) write(PLAN_KEY, plan);
  write(MIGRATION_KEY, { v: 1, made, seen: !made.length } satisfies MigrationNote);
}
