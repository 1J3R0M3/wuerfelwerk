/*
 * ZIP lesen, wie es MakerWorld, Printables und 3MF-Dateien brauchen: Einträge ungepackt (0) oder mit Deflate (8).
 * Entpackt wird mit der eingebauten DecompressionStream des Browsers (und von Node).
 */

export class ZipError extends Error {}

export interface ZipEntry {
  /** Pfad im Archiv mit „/“ */
  name: string;
  size: number;
  read(): Promise<Uint8Array>;
}

export const isZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
  return new Uint8Array(await out.arrayBuffer());
}

/** Inhaltsverzeichnis lesen. Die Einträge entpacken sich erst bei read(). */
export function readZip(b: Uint8Array): ZipEntry[] {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Ende des Inhaltsverzeichnisses: von hinten suchen, davor kann ein Kommentar stehen
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new ZipError('Das ZIP-Archiv ist beschädigt oder unvollständig.');
  let count = dv.getUint16(end + 10, true), at = dv.getUint32(end + 16, true);
  // ZIP64: Zahlen stehen in einem eigenen Block
  if (count === 0xffff || at === 0xffffffff) {
    const loc = end - 20;
    if (loc < 0 || dv.getUint32(loc, true) !== 0x07064b50) throw new ZipError('Das ZIP-Archiv ist beschädigt.');
    const e64 = Number(dv.getBigUint64(loc + 8, true));
    count = Number(dv.getBigUint64(e64 + 32, true));
    at = Number(dv.getBigUint64(e64 + 48, true));
  }
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > b.length || dv.getUint32(at, true) !== 0x02014b50) throw new ZipError('Das Inhaltsverzeichnis des ZIP-Archivs ist beschädigt.');
    const method = dv.getUint16(at + 10, true), flags = dv.getUint16(at + 8, true);
    let csize = dv.getUint32(at + 20, true), usize = dv.getUint32(at + 24, true);
    const nlen = dv.getUint16(at + 28, true), xlen = dv.getUint16(at + 30, true), clen = dv.getUint16(at + 32, true);
    let local = dv.getUint32(at + 42, true);
    const name = dec.decode(b.subarray(at + 46, at + 46 + nlen)).replace(/\\/g, '/');
    // ZIP64-Zusatzfeld: große Werte stehen dort in dieser Reihenfolge
    for (let x = at + 46 + nlen; x + 4 <= at + 46 + nlen + xlen;) {
      const id = dv.getUint16(x, true), len = dv.getUint16(x + 2, true);
      if (id === 1) {
        let p = x + 4;
        if (usize === 0xffffffff) { usize = Number(dv.getBigUint64(p, true)); p += 8; }
        if (csize === 0xffffffff) { csize = Number(dv.getBigUint64(p, true)); p += 8; }
        if (local === 0xffffffff) local = Number(dv.getBigUint64(p, true));
      }
      x += 4 + len;
    }
    at += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new ZipError(`„${name}“ ist verschlüsselt. Bitte das Archiv ohne Passwort speichern.`);
    out.push({
      name, size: usize,
      async read() {
        if (local + 30 > b.length || dv.getUint32(local, true) !== 0x04034b50) throw new ZipError(`„${name}“ ist im Archiv beschädigt.`);
        const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
        const raw = b.subarray(start, start + csize);
        if (method === 0) return raw;
        if (method === 8) {
          try { return await inflate(raw); } catch { throw new ZipError(`„${name}“ lässt sich nicht entpacken.`); }
        }
        throw new ZipError(`„${name}“ ist mit einem unbekannten Verfahren gepackt (${method}).`);
      },
    });
  }
  return out;
}
