/* Kleine Bilder der Blöcke mit ihrem Pixelmuster, für Blockauswahl und Listen. Einmal je Block erzeugt. */

import { blockInfo } from '../core/blockinfo';
import { blockPattern, patternPixels, TEX } from '../core/textures';

const urls = new Map<string, string>();

/** Bild als data-URL; leer, wenn der Browser kein Canvas kann */
export function tileURL(id: string): string {
  let u = urls.get(id);
  if (u !== undefined) return u;
  u = '';
  try {
    const c = document.createElement('canvas');
    c.width = c.height = TEX;
    const g = c.getContext('2d');
    if (g) {
      const n = parseInt(blockInfo(id).hex.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      const img = g.createImageData(TEX, TEX), lum = patternPixels(blockPattern(id));
      for (let i = 0; i < lum.length; i++) {
        const f = lum[i] / 128;
        for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.min(255, Math.max(rgb[k], 18) * f);
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      u = c.toDataURL();
    }
  } catch { /* ohne Canvas: Farbfeld */ }
  urls.set(id, u);
  return u;
}
