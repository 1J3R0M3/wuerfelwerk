/*
 * NBT („Named Binary Tag“), das Speicherformat von Minecraft. Big-Endian.
 * Lesen ergibt einfache JS-Werte; Schreiben braucht Typangaben (siehe T unten).
 */

/** Long-Array als 32-Bit-Wörter in Bitreihenfolge: [lo0, hi0, lo1, hi1, …] */
export class LongArray {
  constructor(public words: Uint32Array) {}
  get length() { return this.words.length / 2; }
}

export type NbtValue =
  | number | bigint | string
  | Int8Array | Int32Array | LongArray
  | NbtValue[]
  | { [key: string]: NbtValue };
export type Compound = { [key: string]: NbtValue };

export class NbtError extends Error {}

const LIMIT_DEPTH = 64;

export function readNBT(bytes: Uint8Array): { name: string; value: Compound } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), dec = new TextDecoder();
  let p = 0;
  const need = (n: number) => { if (p + n > bytes.length) throw new NbtError('Datei ist unvollständig'); };
  const u8 = () => { need(1); return dv.getUint8(p++); };
  const i16 = () => { need(2); const v = dv.getInt16(p); p += 2; return v; };
  const u16 = () => { need(2); const v = dv.getUint16(p); p += 2; return v; };
  const i32 = () => { need(4); const v = dv.getInt32(p); p += 4; return v; };
  const len = () => { const n = i32(); if (n < 0) throw new NbtError('Negative Länge'); return n; };
  const str = () => { const n = u16(); need(n); const s = dec.decode(bytes.subarray(p, p + n)); p += n; return s; };

  function payload(type: number, depth: number): NbtValue {
    if (depth > LIMIT_DEPTH) throw new NbtError('Zu tief verschachtelt');
    switch (type) {
      case 1: { need(1); return dv.getInt8(p++); }
      case 2: return i16();
      case 3: return i32();
      case 4: { need(8); const v = dv.getBigInt64(p); p += 8; return v; }
      case 5: { need(4); const v = dv.getFloat32(p); p += 4; return v; }
      case 6: { need(8); const v = dv.getFloat64(p); p += 8; return v; }
      case 7: { const n = len(); need(n); const a = new Int8Array(bytes.slice(p, p + n).buffer); p += n; return a; }
      case 8: return str();
      case 9: {
        const t = u8(), n = len(), out: NbtValue[] = [];
        if (t === 0 && n > 0) throw new NbtError('Liste ohne Typ');
        for (let i = 0; i < n; i++) out.push(payload(t, depth + 1));
        return out;
      }
      case 10: {
        const out: Compound = {};
        for (;;) {
          const t = u8();
          if (t === 0) return out;
          const name = str();
          out[name] = payload(t, depth + 1);
        }
      }
      case 11: { const n = len(); need(n * 4); const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = dv.getInt32(p + i * 4); p += n * 4; return a; }
      case 12: {
        const n = len(); need(n * 8);
        const w = new Uint32Array(n * 2);
        for (let i = 0; i < n; i++) { w[2 * i + 1] = dv.getUint32(p + i * 8); w[2 * i] = dv.getUint32(p + i * 8 + 4); }
        p += n * 8;
        return new LongArray(w);
      }
      default: throw new NbtError(`Unbekannter Tag-Typ ${type}`);
    }
  }

  const t = u8();
  if (t !== 10) throw new NbtError('Keine NBT-Datei (erwartet: Compound)');
  const name = str();
  return { name, value: payload(10, 0) as Compound };
}

/* ---------- Schreiben ---------- */

/** Wert mit Typangabe zum Schreiben */
export type T =
  | { t: 'byte' | 'short' | 'int' | 'float' | 'double'; v: number }
  | { t: 'long'; v: bigint }
  | { t: 'string'; v: string }
  | { t: 'byteArray'; v: Uint8Array | Int8Array }
  | { t: 'intArray'; v: Int32Array | number[] }
  | { t: 'longArray'; v: LongArray }
  | { t: 'list'; of: TagName; v: T[] }
  | { t: 'compound'; v: Record<string, T> };
type TagName = T['t'];

const ID: Record<TagName, number> = { byte: 1, short: 2, int: 3, long: 4, float: 5, double: 6, byteArray: 7, string: 8, list: 9, compound: 10, intArray: 11, longArray: 12 };

export const tag = {
  byte: (v: number): T => ({ t: 'byte', v }),
  short: (v: number): T => ({ t: 'short', v }),
  int: (v: number): T => ({ t: 'int', v }),
  long: (v: bigint): T => ({ t: 'long', v }),
  float: (v: number): T => ({ t: 'float', v }),
  double: (v: number): T => ({ t: 'double', v }),
  string: (v: string): T => ({ t: 'string', v }),
  byteArray: (v: Uint8Array | Int8Array): T => ({ t: 'byteArray', v }),
  intArray: (v: Int32Array | number[]): T => ({ t: 'intArray', v }),
  longArray: (v: LongArray): T => ({ t: 'longArray', v }),
  list: (of: TagName, v: T[]): T => ({ t: 'list', of, v }),
  compound: (v: Record<string, T>): T => ({ t: 'compound', v }),
};

export function writeNBT(name: string, root: Record<string, T>): Uint8Array {
  const enc = new TextEncoder();
  let buf = new Uint8Array(1 << 16), dv = new DataView(buf.buffer), p = 0;
  const grow = (n: number) => {
    if (p + n <= buf.length) return;
    let size = buf.length * 2;
    while (size < p + n) size *= 2;
    const nb = new Uint8Array(size); nb.set(buf); buf = nb; dv = new DataView(buf.buffer);
  };
  const u8 = (v: number) => { grow(1); dv.setUint8(p++, v); };
  const i32 = (v: number) => { grow(4); dv.setInt32(p, v); p += 4; };
  const str = (s: string) => { const b = enc.encode(s); grow(2 + b.length); dv.setUint16(p, b.length); p += 2; buf.set(b, p); p += b.length; };

  function payload(x: T) {
    switch (x.t) {
      case 'byte': grow(1); dv.setInt8(p++, x.v); break;
      case 'short': grow(2); dv.setInt16(p, x.v); p += 2; break;
      case 'int': i32(x.v); break;
      case 'long': grow(8); dv.setBigInt64(p, x.v); p += 8; break;
      case 'float': grow(4); dv.setFloat32(p, x.v); p += 4; break;
      case 'double': grow(8); dv.setFloat64(p, x.v); p += 8; break;
      case 'string': str(x.v); break;
      case 'byteArray': i32(x.v.length); grow(x.v.length); buf.set(new Uint8Array(x.v.buffer, x.v.byteOffset, x.v.length), p); p += x.v.length; break;
      case 'intArray': i32(x.v.length); for (const v of x.v) i32(v); break;
      case 'longArray': {
        const w = x.v.words, n = w.length / 2;
        i32(n); grow(n * 8);
        for (let i = 0; i < n; i++) { dv.setUint32(p, w[2 * i + 1]); dv.setUint32(p + 4, w[2 * i]); p += 8; }
        break;
      }
      case 'list': u8(x.v.length ? ID[x.of] : 0); i32(x.v.length); for (const e of x.v) payload(e); break;
      case 'compound': compound(x.v); break;
    }
  }
  function compound(o: Record<string, T>) {
    for (const [k, v] of Object.entries(o)) { u8(ID[v.t]); str(k); payload(v); }
    u8(0);
  }
  u8(10); str(name); compound(root);
  return buf.slice(0, p);
}
