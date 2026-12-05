import { describe, expect, it } from 'vitest';
import { ICONS, pixelRuns, shade, type PixelArt } from '../src/lib/icons';

describe('Pixel-Symbole', () => {
  it.each(Object.entries(ICONS))('%s: gleich lange Zeilen, jede Farbe definiert', (_name, art: PixelArt) => {
    const w = art.rows[0].length;
    for (const row of art.rows) {
      expect(row.length).toBe(w);
      for (const ch of row) if (ch !== '.') expect(art.palette[ch], `Zeichen „${ch}“`).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
  it('Streifen decken genau die gefüllten Pixel ab', () => {
    const art = ICONS.cow;
    const filled = art.rows.join('').replace(/\./g, '').length;
    expect(pixelRuns(art).reduce((a, r) => a + r.w, 0)).toBe(filled);
  });
  it('Schattierung', () => {
    expect(shade('#808080', 1)).toBe('#808080');
    expect(shade('#808080', 0.5)).toBe('#404040');
    expect(shade('#000000', 2)).toBe('#ffffff');
  });
});
