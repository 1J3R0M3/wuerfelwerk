/*
 * Figuren: welche gerade gewählt ist und was sich jede merkt (Preset: Form und Muster).
 * Gespeichert in wuerfelwerk-figuren-v1. Beim ersten Start nach dem Umbau kommen die Werte aus den alten Einstellungen.
 */

import { BUILTIN } from '../core/animals';
import { migrateFigures, type FigureState } from '../core/migrate';
import { defaultPreset, loadSettings, sanitizePreset, type FigurePreset } from '../core/settings';
import type { FigureDef } from '../core/types';
import { library } from './templates.svelte';
import { FIGURES_KEY } from './keys';


const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const asFigure = (id: string): FigureDef | null => {
  const d = library.all[id];
  return d && d.kind !== 'structure' ? d : null;
};

function load(): FigureState {
  try {
    const raw = JSON.parse(localStorage.getItem(FIGURES_KEY) || 'null');
    if (isObj(raw) && isObj(raw.presets)) {
      const presets: Record<string, FigurePreset> = {};
      // Presets von Figuren, die gerade fehlen (z. B. 3D-Modell nicht geladen), bleiben unverändert stehen
      for (const [id, p] of Object.entries(raw.presets)) {
        const def = asFigure(id);
        presets[id] = def ? sanitizePreset(p, def) : p as FigurePreset;
      }
      const id = typeof raw.id === 'string' && asFigure(raw.id) ? raw.id : 'cat';
      return { id, presets };
    }
  } catch { /* nichts gespeichert oder kaputt */ }
  return migrateFigures(loadSettings(library.all), library.all);
}

const initial = load();
initial.presets[initial.id] ??= defaultPreset(asFigure(initial.id) ?? BUILTIN.cat);
export const figure = $state(initial);

export function saveFigures(s: FigureState) {
  try { localStorage.setItem(FIGURES_KEY, JSON.stringify(s)); } catch { /* voll oder privates Fenster */ }
}

/** Gewählte Figur; ist sie verschwunden, die Katze */
export const figureDef = (): FigureDef => asFigure(figure.id) ?? BUILTIN.cat;

/** Preset der gewählten Figur (existiert immer, siehe chooseFigure) */
export const preset = (): FigurePreset => figure.presets[figure.id] ?? defaultPreset(figureDef());

/** Figur wählen; ihr Preset wird angelegt oder an die (vielleicht neu geladene) Figur angepasst */
export function chooseFigure(id: string) {
  const def = asFigure(id);
  if (!def) return;
  figure.presets[id] = figure.presets[id] ? sanitizePreset($state.snapshot(figure.presets[id]), def) : defaultPreset(def);
  figure.id = id;
}

/** Preset der gewählten Figur auf Standard */
export function resetPreset() {
  figure.presets[figure.id] = defaultPreset(figureDef());
}

/** Figur entfernt: ihr Preset auch */
export function forgetFigure(id: string) {
  delete figure.presets[id];
  if (figure.id === id) chooseFigure('cat');
}
