/* Einstellungen: Standardwerte, Prüfen von gespeicherten Werten, Tierwechsel */

import { COLORS, isBlock, type ColorName } from './blocks';
import { EYES } from './eyes';
import { meshOptions } from './mesh';
import { MAX_SCALE } from './template/validate';
import type { AnimalDefaults, AnimalMemory, BuildSettings, OptionDef, Settings, Subject } from './types';
import type { FigureDef } from './types';

/** Was gerade verfügbar ist: mitgelieferte und geladene Tiere, importierte Bauwerke */
export type Registry = Record<string, Subject>;

/** Knöpfe im Reiter „Figuren“: Optionen der Vorlage, bei 3D-Modellen Achse und dünne Teile, bei Bauwerken keine */
export const subjectOptions = (def: Subject): OptionDef[] =>
  def.kind === 'animal' ? def.options : def.kind === 'mesh' ? meshOptions(def) : [];

/** Startwerte für Optionen, Fell und Augen. Bauwerke und 3D-Modelle haben kein Fell und keine Augen. */
export const subjectDefaults = (def: Subject): AnimalDefaults =>
  def.kind === 'animal' ? def.defaults
    : { opts: Object.fromEntries(subjectOptions(def).map(o => [o.key, o.default])), coat: '', eyes: 'black' };

export const STORE_KEY = 'tierstatue-v2';
/** Speicher der ersten Version: wird beim ersten Start übernommen */
export const LEGACY_STORE_KEY = 'katzenstatue-v1';

/** Standard für den größten Wert des Reglers „Größe“; eine Vorlage kann mit maxScale mehr erlauben */
export const DEFAULT_MAX_SCALE = 2.8;

export const RANGES = {
  scale: { min: 0.8, max: DEFAULT_MAX_SCALE, step: 0.1 },
  meshH: { min: 4, max: 128, step: 1 },
  head: { min: 0.8, max: 1.4, step: 0.05 },
  width: { min: 0.5, max: 1.5, step: 0.05 },
  length: { min: 0.5, max: 1.5, step: 0.05 },
  pedMargin: { min: 0, max: 8, step: 1 },
  pedW: { min: 5, max: 64, step: 1 },
  pedD: { min: 5, max: 64, step: 1 },
  pedX: { min: -30, max: 30, step: 1 },
  pedZ: { min: -30, max: 30, step: 1 },
  pedH: { min: 1, max: 4, step: 1 },
} as const;

const ENUMS = {
  family: ['concrete', 'wool', 'terracotta'],
  facing: ['N', 'E', 'S', 'W'],
  pedShape: ['rect', 'round'],
  pedSize: ['auto', 'custom'],
} as const;

/** Bereich des Reglers „Größe“ für dieses Tier. Bauwerke haben keine Größe: dort bleibt der Wert für später stehen. */
export const scaleRange = (def: Subject) =>
  ({ ...RANGES.scale, max: def.kind === 'animal' ? def.maxScale : MAX_SCALE.max });

const clampScale = (v: number, def: Subject) => {
  const r = scaleRange(def);
  return Math.min(r.max, Math.max(r.min, v));
};

export function defaultSettings(def: Subject): Settings {
  const d = subjectDefaults(def);
  return {
    animal: def.id, opts: { ...d.opts }, coat: d.coat, eyes: d.eyes,
    scale: 1.2, meshH: 24, width: 1, length: 1, family: 'concrete', head: 1.0, facing: 'N', hollow: false,
    pedestal: true, pedShape: 'rect', pedSize: 'auto', pedMargin: 1, pedW: 20, pedD: 20, pedX: 0, pedZ: 0, pedH: 1, pedMat: 'stone_bricks',
    seed: 7, slash: true, cut: false, world: true, per: {}, swaps: {}, swapBy: 'block', partSwaps: {},
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cleanSwaps = (v: unknown): Record<string, string> =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => isBlock(e[1]))) : {};
const isEye = (v: unknown): v is ColorName => EYES.some(e => e[0] === v);

/** Optionen, Fell, Augen und Größe müssen zum Tier passen (z. B. Kuh mit Größe 3,3 → Katze höchstens 2,8) */
export function validAnimalState<T extends Pick<Settings, 'opts' | 'coat' | 'eyes'> & { scale?: number }>(s: T, def: Subject): T {
  if (typeof s.scale === 'number') s.scale = clampScale(s.scale, def);
  const opts: Record<string, string> = {};
  for (const o of subjectOptions(def)) {
    const v = s.opts?.[o.key];
    opts[o.key] = o.choices.some(c => c[0] === v) ? v : o.default;
  }
  s.opts = opts;
  if (def.kind !== 'animal') return s;
  if (!Object.hasOwn(def.coats, s.coat)) s.coat = def.defaults.coat;
  if (!isEye(s.eyes)) s.eyes = def.defaults.eyes;
  return s;
}

