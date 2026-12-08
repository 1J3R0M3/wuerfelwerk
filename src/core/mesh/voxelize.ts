/*
 * 3D-Modell (Dreiecke) → Blockraster.
 *
 * Innen oder außen: Für jede Spalte steigt ein Strahl von unten nach oben und zählt, wie oft er durch die Oberfläche
 * ein- und austritt (Umlaufzahl). Das klappt auch, wenn sich mehrere Körper überlappen, wie oft bei Figuren aus dem Netz.
 * Hat das Modell Löcher, geht die Zählung einer Spalte nicht auf. Solche Spalten bekommen nur ihre Oberfläche,
 * eingeschlossene Lücken darin werden danach je Ebene gefüllt.
 * Dünne Teile (Schwanz, Ohren, Schwert) fallen zwischen die Blockmitten. Mit „erhalten“ wird zusätzlich jeder Block
 * gesetzt, den die Oberfläche schneidet.
 */

import type { MeshUp } from './parse';

export interface MeshVoxelOptions {
  up: MeshUp;
  /** Höhe in Blöcken */
  height: number;
  /** Faktoren für Breite (x) und Länge (z) */
  width: number;
  length: number;
  /** Oberfläche zusätzlich setzen, damit dünne Teile erhalten bleiben */
  thin: boolean;
  /** Gruppe (Teil oder Farbe) je Dreieck; dann bekommt jeder Block die Gruppe der nächsten Oberfläche */
  tri?: Uint16Array;
}

export interface MeshVoxels {
  W: number;
  H: number;
  D: number;
  /** 1 = Block, Index = (y * D + z) * W + x; z wächst nach Süden, die Figur schaut nach Norden */
  solid: Uint8Array;
  count: number;
  /** Spalten, in denen das Modell nicht geschlossen ist */
  openColumns: number;
  /** Gruppe + 1 je Block, nur mit tri */
  group?: Uint16Array;
}

export const MESH_LIMITS = { side: 256, blocks: 500_000 } as const;

/**
 * Drehung in die Koordinaten des Tools (y oben, Vorderseite nach Norden = −z). Alles echte Drehungen ohne Spiegelung.
 * z oben (3D-Druck): Vorderseite zeigt nach −y. y oben (Blender-Export, Spiele): Vorderseite zeigt nach +z.
 */
const AXES: Record<MeshUp, (x: number, y: number, z: number) => [number, number, number]> = {
  z: (x, y, z) => [-x, z, y],
  y: (x, y, z) => [-x, y, -z],
  x: (x, y, z) => [z, x, y],
};

/** kleine Verschiebung der Strahlen, damit sie nie genau auf eine Kante oder Ecke treffen */
const JU = 1.31e-4, JW = 2.77e-4;

