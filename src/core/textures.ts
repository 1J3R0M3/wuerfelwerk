/*
 * Eigene Pixel-Texturen im Stil von Minecraft. Die echten Texturen gehören Mojang und dürfen nicht mitgeliefert
 * werden; diese hier entstehen beim Start aus Formeln: Fugen, Maserung, Körnung, Kanten.
 *
 * Jedes Muster ist 16 × 16 Helligkeitswerte (128 = Blockfarbe, darüber heller, darunter dunkler).
 * Gezeichnet wird Blockfarbe × Helligkeit, so passt ein Muster zu allen Farben eines Blocktyps.
 */

import { baseId } from './blockinfo';
import { hash3, noise3 } from './noise';

export const TEX = 16;

const PATTERNS = [
  'plain', 'concrete', 'wool', 'terracotta', 'stone', 'cobble', 'stoneBricks', 'bricks', 'planks', 'smoothStone',
  'sand', 'quartz', 'metal', 'glow', 'glass', 'leaves', 'hay', 'snow', 'mottled', 'grass', 'dirt', 'polished', 'log',
] as const;
export type Pattern = (typeof PATTERNS)[number];
export const PATTERN_COUNT = PATTERNS.length;
export const patternIndex = (p: Pattern) => PATTERNS.indexOf(p);

/** Welches Muster ein Block bekommt, nach Wortteilen der ID; die ersten Treffer gewinnen */
const RULES: [RegExp, Pattern][] = [
  [/_concrete_powder$/, 'sand'],
  [/_concrete$/, 'concrete'],
  [/_wool$|_carpet$/, 'wool'],
  [/terracotta/, 'terracotta'],
  [/(stone|deepslate|blackstone|mud|end_stone|nether|quartz)_bricks$|_tiles$|^chiseled_/, 'stoneBricks'],
  [/bricks?$/, 'bricks'],
  [/cobble/, 'cobble'],
  [/planks$|bookshelf|barrel|crafting_table|chest$|_door$/, 'planks'],
  [/_log$|_wood$|_stem$|_hyphae$/, 'log'],
  [/^smooth_stone/, 'smoothStone'],
  [/^polished_|_polished/, 'polished'],
  [/quartz|purpur|calcite|^smooth_|bone_block/, 'quartz'],
  [/sand|gravel/, 'sand'],
  [/^(gold|iron|diamond|emerald|lapis|redstone|copper|netherite|coal|raw_\w+|exposed_copper|weathered_copper|oxidized_copper)(_block)?$|^(cut_)?copper/, 'metal'],
  [/glowstone|sea_lantern|shroomlight|froglight|lantern/, 'glow'],
  [/glass|ice$/, 'glass'],
  [/leaves|moss|vine|azalea/, 'leaves'],
  [/hay_block|target/, 'hay'],
  [/snow|powder_snow|white_wool/, 'snow'],
  [/prismarine|obsidian|blackstone|netherrack|deepslate|basalt|tuff|magma|amethyst|sculk|crying/, 'mottled'],
  [/grass_block|mycelium|podzol/, 'grass'],
  [/dirt|mud$|clay|farmland|soul/, 'dirt'],
  [/stone|andesite|diorite|granite|dripstone/, 'stone'],
];

const cache = new Map<string, number>();
/** Musternummer für einen Block, auch für unbekannte Blöcke */
export function blockPattern(id: string): number {
  const b = baseId(id).replace(/^minecraft:/, '');
  let p = cache.get(b);
  if (p === undefined) {
    const hit = RULES.find(([re]) => re.test(b));
    p = patternIndex(hit ? hit[1] : 'plain');
    cache.set(b, p);
  }
  return p;
}

/* ---------- Muster zeichnen ---------- */

const n2 = (x: number, y: number, seed: number) => hash3(x, y, 0, seed) * 2 - 1;
const smooth = (x: number, y: number, f: number, seed: number) => noise3(x * f, y * f, 0.5, seed) * 2 - 1;
/** Abstand zu einer Kante des 16er-Feldes (0 am Rand) */
const edge = (x: number, y: number) => Math.min(x, y, TEX - 1 - x, TEX - 1 - y);

type Fn = (x: number, y: number) => number;

