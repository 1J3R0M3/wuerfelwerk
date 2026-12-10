import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICONS, pixelRuns, pixelSvg, shade, type PixelArt } from '../src/lib/icons';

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

describe('Favicon', () => {
  const file = (name: string) => readFileSync(new URL(`../public/${name}`, import.meta.url));
  it('public/favicon.svg passt zur Zeichnung (sonst: node scripts/favicon.mjs)', () => {
    expect(file('favicon.svg').toString('utf8')).toBe(pixelSvg(ICONS.cube));
  });
  it('quadratisch, 16 × 16', () => {
    expect(ICONS.cube.rows).toHaveLength(16);
    expect(ICONS.cube.rows[0]).toHaveLength(16);
  });
  it('PNG-Fassungen sind da und haben die richtige Größe', () => {
    for (const [name, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180]] as const) {
      const b = file(name);
      expect(b.subarray(1, 4).toString('ascii')).toBe('PNG');
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([size, size]);
    }
  });
  it('index.html bindet alle drei ein', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']) expect(html).toContain(`href="/${f}"`);
  });
});