export function voxelizeMesh(positions: Float32Array, o: MeshVoxelOptions): MeshVoxels {
  const n = positions.length / 9, rot = AXES[o.up];
  // Float32 reicht für Blockkoordinaten und spart bei großen Modellen viel Speicher
  const P = new Float32Array(positions.length);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let p = 0; p < positions.length; p += 3) {
    const [x, y, z] = rot(positions[p], positions[p + 1], positions[p + 2]);
    P[p] = x; P[p + 1] = y; P[p + 2] = z;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  if (!(y1 > y0)) throw new Error('Das Modell ist flach: es hat in der gewählten Richtung „oben“ keine Höhe. Bitte eine andere Achse wählen.');

  // in Blockeinheiten umrechnen: u (Osten), v (oben), w (Süden), alle ab 0
  const H = Math.max(1, Math.round(o.height)), s = H / (y1 - y0), su = s * o.width, sw = s * o.length;
  const W = Math.max(1, Math.ceil((x1 - x0) * su - 1e-9)), D = Math.max(1, Math.ceil((z1 - z0) * sw - 1e-9));
  if (W > MESH_LIMITS.side || D > MESH_LIMITS.side)
    throw new Error(`Das Modell wäre ${W} × ${D} Blöcke breit, erlaubt sind ${MESH_LIMITS.side}. Bitte die Höhe verringern oder die richtige Achse für „oben“ wählen.`);
  for (let p = 0; p < P.length; p += 3) {
    P[p] = (P[p] - x0) * su;
    P[p + 1] = (P[p + 1] - y0) * s;
    P[p + 2] = (P[p + 2] - z0) * sw;
  }

  const solid = new Uint8Array(W * H * D), at = (i: number, j: number, k: number) => (j * D + k) * W + i;

  // Schnittpunkte je Spalte: Höhe und Richtung (+1 hinein, −1 hinaus bei nach außen zeigenden Flächen)
  const hits: number[][] = new Array(W * D);
  for (let t = 0; t < n; t++) {
    const b = t * 9;
    const au = P[b], av = P[b + 1], aw = P[b + 2], bu = P[b + 3], bv = P[b + 4], bw = P[b + 5], cu = P[b + 6], cv = P[b + 7], cw = P[b + 8];
    const area = (bu - au) * (cw - aw) - (bw - aw) * (cu - au);
    if (Math.abs(area) < 1e-12) continue; // senkrecht stehende Fläche: kein Strahl trifft sie
    const iFrom = Math.max(0, Math.ceil(Math.min(au, bu, cu) - 0.5 - JU)), iTo = Math.min(W - 1, Math.floor(Math.max(au, bu, cu) - 0.5 - JU));
    const kFrom = Math.max(0, Math.ceil(Math.min(aw, bw, cw) - 0.5 - JW)), kTo = Math.min(D - 1, Math.floor(Math.max(aw, bw, cw) - 0.5 - JW));
    for (let k = kFrom; k <= kTo; k++) {
      const pw = k + 0.5 + JW;
      for (let i = iFrom; i <= iTo; i++) {
        const pu = i + 0.5 + JU;
        // baryzentrische Koordinaten in der Draufsicht
        const l1 = ((bu - pu) * (cw - pw) - (bw - pw) * (cu - pu)) / area;
        const l2 = ((cu - pu) * (aw - pw) - (cw - pw) * (au - pu)) / area;
        const l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        const col = k * W + i;
        (hits[col] ||= []).push(l1 * av + l2 * bv + l3 * cv, area > 0 ? 1 : -1);
      }
    }
  }

  let openColumns = 0;
  const open = new Uint8Array(W * D);
  for (let col = 0; col < hits.length; col++) {
    const h = hits[col];
    if (!h) continue;
    const order = Array.from({ length: h.length / 2 }, (_, q) => q).sort((a, b) => h[a * 2] - h[b * 2]);
    let sum = 0;
    for (const q of order) sum += h[q * 2 + 1];
    if (sum !== 0) { open[col] = 1; openColumns++; continue; }
    // Umlaufzahl ungleich 0 = innen; so stört auch ein komplett umgedrehtes Modell nicht
    let wind = 0, q = 0;
    const i = col % W, k = (col - i) / W;
    for (let j = 0; j < H; j++) {
      const c = j + 0.5;
      while (q < order.length && h[order[q] * 2] < c) wind += h[order[q++] * 2 + 1];
      if (wind !== 0) solid[at(i, j, k)] = 1;
    }
  }

  // Oberfläche: alle Blöcke, die ein Dreieck berührt. Für dünne Teile und für Spalten, die nicht aufgehen.
  if (o.thin || openColumns) {
    const mark = (u: number, v: number, w: number) => {
      const i = Math.min(W - 1, Math.max(0, Math.floor(u))), j = Math.min(H - 1, Math.max(0, Math.floor(v))), k = Math.min(D - 1, Math.max(0, Math.floor(w)));
      if (o.thin || open[k * W + i]) solid[at(i, j, k)] = 1;
    };
    for (let t = 0; t < n; t++) {
      const b = t * 9;
      const e = Math.max(
        Math.hypot(P[b + 3] - P[b], P[b + 4] - P[b + 1], P[b + 5] - P[b + 2]),
        Math.hypot(P[b + 6] - P[b], P[b + 7] - P[b + 1], P[b + 8] - P[b + 2]),
        Math.hypot(P[b + 6] - P[b + 3], P[b + 7] - P[b + 4], P[b + 8] - P[b + 5]));
      // Abstand der Proben höchstens ein halber Block
      const m = Math.min(1024, Math.ceil(e * 2));
      for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) {
        const a = p / m || 0, c = q / m || 0, r = 1 - a - c;
        mark(r * P[b] + a * P[b + 3] + c * P[b + 6], r * P[b + 1] + a * P[b + 4] + c * P[b + 7], r * P[b + 2] + a * P[b + 5] + c * P[b + 8]);
      }
    }
  }

  // Offene Spalten: eingeschlossene Lücken jeder Ebene füllen. Nur dort, damit z. B. Becher und Vasen hohl bleiben.
  if (openColumns) {
    const outside = new Uint8Array((W + 2) * (D + 2)), stack: number[] = [];
    for (let j = 0; j < H; j++) {
      outside.fill(0);
      const free = (i: number, k: number) => i < 0 || k < 0 || i >= W || k >= D || !solid[at(i, j, k)];
      for (let i = -1; i <= W; i++) stack.push(i, -1, i, D);
      for (let k = 0; k < D; k++) stack.push(-1, k, W, k);
      while (stack.length) {
        const k = stack.pop()!, i = stack.pop()!, idx = (k + 1) * (W + 2) + i + 1;
        if (i < -1 || k < -1 || i > W || k > D || outside[idx] || !free(i, k)) continue;
        outside[idx] = 1;
        stack.push(i + 1, k, i - 1, k, i, k + 1, i, k - 1);
      }
      for (let k = 0; k < D; k++) for (let i = 0; i < W; i++)
        if (open[k * W + i] && !outside[(k + 1) * (W + 2) + i + 1]) solid[at(i, j, k)] = 1;
    }
  }

  let count = 0;
  for (const v of solid) count += v;
  if (!count) throw new Error('Aus dem Modell entsteht bei dieser Größe kein einziger Block. Bitte die Höhe vergrößern.');
  if (count > MESH_LIMITS.blocks)
    throw new Error(`Das Modell hätte ${count.toLocaleString('de-DE')} Blöcke, höchstens ${MESH_LIMITS.blocks.toLocaleString('de-DE')} sind möglich. Bitte die Höhe verringern.`);
  return { W, H, D, solid, count, openColumns, group: o.tri ? groupsOf(P, o.tri, solid, W, H, D) : undefined };
}