const DRAW: Record<Pattern, Fn> = {
  plain: (x, y) => 1 + 0.03 * n2(x, y, 1),
  concrete: (x, y) => 1 + 0.035 * n2(x, y, 2) + 0.02 * smooth(x, y, 0.3, 2),
  wool: (x, y) => 1 + 0.09 * n2(x, y, 3) + 0.06 * smooth(x, y, 0.45, 3) + ((x + y) % 4 === 0 ? -0.05 : 0),
  terracotta: (x, y) => 1 + 0.06 * n2(x, y, 4) + 0.05 * smooth(x, y, 0.25, 4) - (hash3(x, y, 1, 4) > 0.93 ? 0.12 : 0),
  stone: (x, y) => 1 + 0.08 * n2(x, y, 5) + 0.1 * smooth(x, y, 0.35, 5) - (hash3(x, y, 2, 5) > 0.9 ? 0.14 : 0),
  cobble: (x, y) => {
    // unregelmäßige Steine: Abstand zu verstreuten Mittelpunkten, dunkle Fugen dazwischen
    let d1 = 99, d2 = 99;
    for (let i = 0; i < 9; i++) {
      const cx = hash3(i, 0, 0, 6) * 16, cy = hash3(i, 1, 0, 6) * 16;
      for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
        const d = Math.hypot(x + 0.5 - cx - ox, y + 0.5 - cy - oy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
    }
    return (d2 - d1 < 1.2 ? 0.68 : 1.02 + 0.1 * (1 - d1 / 6)) + 0.06 * n2(x, y, 6);
  },
  stoneBricks: (x, y) => {
    // zwei Reihen großer Ziegel, versetzt, mit Fugen und hellerer Oberkante
    const row = y < 8 ? 0 : 1, yy = y % 8, xx = (x + (row ? 8 : 0)) % 16;
    if (yy === 7 || xx === 15) return 0.66 + 0.04 * n2(x, y, 7);
    const top = yy === 0 || xx === 0 ? 0.1 : 0;
    return 1 + top + 0.06 * n2(x, y, 7) + 0.05 * smooth(x, y, 0.4, 7);
  },
  bricks: (x, y) => {
    // kleine Ziegel: vier Reihen, helle Fugen
    const row = Math.floor(y / 4), yy = y % 4, xx = (x + (row % 2 ? 4 : 0)) % 8;
    if (yy === 3 || xx === 7) return 1.25 + 0.04 * n2(x, y, 8);
    return 0.94 + 0.08 * n2(x, y, 8) + 0.06 * hash3(row, Math.floor((x + (row % 2 ? 4 : 0)) / 8), 0, 8);
  },
  planks: (x, y) => {
    // vier Bretter übereinander, Fugen und Stoßkanten, Maserung längs
    const row = Math.floor(y / 4), yy = y % 4, cut = Math.floor(hash3(row, 0, 0, 9) * 16);
    if (yy === 3) return 0.7;
    if (x === cut) return 0.8;
    return 1 + 0.07 * smooth(x * 0.25, y * 2, 1, 9) + 0.04 * n2(x, y, 9) + (yy === 0 ? 0.05 : 0);
  },
  log: (x, y) => 1 + 0.12 * smooth(x * 3, y * 0.3, 1, 21) + 0.05 * n2(x, y, 21) - (x % 5 === 0 ? 0.1 : 0),
  smoothStone: (x, y) => edge(x, y) === 0 ? 0.78 : 1 + 0.025 * n2(x, y, 10),
  polished: (x, y) => {
    const e = edge(x, y);
    if (e === 0) return x === 0 || y === 0 ? 1.12 : 0.74;
    return 1 + 0.05 * n2(x, y, 22) + 0.04 * smooth(x, y, 0.3, 22);
  },
  sand: (x, y) => 1 + 0.08 * n2(x, y, 11) + 0.03 * smooth(x, y, 0.4, 11),
  quartz: (x, y) => {
    const e = edge(x, y);
    return (e === 0 ? (x === 0 || y === 0 ? 1.06 : 0.9) : 1) + 0.025 * n2(x, y, 12);
  },
  metal: (x, y) => {
    // Kante mit Licht oben links, Schatten unten rechts, glatte Fläche mit Glanzstreifen
    const e = edge(x, y);
    if (e === 0) return x === 0 || y === 0 ? 1.22 : 0.68;
    if (e === 1) return x === 1 || y === 1 ? 1.08 : 0.86;
    return 1 + ((x + y) % 11 === 0 ? 0.12 : 0) + 0.03 * n2(x, y, 13);
  },
  glow: (x, y) => 1 + 0.22 * smooth(x, y, 0.5, 14) + 0.08 * n2(x, y, 14),
  glass: (x, y) => {
    const e = edge(x, y);
    if (e === 0) return 0.82;
    return (x - y === 4 || x - y === 6 ? 1.14 : 1.04) + 0.01 * n2(x, y, 15);
  },
  leaves: (x, y) => hash3(x, y, 0, 16) > 0.86 ? 0.55 : 1 + 0.14 * n2(x, y, 16),
  hay: (x, y) => (y === 4 || y === 11 ? 0.74 : 1) + 0.1 * smooth(x * 2, y * 0.2, 1, 17) + 0.05 * n2(x, y, 17),
  snow: (x, y) => 1 + 0.025 * n2(x, y, 18),
  mottled: (x, y) => 1 + 0.14 * smooth(x, y, 0.45, 19) + 0.07 * n2(x, y, 19),
  grass: (x, y) => 1 + 0.1 * n2(x, y, 20) + 0.05 * smooth(x, y, 0.4, 20),
  dirt: (x, y) => 1 + 0.1 * n2(x, y, 23) - (hash3(x, y, 3, 23) > 0.88 ? 0.16 : 0) + (hash3(x, y, 4, 23) > 0.93 ? 0.14 : 0),
};

/** Helligkeit eines Musters als Byte (128 = 1,0), Zeile für Zeile von oben */
export function patternPixels(p: number): Uint8Array {
  const fn = DRAW[PATTERNS[p] ?? 'plain'], out = new Uint8Array(TEX * TEX);
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) out[y * TEX + x] = Math.max(0, Math.min(255, Math.round(fn(x, y) * 128)));
  return out;
}

/** Alle Muster nebeneinander: Breite TEX · PATTERN_COUNT, Höhe TEX, je Pixel ein Byte */
export function patternAtlas(): Uint8Array {
  const W = TEX * PATTERN_COUNT, out = new Uint8Array(W * TEX);
  for (let p = 0; p < PATTERN_COUNT; p++) {
    const px = patternPixels(p);
    for (let y = 0; y < TEX; y++) out.set(px.subarray(y * TEX, y * TEX + TEX), y * W + p * TEX);
  }
  return out;
}
