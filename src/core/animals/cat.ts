import { ell, ellS, flatEll, tube, type Solid, type Tube, type Vec3 } from '../shapes';
import type { AnimalDef, Coat, Hit, Model, BuildSettings } from '../types';

const COATS: Record<string, Coat> = {
  orange_tabby: { de: 'Rot getigert', fur: 'orange', stripe: 'brown', nose: 'pink', earInner: 'pink', map: { chest: 'white', muzzle: 'white', paw: 'white' } },
  grey_tabby: { de: 'Grau getigert', fur: 'light_gray', stripe: 'gray', nose: 'pink', earInner: 'pink', map: { chest: 'white', muzzle: 'white', paw: 'white' } },
  black: { de: 'Schwarz', fur: 'black', nose: 'gray', earInner: 'gray', map: {} },
  tuxedo: { de: 'Smoking', fur: 'black', nose: 'pink', earInner: 'pink', map: { chest: 'white', muzzle: 'white', paw: 'white' } },
  siamese: { de: 'Siam', fur: 'white', nose: 'black', earInner: 'pink', map: { ear: 'brown', face: 'brown', muzzle: 'brown', paw: 'brown', leg: 'brown', tail: 'brown' } },
  white: { de: 'Weiß', fur: 'white', nose: 'pink', earInner: 'pink', map: {} },
  calico: { de: 'Glückskatze', fur: 'white', patches: [['orange', 0, 0.37], ['black', 0.63, 1]], patchScale: 2.3, patchSkip: ['muzzle', 'paw', 'chest'], nose: 'pink', earInner: 'pink', map: {} },
};

const FLAT_K = { round: 1, flat: 0.55, wide: 0.35 } as const;