/** Einstellungen der ersten Version: pose, tail, base und horns lagen direkt in den Einstellungen */
function migrateV1(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter(k => typeof o[k] === 'string').map(k => [k, o[k]]));
  const extra = (animal: string) => animal === 'cat' ? pick(raw, ['base']) : animal === 'cow' ? pick(raw, ['horns']) : {};
  const animal = typeof raw.animal === 'string' ? raw.animal : 'cat';
  out.opts = { ...pick(raw, ['pose', 'tail']), ...extra(animal) };
  if (isObj(raw.per)) out.per = Object.fromEntries(Object.entries(raw.per).map(([a, m]) =>
    [a, isObj(m) ? { opts: { ...pick(m, ['pose', 'tail']), ...extra(a) }, coat: m.coat, eyes: m.eyes, swaps: m.swaps } : m]));
  return out;
}

/** Macht aus beliebigen gespeicherten Daten gültige Einstellungen */
export function sanitize(raw: unknown, reg: Registry, fallback = 'cat'): Settings {
  if (isObj(raw) && !isObj(raw.opts) && ('pose' in raw || 'tail' in raw)) raw = migrateV1(raw);
  const first = Object.hasOwn(reg, fallback) ? fallback : Object.keys(reg)[0];
  const animal = isObj(raw) && typeof raw.animal === 'string' && Object.hasOwn(reg, raw.animal) ? raw.animal : first;
  const s = defaultSettings(reg[animal]);
  if (!isObj(raw)) return s;
  const out = s as unknown as Record<string, unknown>;
  if (isObj(raw.opts)) s.opts = Object.fromEntries(Object.entries(raw.opts).filter((e): e is [string, string] => typeof e[1] === 'string'));
  if (typeof raw.coat === 'string') s.coat = raw.coat;
  if (isEye(raw.eyes)) s.eyes = raw.eyes;
  for (const [k, r] of Object.entries(RANGES)) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = k === 'scale' ? clampScale(v, reg[animal]) : Math.min(r.max, Math.max(r.min, v));
  }
  for (const [k, list] of Object.entries(ENUMS)) if ((list as readonly unknown[]).includes(raw[k])) out[k] = raw[k];
  for (const k of ['hollow', 'pedestal', 'slash', 'cut', 'world'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  if (typeof raw.seed === 'number' && Number.isInteger(raw.seed)) s.seed = raw.seed;
  if (isBlock(raw.pedMat)) s.pedMat = raw.pedMat;
  s.swaps = cleanSwaps(raw.swaps);
  s.partSwaps = cleanSwaps(raw.partSwaps);
  if (raw.swapBy === 'part') s.swapBy = 'part';
  if (isObj(raw.per)) for (const [a, m] of Object.entries(raw.per)) {
    if (!Object.hasOwn(reg, a) || !isObj(m)) continue;
    const mem: AnimalMemory = {
      opts: isObj(m.opts) ? m.opts as Record<string, string> : {},
      coat: typeof m.coat === 'string' ? m.coat : '',
      eyes: (COLORS as readonly unknown[]).includes(m.eyes) ? m.eyes as ColorName : subjectDefaults(reg[a]).eyes,
      swaps: cleanSwaps(m.swaps),
      swapBy: m.swapBy === 'part' ? 'part' : 'block',
      partSwaps: cleanSwaps(m.partSwaps),
    };
    s.per[a] = validAnimalState(mem, reg[a]);
  }
  return validAnimalState(s, reg[animal]);
}

export function loadSettings(reg: Registry): Settings {
  try {
    const raw = localStorage.getItem(STORE_KEY) ?? localStorage.getItem(LEGACY_STORE_KEY);
    return sanitize(JSON.parse(raw || 'null'), reg);
  } catch {
    return sanitize(null, reg);
  }
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* privates Fenster o. Ä. */ }
}

