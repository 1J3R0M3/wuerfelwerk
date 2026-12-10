/*
 * Erzeugt das Favicon aus dem Pixelbild „cube“ in src/lib/icons.ts. Aufruf im Projektordner: node scripts/favicon.mjs
 *   public/favicon.svg          für alle aktuellen Browser
 *   public/favicon-32.png       für Browser ohne SVG-Favicon
 *   public/apple-touch-icon.png 180 × 180 mit Hintergrund, für den Startbildschirm von iPhone und iPad
 * Braucht ein Node, das TypeScript direkt lädt (ab Node 23.6).
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { ICONS, pixelSvg } from '../src/lib/icons.ts';

const art = ICONS.cube;
const out = new URL('../public/', import.meta.url);

/** Pixelbild als RGBA: jedes Pixel wird zu einem Quadrat aus scale × scale, Rand pad, Hintergrund bg (oder durchsichtig) */
function raster(scale, pad = 0, bg = null) {
  const w = art.rows[0].length * scale + 2 * pad, h = art.rows.length * scale + 2 * pad, px = new Uint8Array(w * h * 4);
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  if (bg) for (let i = 0; i < w * h; i++) px.set([...hex(bg), 255], i * 4);
  art.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const c = [...hex(art.palette[ch]), 255];
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++)
      px.set(c, ((pad + y * scale + dy) * w + pad + x * scale + dx) * 4);
  }));
  return { w, h, px };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png({ w, h, px }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 Bit, RGBA
  const rows = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) rows.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(new URL('favicon.svg', out), pixelSvg(art));
writeFileSync(new URL('favicon-32.png', out), png(raster(2)));
// 16 × 11 = 176, dazu 2 Pixel Rand; Hintergrund wie die dunkle Seite
writeFileSync(new URL('apple-touch-icon.png', out), png(raster(11, 2, '#191E1A')));
console.log('public/favicon.svg, public/favicon-32.png, public/apple-touch-icon.png geschrieben');
