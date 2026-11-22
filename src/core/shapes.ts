/* Grundformen für die Modelle. Jede Form ist eine Testfunktion: liegt der Punkt (x, y, z) innen? */

export type Vec3 = [number, number, number];
export type Solid = (x: number, y: number, z: number) => boolean;

/** Röhre entlang eines Linienzugs. Gibt die Position entlang der Röhre (0..1) zurück, oder -1 wenn außerhalb. */
export interface Tube {
  (x: number, y: number, z: number): number;
  len: number;
  maxY: number;
}

export const ell = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Solid => (x, y, z) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  return a * a + b * b + c * c <= 1;
};

/** Ellipsoid, links und rechts gespiegelt */
export const ellS = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Solid => {
  const f = ell(cx, cy, cz, rx, ry, rz);
  return (x, y, z) => f(Math.abs(x), y, z);
};

/**
 * Ellipsoid mit breiter, flacher Unterseite: die Statue steht auf einer vollen Grundfläche statt auf einer Rundung.
 * k bestimmt, wie stark die Unterseite abgeflacht ist (1 = rund, kleiner = breiter am Boden).
 */
export const flatEll = (k: number) =>
  (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, sym = false): Solid => (x, y, z) => {
    const a = ((sym ? Math.abs(x) : x) - cx) / rx, b = (y - cy) / ry * (y < cy ? k : 1), c = (z - cz) / rz;
    return y >= 0 && a * a + b * b + c * c <= 1;
  };

/** Superellipsoid: kantiger als ein Ellipsoid, passend für den Rumpf einer Kuh */
export const sell = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, p: number): Solid => (x, y, z) =>
  Math.abs((x - cx) / rx) ** p + Math.abs((y - cy) / ry) ** p + Math.abs((z - cz) / rz) ** p <= 1;

export function segDist(px: number, py: number, pz: number, a: Vec3, b: Vec3): [dist: number, t: number] {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz;
  let t = L2 ? ((px - a[0]) * dx + (py - a[1]) * dy + (pz - a[2]) * dz) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = a[0] + dx * t - px, qy = a[1] + dy * t - py, qz = a[2] + dz * t - pz;
  return [Math.sqrt(qx * qx + qy * qy + qz * qz), t];
}

export function tube(pts: Vec3[], r: number): Tube {
  const segs: [Vec3, Vec3, number, number][] = [];
  let tot = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    segs.push([a, b, tot, L]);
    tot += L;
  }
  const f = ((x: number, y: number, z: number) => {
    let best = 1e9, s = 0;
    for (const g of segs) {
      const [d, t] = segDist(x, y, z, g[0], g[1]);
      if (d < best) { best = d; s = g[2] + t * g[3]; }
    }
    return best <= r ? s / tot : -1;
  }) as Tube;
  f.len = tot;
  f.maxY = Math.max(...pts.map(p => p[1])) + r;
  return f;
}