/** Wechselt das Tier. Das bisherige Tier merkt sich Optionen, Fell, Augen und eigene Blöcke. */
export function switchAnimal(s: Settings, a: string, reg: Registry) {
  if (a === s.animal || !Object.hasOwn(reg, a)) return;
  if (s.animal) s.per[s.animal] = { opts: { ...s.opts }, coat: s.coat, eyes: s.eyes, swaps: s.swaps, swapBy: s.swapBy, partSwaps: s.partSwaps };
  s.animal = a;
  const def = reg[a], mem = s.per[a], d = subjectDefaults(def);
  // Bauwerke und 3D-Modelle haben kein Fell und keine Augen: die bisherigen Werte bleiben einfach stehen
  const base = def.kind === 'animal' ? { opts: { ...d.opts }, coat: d.coat, eyes: d.eyes } : { opts: { ...d.opts } };
  Object.assign(s, base, { swaps: {}, swapBy: 'block', partSwaps: {} }, mem ? (def.kind === 'animal' ? { ...mem, opts: { ...mem.opts } }
    : { opts: { ...mem.opts }, swaps: mem.swaps, swapBy: mem.swapBy ?? 'block', partSwaps: mem.partSwaps ?? {} }) : {});
  validAnimalState(s, def);
}

/** Nur was das Bauwerk verändert, als einfache Kopie (ohne Ansichtsoptionen) */
export function buildInput(s: Settings): BuildSettings {
  return {
    animal: s.animal, opts: { ...s.opts }, coat: s.coat, eyes: s.eyes, scale: s.scale, meshH: s.meshH, width: s.width, length: s.length, family: s.family, head: s.head,
    facing: s.facing, hollow: s.hollow, pedestal: s.pedestal, pedShape: s.pedShape, pedSize: s.pedSize,
    pedMargin: s.pedMargin, pedW: s.pedW, pedD: s.pedD, pedX: s.pedX, pedZ: s.pedZ, pedH: s.pedH, pedMat: s.pedMat, seed: s.seed, swaps: { ...s.swaps },
    swapBy: s.swapBy, partSwaps: { ...s.partSwaps },
  };
}

/** Neuer Startwert für die Flecken */
export const nextSeed = (seed: number) => (seed * 7 + 13) % 9973;

/* ---------- Figuren: Einstellungen je Figur („Preset“) ---------- */

/** Was eine Figur sich merkt: Form (Optionen, Maße) und Muster. Drehung, Sockel und Tausch gehören zum Bauen. */
export type FigurePreset = Pick<Settings, 'opts' | 'coat' | 'eyes' | 'family' | 'seed' | 'scale' | 'width' | 'length' | 'head' | 'meshH'>;

export const PRESET_KEYS = ['opts', 'coat', 'eyes', 'family', 'seed', 'scale', 'width', 'length', 'head', 'meshH'] as const;

const pickPreset = (s: FigurePreset): FigurePreset =>
  ({ opts: { ...s.opts }, coat: s.coat, eyes: s.eyes, family: s.family, seed: s.seed, scale: s.scale, width: s.width, length: s.length, head: s.head, meshH: s.meshH });

export const defaultPreset = (def: FigureDef): FigurePreset => pickPreset(defaultSettings(def));

/** Macht aus beliebigen gespeicherten Werten ein gültiges Preset für diese Figur */
export function sanitizePreset(raw: unknown, def: FigureDef): FigurePreset {
  const s = sanitize(isObj(raw) ? { ...raw, animal: def.id } : null, { [def.id]: def }, def.id);
  return pickPreset(s);
}

/** Einstellungen zum Bauen der Figur allein: nach Norden, ohne Sockel, massiv, ohne Tausch */
export function figureInput(def: FigureDef, p: FigurePreset): BuildSettings {
  return { ...buildInput(defaultSettings(def)), ...pickPreset(p), animal: def.id, facing: 'N', pedestal: false, hollow: false, swaps: {}, swapBy: 'block', partSwaps: {} };
}

/* ---------- Bauen: gewähltes Bauwerk und wie es gebaut wird ---------- */

/** Einstellungen fürs Bauen; animal ist das gewählte Bauwerk oder leer */
export function sanitizeBuild(raw: unknown, reg: Registry): Settings {
  const structures = Object.fromEntries(Object.entries(reg).filter(([, d]) => d.kind === 'structure'));
  const id = isObj(raw) && typeof raw.animal === 'string' && Object.hasOwn(structures, raw.animal) ? raw.animal : '';
  const s = sanitize(isObj(raw) ? { ...raw, animal: id || 'cat' } : null, reg, 'cat');
  // Erinnerungen nur für Bauwerke
  for (const k of Object.keys(s.per)) if (!Object.hasOwn(structures, k)) delete s.per[k];
  if (!id) s.animal = '';
  return s;
}
