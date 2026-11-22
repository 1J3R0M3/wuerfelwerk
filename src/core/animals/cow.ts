import { ell, ellS, sell, tube, type Vec3 } from '../shapes';
import type { AnimalDef, Coat, Hit, Model, BuildSettings } from '../types';

const COATS: Record<string, Coat> = {
  holstein: { de: 'Schwarzbunt', fur: 'white', patches: [['black', 0, 0.46]], patchScale: 2.0, nose: 'black', map: { muzzle: 'pink', hoof: 'gray', horn: 'light_gray', udder: 'pink', tailTip: 'black' } },
  red_pied: { de: 'Rotbunt', fur: 'white', patches: [['red', 0, 0.46]], patchScale: 2.0, nose: 'black', map: { muzzle: 'pink', hoof: 'gray', horn: 'light_gray', udder: 'pink', tailTip: 'red' } },
  brown: { de: 'Braunvieh', fur: 'brown', nose: 'black', map: { muzzle: 'light_gray', hoof: 'black', horn: 'white', udder: 'pink', tailTip: 'black' } },
  highland: { de: 'Hochlandrind', fur: 'orange', nose: 'black', map: { muzzle: 'brown', hoof: 'black', horn: 'white', udder: 'orange', tailTip: 'brown' } },
  angus: { de: 'Schwarz', fur: 'black', nose: 'gray', map: { muzzle: 'gray', hoof: 'gray', horn: 'light_gray', udder: 'gray', tailTip: 'black' } },
  white: { de: 'Weiß', fur: 'white', nose: 'gray', map: { muzzle: 'pink', hoof: 'gray', horn: 'light_gray', udder: 'pink', tailTip: 'light_gray' } },
};

function makeCow(st: BuildSettings, step: number): Model {
  const hs = st.head, graze = st.pose === 'graze', thin = (r: number) => Math.max(r, step * 0.55);
  const legF = tube([[1.45, 0.3, -3.0], [1.45, 4.6, -3.0]], 0.8), legB = tube([[1.45, 0.3, 3.2], [1.45, 4.8, 3.2]], 0.82);
  const shoulder = ellS(1.35, 5.0, -3.0, 1.0, 1.4, 1.3), thigh = ellS(1.45, 4.9, 3.0, 1.1, 1.6, 1.7);
  const body = sell(0, 5.8, 0.1, 2.6, 2.0, 4.7, 2.6);
  const udder = ell(0, 3.75, 2.6, 1.0, 0.75, 1.0);
  const hc: Vec3 = graze ? [0, 3.0, -6.0] : [0, 7.6, -5.9];
  const neck = tube(graze ? [[0, 6.4, -3.4], [0, 4.4, -5.0], [0, 3.4, -5.6]] : [[0, 6.5, -3.4], [0, 7.3, -5.0]], 1.45);
  const head = ell(hc[0], hc[1], hc[2], 1.35 * hs, 1.55 * hs, 1.6 * hs);
  const snY = hc[1] - (graze ? 1.3 : 1.1) * hs, snZ = hc[2] - (graze ? 1.0 : 1.3) * hs;
  const muzzle = ell(0, snY, snZ, 1.3 * hs, 0.95 * hs, 1.0 * hs);
  const ear = ellS(1.75 * hs, hc[1] + 0.7 * hs, hc[2] + 0.35 * hs, 0.8 * hs, thin(0.32 * hs), thin(0.42 * hs));
  const hb: Vec3 = [1.0 * hs, hc[1] + 1.3 * hs, hc[2] + 0.2 * hs];
  const hornPts = ({
    short: [hb, [1.75 * hs, hc[1] + 1.6 * hs, hc[2] + 0.2 * hs], [2.05 * hs, hc[1] + 2.15 * hs, hc[2]]],
    long: [hb, [2.0 * hs, hc[1] + 1.55 * hs, hc[2] + 0.2 * hs], [2.9 * hs, hc[1] + 1.75 * hs, hc[2] + 0.1 * hs], [3.4 * hs, hc[1] + 2.4 * hs, hc[2] - 0.2 * hs]],
  } as Record<string, Vec3[] | undefined>)[st.horns];
  const horn = hornPts ? tube(hornPts, thin(0.4 * hs)) : null;
  const tailPts = ({
    hang: [[0, 7.0, 4.4], [0, 6.3, 5.25], [0, 4.2, 5.3], [0, 2.9, 5.2]],
    side: [[0, 7.0, 4.4], [0.7, 6.5, 5.35], [1.9, 5.2, 5.2], [2.6, 3.8, 4.6]],
  } as Record<string, Vec3[]>)[st.tail];
  const tail = tube(tailPts, thin(0.38)), end = tailPts[tailPts.length - 1];
  const tuft = ell(end[0], end[1] - 0.35, end[2], thin(0.6), 0.75, thin(0.6));
  function test(x: number, y: number, z: number): Hit | null {
    const ax = Math.abs(x);
    if (muzzle(x, y, z)) return { zone: 'muzzle' };
    if (horn && horn(ax, y, z) >= 0) return { zone: 'horn' };
    if (ear(x, y, z)) return { zone: 'ear' };
    if (head(x, y, z)) return { zone: 'head' };
    if (udder(x, y, z)) return { zone: 'udder' };
    if (legF(ax, y, z) >= 0 || legB(ax, y, z) >= 0) return { zone: y < 1.0 ? 'hoof' : 'leg' };
    if (tuft(x, y, z)) return { zone: 'tailTip' };
    const t = tail(x, y, z);
    if (t >= 0 && !body(x, y, z)) return { zone: 'tail', t };
    if (neck(x, y, z) >= 0) return { zone: 'neck' };
    if (body(x, y, z) || shoulder(x, y, z) || thigh(x, y, z)) return { zone: 'body' };
    return null;
  }
  const ex = 1.0 * hs, ey = hc[1] + 0.35 * hs;
  return {
    test, hs, headCy: hc[1], tailLen: tail.len,
    yMax: Math.max(hc[1] + 1.6 * hs, hornPts ? hc[1] + 2.9 * hs : 0, 8.0, tail.maxY) + 0.5,
    eyes: [-1, 1].map(s => ({ x: s * ex, y: ey, rx: 0.42 * hs, ry: 0.4 * hs })), eyeZones: ['head'],
    noses: [-1, 1].map(s => ({ x: s * 0.5 * hs, y: snY + 0.1 * hs, rx: 0.3 * hs, ry: 0.28 * hs })), noseZones: ['muzzle'],
  };
}

export const cow: AnimalDef = {
  id: 'cow',
  de: 'Kuh',
  h1: 'Kuh',
  poses: [['stand', 'Stehend'], ['graze', 'Grasend']],
  tails: [['hang', 'Hängend'], ['side', 'Zur Seite']],
  coats: COATS,
  defaults: { pose: 'stand', tail: 'hang', coat: 'holstein', eyes: 'black' },
  extras: [{ key: 'horns', label: 'Hörner', options: [['none', 'Keine'], ['short', 'Kurz'], ['long', 'Lang']] }],
  zoneLabels: { nose: 'Nüstern' },
  make: makeCow,
};
