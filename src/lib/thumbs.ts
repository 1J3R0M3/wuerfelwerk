/*
 * Vorschaubilder für die Figurenauswahl: jede Figur einmal klein bauen und schräg von vorne zeichnen.
 * Gilt auch für eigene Vorlagen, sie brauchen also kein gemaltes Symbol. Die Bilder werden je Figur
 * und Farbschema einmal berechnet und gemerkt.
 */

import { buildInput, defaultSettings } from '../core/settings';
import type { AnimalDef } from '../core/types';
import { buildStatue } from '../core/voxelize';
import { readTheme } from '../render/canvas';
import { drawIso } from '../render/iso';

const cache = new WeakMap<AnimalDef, { key: string; url: string }>();

/** Bild als data-URL; size in CSS-Pixeln. Bei einem Fehler (z. B. ohne Canvas) leer. */
export function thumbnail(def: AnimalDef, size: number, themeKey: string): string {
  const hit = cache.get(def);
  if (hit && hit.key === themeKey) return hit.url;
  let url = '';
  try {
    // klein und ohne Sockel: schnell gebaut und im Bild gut zu erkennen
    const R = buildStatue(def, { ...buildInput(defaultSettings(def)), scale: 1, pedestal: false, hollow: true, facing: 'N' });
    const d = Math.min(2, window.devicePixelRatio || 1), px = Math.round(size * d);
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.setTransform(d, 0, 0, d, 0, 0);
      drawIso(ctx, size, size, R, { view: { yaw: -0.55, pitch: 0.42, zoom: 1.08 }, world: false, cutLayer: null },
        { ...readTheme(), canvas: 'rgba(0,0,0,0)' });
      url = cv.toDataURL('image/png');
    }
  } catch { /* Vorschau ist nur Beiwerk */ }
  cache.set(def, { key: themeKey, url });
  return url;
}