function makeCat(st: BuildSettings, step: number): Model {
  const flat = flatEll(FLAT_K[st.base] ?? 0.55);
  const hs = st.head, sit = st.pose === 'sit';
  const neckY = sit ? 8.4 : 4.2, headZ = sit ? -1.4 : -3.6, headCy = neckY + 2.2 * hs;
  const head = ell(0, headCy, headZ, 3.1 * hs, 2.7 * hs, 2.7 * hs);
  const mCy = headCy - 1.0 * hs, mZ = headZ - 2.35 * hs;
  const muzzle = ell(0, mCy, mZ, 1.45 * hs, 0.95 * hs, 0.95 * hs);
  // Ohren: Pyramiden, die nach außen kippen
  const eBy = headCy + 1.5 * hs, eH = 2.7 * hs, eCx = 1.75 * hs, eCz = headZ + 0.25 * hs, eHw = 1.25 * hs, eHd = Math.max(0.55 * hs, step * 0.55), eTilt = 0.35 * hs;
  const ear = (x: number, y: number, z: number) => {
    const t = (y - eBy) / eH;
    if (t < 0 || t > 1 || Math.abs(z - eCz) > eHd) return false;
    return Math.abs(Math.abs(x) - (eCx + eTilt * t)) <= eHw * (1 - t) + step * 0.22;
  };
  const tr = Math.max(0.85, step * 0.6);
  let body: Solid, chest: Solid, chestZ: number, haunch: Solid, legs: Tube | null = null, paws: Solid, tailPts: Vec3[];
  if (sit) {
    body = flat(0, 3.0, 1.0, 3.3, 3.0, 3.4);
    chest = ell(0, 6.6, -0.6, 2.5, 3.1, 2.3); chestZ = -0.6;
    haunch = flat(2.4, 2.3, 1.6, 1.6, 2.3, 2.7, true);
    legs = tube([[1.35, 6.0, -1.9], [1.35, 0.9, -2.9]], 0.95);
    paws = ellS(1.35, 0.55, -3.2, 1.0, 0.6, 1.25);
    tailPts = ({
      wrap: [[0, 1.2, 3.4], [2.4, 0.8, 3.9], [4.3, 0.75, 1.8], [4.3, 0.75, -1.2], [3.3, 0.75, -3.5], [2.2, 0.75, -4.4]],
      up: [[0, 1.6, 3.6], [0.2, 3.0, 5.0], [0.4, 5.2, 5.4], [0.6, 7.6, 5.0], [1.3, 9.3, 4.1], [2.3, 9.8, 3.5]],
      back: [[0, 1.2, 3.4], [0, 0.8, 5.6], [0.3, 0.75, 7.8], [1.2, 0.75, 9.6]],
    } as Record<string, Vec3[]>)[st.tail];
  } else {
    body = flat(0, 2.7, 1.2, 3.3, 2.7, 4.8);
    chest = flat(0, 2.4, -2.6, 2.8, 2.4, 1.8); chestZ = -2.6;
    haunch = flat(2.6, 1.9, 3.2, 1.3, 1.9, 2.4, true);
    paws = ellS(1.3, 0.55, -4.8, 0.95, 0.6, 1.2);
    tailPts = ({
      wrap: [[0, 1.4, 5.6], [2.6, 0.8, 5.4], [3.9, 0.75, 3.0], [3.9, 0.75, -0.2], [3.5, 0.75, -3.2], [2.6, 0.75, -5.0]],
      up: [[0, 2.2, 5.4], [0, 4.0, 6.6], [0.3, 6.0, 6.6], [1.1, 7.3, 5.9]],
      back: [[0, 1.4, 5.4], [0, 0.8, 7.6], [0.4, 0.75, 9.6], [1.3, 0.75, 11.0]],
    } as Record<string, Vec3[]>)[st.tail];
  }
  const tail = tube(tailPts, tr);
  const isFace = (x: number, y: number, z: number) => z < headZ - 1.4 * hs && Math.abs(x) < 2.1 * hs && y < headCy + 1.1 * hs;
  function test(x: number, y: number, z: number): Hit | null {
    const ax = Math.abs(x);
    if (muzzle(x, y, z)) return { zone: 'muzzle' };
    if (ear(x, y, z)) return { zone: 'ear' };
    if (head(x, y, z)) return { zone: isFace(x, y, z) ? 'face' : 'head' };
    if (paws(x, y, z)) return { zone: 'paw' };
    if (legs && legs(ax, y, z) >= 0) return { zone: 'leg' };
    const t = tail(x, y, z);
    if (t >= 0 && !body(x, y, z)) return { zone: 'tail', t };
    if (chest(x, y, z)) return { zone: (z < chestZ && ax < 1.8) ? 'chest' : 'body' };
    if (haunch(x, y, z)) return { zone: 'haunch' };
    if (body(x, y, z)) return { zone: 'body' };
    return null;
  }
  return {
    test, hs, headCy, tailLen: tail.len,
    yMax: Math.max(eBy + eH, tail.maxY) + 0.5,
    eyes: [-1, 1].map(s => ({ x: s * 1.25 * hs, y: headCy + 0.5 * hs, rx: 0.62 * hs, ry: 0.55 * hs })), eyeZones: ['head', 'face'],
    noses: [{ x: 0, y: mCy + 0.62 * hs, rx: 0.38 * hs, ry: 0.3 * hs }], noseZones: ['muzzle', 'head', 'face'],
  };
}

export const cat: AnimalDef = {
  id: 'cat',
  de: 'Katze',
  h1: 'Katzen',
  poses: [['sit', 'Sitzend'], ['lie', 'Liegend']],
  tails: [['wrap', 'Um die Pfoten'], ['up', 'Hochgestellt'], ['back', 'Nach hinten']],
  coats: COATS,
  defaults: { pose: 'sit', tail: 'wrap', coat: 'orange_tabby', eyes: 'lime' },
  extras: [{
    key: 'base', label: 'Unterseite der Katze',
    options: [['round', 'Rund'], ['flat', 'Flach'], ['wide', 'Breit']],
    hint: 'Wie breit die Katze selbst auf dem Boden aufliegt.',
  }],
  make: makeCat,
};
