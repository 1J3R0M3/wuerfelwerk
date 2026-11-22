/* Einstellungen: Standardwerte, Prüfen von gespeicherten Werten, Tierwechsel */

import { COLORS, isBlock, type ColorName } from './blocks';
import { ANIMALS, EYES } from './animals';
import type { BuildSettings, Settings } from './types';

export const STORE_KEY = 'katzenstatue-v1';

export const RANGES = {
  scale: { min: 0.8, max: 2.8, step: 0.1 },
  head: { min: 0.8, max: 1.4, step: 0.05 },
  pedMargin: { min: 0, max: 8, step: 1 },
  pedW: { min: 5, max: 64, step: 1 },
  pedD: { min: 5, max: 64, step: 1 },
  pedH: { min: 1, max: 4, step: 1 },
} as const;

const ENUMS = {
  family: ['concrete', 'wool', 'terracotta'],
  facing: ['N', 'E', 'S', 'W'],
  base: ['round', 'flat', 'wide'],
  horns: ['none', 'short', 'long'],
  pedShape: ['rect', 'round'],
  pedSize: ['auto', 'custom'],
} as const;

export function defaultSettings(animal = 'cat'): Settings {
  return {
    animal, ...ANIMALS[animal].defaults,
    scale: 1.2, family: 'concrete', head: 1.0, facing: 'N', hollow: false, base: 'flat', horns: 'short',
    pedestal: true, pedShape: 'rect', pedSize: 'auto', pedMargin: 1, pedW: 20, pedD: 20, pedH: 1, pedMat: 'stone_bricks',
    seed: 7, slash: true, cut: false, world: true, per: {}, swaps: {},
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cleanSwaps = (v: unknown): Record<string, string> =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => isBlock(e[1]))) : {};

/** Pose, Schwanz, Fell und Augen müssen zum Tier passen */
export function validAnimalState<T extends Pick<Settings, 'animal' | 'pose' | 'tail' | 'coat' | 'eyes'>>(s: T): T {
  const A = ANIMALS[s.animal];
  if (!A.poses.some(p => p[0] === s.pose)) s.pose = A.defaults.pose;
  if (!A.tails.some(p => p[0] === s.tail)) s.tail = A.defaults.tail;
  if (!Object.hasOwn(A.coats, s.coat)) s.coat = A.defaults.coat;
  if (!EYES.some(e => e[0] === s.eyes)) s.eyes = A.defaults.eyes;
  return s;
}

/** Macht aus beliebigen gespeicherten Daten gültige Einstellungen */
export function sanitize(raw: unknown): Settings {
  const s = defaultSettings(isObj(raw) && typeof raw.animal === 'string' && Object.hasOwn(ANIMALS, raw.animal) ? raw.animal : 'cat');
  if (!isObj(raw)) return s;
  const out = s as unknown as Record<string, unknown>;
  for (const k of ['pose', 'tail', 'coat'] as const) if (typeof raw[k] === 'string') s[k] = raw[k];
  if (typeof raw.eyes === 'string' && (COLORS as readonly string[]).includes(raw.eyes)) s.eyes = raw.eyes as ColorName;
  for (const [k, r] of Object.entries(RANGES)) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(r.max, Math.max(r.min, v));
  }
  for (const [k, list] of Object.entries(ENUMS)) if ((list as readonly unknown[]).includes(raw[k])) out[k] = raw[k];
  for (const k of ['hollow', 'pedestal', 'slash', 'cut', 'world'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  if (typeof raw.seed === 'number' && Number.isInteger(raw.seed)) s.seed = raw.seed;
  if (isBlock(raw.pedMat)) s.pedMat = raw.pedMat;
  s.swaps = cleanSwaps(raw.swaps);
  if (isObj(raw.per)) for (const [a, m] of Object.entries(raw.per)) {
    if (!Object.hasOwn(ANIMALS, a) || !isObj(m)) continue;
    const d = ANIMALS[a].defaults;
    const { pose, tail, coat, eyes } = validAnimalState({
      animal: a,
      pose: typeof m.pose === 'string' ? m.pose : d.pose,
      tail: typeof m.tail === 'string' ? m.tail : d.tail,
      coat: typeof m.coat === 'string' ? m.coat : d.coat,
      eyes: (COLORS as readonly unknown[]).includes(m.eyes) ? m.eyes as ColorName : d.eyes,
    });
    s.per[a] = { pose, tail, coat, eyes, swaps: cleanSwaps(m.swaps) };
  }
  return validAnimalState(s);
}

export function loadSettings(): Settings {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORE_KEY) || 'null'));
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* privates Fenster o. Ä. */ }
}

/** Wechselt das Tier. Das bisherige Tier merkt sich Pose, Schwanz, Fell, Augen und eigene Blöcke. */
export function switchAnimal(s: Settings, a: string) {
  if (a === s.animal || !Object.hasOwn(ANIMALS, a)) return;
  s.per[s.animal] = { pose: s.pose, tail: s.tail, coat: s.coat, eyes: s.eyes, swaps: s.swaps };
  s.animal = a;
  Object.assign(s, ANIMALS[a].defaults, { swaps: {} }, s.per[a] ?? {});
  validAnimalState(s);
}

/** Nur was das Bauwerk verändert, als einfache Kopie (ohne Ansichtsoptionen) */
export function buildInput(s: Settings): BuildSettings {
  return {
    animal: s.animal, pose: s.pose, tail: s.tail, coat: s.coat, eyes: s.eyes, scale: s.scale, family: s.family, head: s.head,
    facing: s.facing, hollow: s.hollow, base: s.base, horns: s.horns, pedestal: s.pedestal, pedShape: s.pedShape, pedSize: s.pedSize,
    pedMargin: s.pedMargin, pedW: s.pedW, pedD: s.pedD, pedH: s.pedH, pedMat: s.pedMat, seed: s.seed, swaps: { ...s.swaps },
  };
}

/** Neuer Startwert für die Flecken */
export const nextSeed = (seed: number) => (seed * 7 + 13) % 9973;