/** Gruppe je Block: Oberflächenblöcke vom Dreieck, das sie berührt, innen vom nächsten Oberflächenblock */
function groupsOf(P: Float32Array, tri: Uint16Array, solid: Uint8Array, W: number, H: number, D: number): Uint16Array {
  const g = new Uint16Array(solid.length), n = P.length / 9, queue: number[] = [];
  const at = (u: number, v: number, w: number) => {
    const i = Math.min(W - 1, Math.max(0, Math.floor(u))), j = Math.min(H - 1, Math.max(0, Math.floor(v))), k = Math.min(D - 1, Math.max(0, Math.floor(w)));
    return (j * D + k) * W + i;
  };
  for (let t = 0; t < n; t++) {
    const b = t * 9, val = tri[t] + 1;
    const e = Math.max(
      Math.hypot(P[b + 3] - P[b], P[b + 4] - P[b + 1], P[b + 5] - P[b + 2]),
      Math.hypot(P[b + 6] - P[b], P[b + 7] - P[b + 1], P[b + 8] - P[b + 2]),
      Math.hypot(P[b + 6] - P[b + 3], P[b + 7] - P[b + 4], P[b + 8] - P[b + 5]));
    const m = Math.min(256, Math.max(1, Math.ceil(e * 2)));
    for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) {
      const a = p / m, c = q / m, r = 1 - a - c;
      const idx = at(r * P[b] + a * P[b + 3] + c * P[b + 6], r * P[b + 1] + a * P[b + 4] + c * P[b + 7], r * P[b + 2] + a * P[b + 5] + c * P[b + 8]);
      if (solid[idx] && !g[idx]) { g[idx] = val; queue.push(idx); }
    }
  }
  // nach innen weitergeben, Schicht für Schicht
  const WD = W * D;
  for (let h = 0; h < queue.length; h++) {
    const idx = queue[h], val = g[idx], i = idx % W, k = Math.floor(idx / W) % D, j = Math.floor(idx / WD);
    const nb = [i > 0 ? idx - 1 : -1, i < W - 1 ? idx + 1 : -1, k > 0 ? idx - W : -1, k < D - 1 ? idx + W : -1, j > 0 ? idx - WD : -1, j < H - 1 ? idx + WD : -1];
    for (const q of nb) if (q >= 0 && solid[q] && !g[q]) { g[q] = val; queue.push(q); }
  }
  // Blöcke ohne Verbindung zur Oberfläche (selten): erste Gruppe
  for (let q = 0; q < g.length; q++) if (solid[q] && !g[q]) g[q] = 1;
  return g;
}
