/*
 * 3D-Modelle aus Dreiecken einlesen: STL (binär und Text) und OBJ. 3MF und ZIP stehen in archive.ts.
 * Ergebnis ist eine flache Liste von Eckpunkten, je Dreieck neun Zahlen (x, y, z dreimal).
 * Einheiten und Achsen bleiben wie in der Datei; umgerechnet wird erst beim Bauen.
 */

export type MeshFormat = 'stl' | 'obj' | '3mf' | 'zip';
/** Welche Achse der Datei nach oben zeigt */
export type MeshUp = 'z' | 'y' | 'x';

/** Teil oder Farbe eines Modells; jedes bekommt in „Blöcke selbst wählen“ einen eigenen Block */
export interface MeshGroup {
  name: string;
  /** Farbe aus der Datei (3MF), sRGB */
  rgb?: [number, number, number];
}

export interface ParsedMesh {
  format: MeshFormat;
  positions: Float32Array;
  triCount: number;
  /** mindestens eine Gruppe */
  groups: MeshGroup[];
  /** Gruppe je Dreieck; fehlt, wenn es nur eine gibt */
  tri?: Uint16Array;
  /** übliche Achse nach oben für dieses Format */
  up: MeshUp;
  warnings: string[];
}

export class MeshError extends Error {}

/** mehr Dreiecke würden die Seite zu lange beschäftigen */
export const MAX_TRIANGLES = 4_000_000;

export const MESH_EXTENSIONS = ['.stl', '.obj', '.3mf'];
/** eine Gruppe für Modelle ohne Teile und Farben */
export const ONE_GROUP: MeshGroup[] = [{ name: 'Figur' }];

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, Math.min(to, b.length)));

/** Binäre STL: 80 Byte Kopf, Anzahl, dann je Dreieck 50 Byte. Manche Programme hängen ein paar Byte an. */
function isBinarySTL(b: Uint8Array) {
  if (b.length < 84) return false;
  const need = 84 + 50 * new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(80, true);
  return b.length >= need && b.length - need <= 512;
}

const isAsciiSTL = (b: Uint8Array) => /^\s*solid\b/i.test(ascii(b, 0, 300)) && /facet|endsolid/i.test(ascii(b, 0, 2000));

export function looksLikeSTL(b: Uint8Array, fileName = '') {
  return isBinarySTL(b) || isAsciiSTL(b) || (/\.stl$/i.test(fileName) && b.length >= 84);
}

export function looksLikeOBJ(b: Uint8Array, fileName = '') {
  if (/\.obj$/i.test(fileName)) return true;
  return /^(\s*(#[^\n]*)?\n)*\s*(v|o|g|mtllib)\s/m.test(ascii(b, 0, 1000)) && /\nf\s/.test(ascii(b, 0, 200_000));
}

export function checkCount(n: number) {
  if (!n) throw new MeshError('Die Datei enthält keine Dreiecke');
  if (n > MAX_TRIANGLES)
    throw new MeshError(`Das Modell hat ${n.toLocaleString('de-DE')} Dreiecke. Mehr als ${MAX_TRIANGLES.toLocaleString('de-DE')} sind zu viel, bitte vorher verkleinern (z. B. in Blender mit „Decimate“).`);
}

/** Dreiecke mit ungültigen Zahlen (NaN, unendlich) fallen weg */
function clean(pos: Float32Array, n: number, warnings: string[]): { positions: Float32Array; triCount: number } {
  let bad = 0, out = 0;
  for (let t = 0; t < n; t++) {
    let ok = true;
    for (let c = 0; c < 9; c++) if (!Number.isFinite(pos[t * 9 + c])) { ok = false; break; }
    if (!ok) { bad++; continue; }
    if (out !== t) pos.copyWithin(out * 9, t * 9, t * 9 + 9);
    out++;
  }
  if (bad) warnings.push(`${bad} defekte Dreiecke wurden weggelassen.`);
  checkCount(out);
  return { positions: out === n ? pos : pos.slice(0, out * 9), triCount: out };
}

export function parseSTL(b: Uint8Array): ParsedMesh {
  const warnings: string[] = [];
  if (isBinarySTL(b)) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), n = dv.getUint32(80, true);
    checkCount(n);
    const pos = new Float32Array(n * 9);
    for (let t = 0; t < n; t++) {
      const o = 84 + t * 50 + 12; // Normale überspringen: sie wird aus den Eckpunkten berechnet
      for (let c = 0; c < 9; c++) pos[t * 9 + c] = dv.getFloat32(o + c * 4, true);
    }
    return { format: 'stl', up: 'z', warnings, groups: ONE_GROUP, ...clean(pos, n, warnings) };
  }
  if (isAsciiSTL(b)) {
    const text = new TextDecoder().decode(b), nums: number[] = [];
    const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
    for (let m; (m = re.exec(text));) nums.push(+m[1], +m[2], +m[3]);
    const n = Math.floor(nums.length / 9);
    checkCount(n);
    return { format: 'stl', up: 'z', warnings, groups: ONE_GROUP, ...clean(Float32Array.from(nums.slice(0, n * 9)), n, warnings) };
  }
  throw new MeshError('Die STL-Datei ist beschädigt: Größe und Anzahl der Dreiecke passen nicht zusammen.');
}

/** OBJ: nur Eckpunkte (v) und Flächen (f). Vielecke werden in Dreiecke zerlegt, Farben und Texturen ignoriert. */
export function parseOBJ(b: Uint8Array): ParsedMesh {
  const text = new TextDecoder().decode(b), warnings: string[] = [];
  const verts: number[] = [], pos: number[] = [];
  let bad = 0;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (t.startsWith('v ') || t.startsWith('v\t')) {
      const p = t.split(/\s+/);
      verts.push(+p[1], +p[2], +p[3]);
    } else if (t.startsWith('f ') || t.startsWith('f\t')) {
      const n = verts.length / 3;
      const idx = t.split(/\s+/).slice(1).map(s => {
        const i = parseInt(s, 10);
        return i < 0 ? n + i : i - 1; // negative Zahlen zählen vom Ende
      });
      if (idx.length < 3 || idx.some(i => !(i >= 0 && i < n))) { bad++; continue; }
      for (let k = 1; k + 1 < idx.length; k++) for (const i of [idx[0], idx[k], idx[k + 1]]) pos.push(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]);
      if (pos.length / 9 > MAX_TRIANGLES) checkCount(pos.length / 9);
    }
  }
  if (bad) warnings.push(`${bad} Flächen mit ungültigen Eckpunkten wurden weggelassen.`);
  const n = pos.length / 9;
  checkCount(n);
  return { format: 'obj', up: 'y', warnings, groups: ONE_GROUP, ...clean(Float32Array.from(pos), n, warnings) };
}

/** Erkennt STL oder OBJ; null, wenn es keins von beiden ist */
export function parseMesh(b: Uint8Array, fileName: string): ParsedMesh | null {
  if (/\.stl$/i.test(fileName) || isBinarySTL(b) || isAsciiSTL(b)) return parseSTL(b);
  if (looksLikeOBJ(b, fileName)) return parseOBJ(b);
  return null;
}
