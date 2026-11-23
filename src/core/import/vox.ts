/*
 * MagicaVoxel (.vox). Jede Farbe wird dem Minecraft-Block mit der ähnlichsten Farbe zugeordnet.
 * MagicaVoxel: z zeigt nach oben. Umrechnung: x → x, z → y, y → −z (Händigkeit bleibt erhalten).
 */

import { BLOCKS } from '../blocks';
import { GridBuilder, ImportError, type Imported } from './common';

export const looksLikeVox = (b: Uint8Array) => b.length > 8 && String.fromCharCode(b[0], b[1], b[2], b[3]) === 'VOX ';

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/* Farbabstand „redmean“: einfach und deutlich näher am Sehen als reines RGB */
function dist(a: number[], b: number[]) {
  const r = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return (2 + r / 256) * dr * dr + 4 * dg * dg + (2 + (255 - r) / 256) * db * db;
}
const CANDIDATES = Object.entries(BLOCKS).map(([id, b]) => [id, rgb(b.hex)] as const);

export function nearestBlock(c: number[]): string {
  let best = '', bd = Infinity;
  for (const [id, col] of CANDIDATES) { const d = dist(c, col); if (d < bd) { bd = d; best = id; } }
  return best;
}

export function parseVox(bytes: Uint8Array, fallbackName: string): Imported {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (p: number) => String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
  if (!looksLikeVox(bytes)) throw new ImportError('Keine MagicaVoxel-Datei');
  const sizes: [number, number, number][] = [], models: Uint8Array[] = [];
  let palette: number[][] | null = null;

  // Kapitel: 4 Zeichen Name, Länge Inhalt, Länge Unterkapitel. MAIN enthält alle anderen.
  let p = 8;
  if (tag(p) !== 'MAIN') throw new ImportError('MagicaVoxel-Datei ohne MAIN-Kapitel');
  p += 12 + dv.getInt32(p + 4, true);
  while (p + 12 <= bytes.length) {
    const id = tag(p), n = dv.getInt32(p + 4, true), body = p + 12;
    if (n < 0 || body + n > bytes.length) throw new ImportError('MagicaVoxel-Datei ist beschädigt');
    if (id === 'SIZE') sizes.push([dv.getInt32(body, true), dv.getInt32(body + 4, true), dv.getInt32(body + 8, true)]);
    else if (id === 'XYZI') {
      const count = dv.getInt32(body, true);
      if (count < 0 || 4 + count * 4 > n) throw new ImportError('MagicaVoxel-Datei ist beschädigt');
      models.push(bytes.subarray(body + 4, body + 4 + count * 4));
    } else if (id === 'RGBA') {
      palette = [];
      for (let i = 0; i < 256; i++) palette.push([bytes[body + i * 4], bytes[body + i * 4 + 1], bytes[body + i * 4 + 2], bytes[body + i * 4 + 3]]);
    }
    p = body + n + dv.getInt32(p + 8, true);
  }
  if (!models.length || !sizes.length) throw new ImportError('Die .vox-Datei enthält kein Modell');
  if (!palette) throw new ImportError('Die .vox-Datei hat keine eigene Farbpalette. Bitte in MagicaVoxel einmal neu speichern.');

  const [sx, sy, sz] = sizes[0], g = new GridBuilder(sx, sz, sy), xyzi = models[0];
  const ids = new Map<number, number>();
  let transparent = 0;
  for (let i = 0; i < xyzi.length; i += 4) {
    const x = xyzi[i], y = xyzi[i + 1], z = xyzi[i + 2], c = xyzi[i + 3];
    // Farbindex c zeigt auf Palettenplatz c − 1
    const col = palette[(c + 255) % 256];
    if (col[3] < 128) { transparent++; continue; }
    let id = ids.get(c);
    if (id === undefined) { id = g.id(nearestBlock(col)); ids.set(c, id); }
    g.set(x, z, sy - 1 - y, id);
  }
  const warnings = ['Farben wurden den ähnlichsten Minecraft-Blöcken zugeordnet.'];
  if (models.length > 1) warnings.push(`Die Datei enthält ${models.length} Modelle, das erste wird gezeigt.`);
  if (transparent) warnings.push(`${transparent} durchsichtige Voxel wurden weggelassen.`);
  return g.finish('vox', fallbackName, undefined, warnings);
}
