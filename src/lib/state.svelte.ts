/* Gemeinsamer Zustand der Oberfläche */

import { defaultSettings, loadSettings } from '../core/settings';

/** Alle Einstellungen. Wird beim Start aus dem Browser-Speicher geladen. */
export const settings = $state(loadSettings());

/** Alles auf Standard, das aktuelle Tier bleibt */
export function resetSettings() {
  Object.assign(settings, defaultSettings(settings.animal));
}

/** Zählt hoch, wenn sich Farbschema oder Schriften ändern: Canvas-Ansichten zeichnen dann neu */
export const theme = $state({ tick: 0 });

export function watchTheme() {
  const bump = () => { theme.tick++; };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bump); } catch { /* alter Browser */ }
  new MutationObserver(bump).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.fonts?.ready.then(bump);
}
