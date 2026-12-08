/*
 * Anfasser der Werkstatt: wo sie liegen und was Ziehen an ihnen ändert.
 * Rechnet nur mit Zahlen; die Oberfläche liefert die Verschiebung in Modelleinheiten.
 */

import type { Env } from '../template/expr';
import type { PartJSON, SpotJSON, Vec } from '../template/format';
import { setNum, shiftNum, type NumPart, type NumSpot, type V3 } from './doc';

export interface Handle {
  id: string;
  pos: V3;
  /** Achse, entlang der der Anfasser zieht (für Größen); ohne Achse frei in der Bildebene */
  axis?: V3;
  /** kurze Beschriftung als Hilfe */
  label: string;
}

const AX: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const AXN = ['Breite', 'Höhe', 'Länge'];
const MIN = 0.1;

export function partHandles(n: NumPart): Handle[] {
  switch (n.shape) {
    case 'ellipsoid': case 'superellipsoid': {
      const out: Handle[] = [];
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
        const pos = [...n.c] as V3;
        // abgeflachte Unterseite reicht weiter nach unten
        pos[a] += s * n.r[a] * (a === 1 && s < 0 && n.shape === 'ellipsoid' ? 1 / n.k : 1);
        if (a === 1 && s < 0 && pos[1] < 0) pos[1] = 0;
        out.push({ id: `${s > 0 ? '' : '-'}r${a}`, pos, axis: AX[a].map(v => v * s) as V3, label: AXN[a] });
      }
      return out;
    }
    case 'tube':
      return n.pts.map((p, i) => ({ id: `p${i}`, pos: p, label: `Punkt ${i + 1}` }));
    case 'pyramid':
      return [
        { id: 'tip', pos: [n.b[0] + n.tilt, n.b[1] + n.h, n.b[2]], label: 'Spitze' },
        { id: 'hw', pos: [n.b[0] + n.hw + n.pad, n.b[1], n.b[2]], axis: [1, 0, 0], label: 'Breite' },
        { id: 'hd', pos: [n.b[0], n.b[1], n.b[2] - n.hd], axis: [0, 0, -1], label: 'Tiefe' },
      ];
  }
}

export function spotHandles(s: NumSpot, z: number): Handle[] {
  return [
    { id: 'srx', pos: [s.x + s.rx, s.y, z], axis: [1, 0, 0], label: 'Breite' },
    { id: 'sry', pos: [s.x, s.y + s.ry, z], axis: [0, 1, 0], label: 'Höhe' },
  ];
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const shiftVec = (v: Vec, d: V3, step: number): Vec => [shiftNum(v[0], d[0], step), shiftNum(v[1], d[1], step), shiftNum(v[2], d[2], step)];

/**
 * Ziehen an einem Anfasser. p ist eine frische Kopie des Teils vom Beginn des Ziehens, n seine Zahlen,
 * d die gesamte Verschiebung seitdem.
 */
export function dragPartHandle(p: PartJSON, n: NumPart, id: string, d: V3, env: Env, step: number) {
  if ((p.shape === 'ellipsoid' || p.shape === 'superellipsoid') && (n.shape === 'ellipsoid' || n.shape === 'superellipsoid')) {
    const m = id.match(/^(-?)r(\d)$/);
    if (!m) return;
    const a = Number(m[2]), s = m[1] ? -1 : 1;
    let delta = dot(d, AX[a]) * s;
    if (a === 1 && s < 0 && n.shape === 'ellipsoid') delta *= n.k; // unten zählt die abgeflachte Hälfte
    p.radius[a] = setNum(p.radius[a], Math.max(MIN, n.r[a] + delta), env, step);
    return;
  }
  if (p.shape === 'tube' && n.shape === 'tube') {
    const i = Number(id.slice(1));
    if (p.points[i]) p.points[i] = shiftVec(p.points[i], d, step);
    return;
  }
  if (p.shape === 'pyramid' && n.shape === 'pyramid') {
    if (id === 'tip') {
      p.height = setNum(p.height, Math.max(MIN, n.h + d[1]), env, step);
      p.tilt = setNum(p.tilt ?? 0, n.tilt + d[0], env, step);
    } else if (id === 'hw') p.halfWidth = setNum(p.halfWidth, Math.max(0.05, n.hw + d[0]), env, step);
    else if (id === 'hd') p.halfDepth = setNum(p.halfDepth, Math.max(0.05, n.hd - d[2]), env, step);
  }
}

export function dragSpotHandle(s: SpotJSON, n: NumSpot, id: string, d: V3, env: Env, step: number) {
  if (id === 'srx') s.rx = setNum(s.rx, Math.max(0.05, n.rx + d[0]), env, step);
  if (id === 'sry') s.ry = setNum(s.ry, Math.max(0.05, n.ry + d[1]), env, step);
}
