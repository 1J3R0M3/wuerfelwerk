/*
 * Name und Vorschaufarbe für beliebige Blöcke, auch solche, die nicht im Katalog stehen (z. B. aus Importen).
 * Bekannte Blöcke kommen aus dem Katalog, andere werden über Wortteile im Namen geschätzt.
 */

import { BLOCKS, COLORS, colorHex, type BlockInfo, type ColorName } from './blocks';
import { hash3 } from './noise';

/** „oak_stairs[facing=north]“ → „oak_stairs“, „create:shaft[...]“ → „create:shaft“ */
export const baseId = (id: string) => {
  const i = id.indexOf('[');
  return i < 0 ? id : id.slice(0, i);
};

/** Für Befehle: Vanilla-Blöcke bekommen „minecraft:“ vorangestellt */
export const fullId = (id: string) => /^[a-z0-9_.-]+:/.test(baseId(id)) ? id : `minecraft:${id}`;

/* Farben nach Wortteilen, die ersten Treffer gewinnen. Werte sind ungefähre Texturfarben. */
const KEYWORDS: [string, string][] = [
  ['pale_oak', '#E4D9D7'], ['dark_oak', '#42291A'], ['spruce', '#735531'], ['birch', '#C0AF79'], ['jungle', '#A07351'],
  ['acacia', '#A85A32'], ['mangrove', '#763631'], ['cherry', '#E2B3AC'], ['bamboo', '#C2AD50'], ['crimson', '#653147'],
  ['warped', '#2B6863'], ['oak', '#A2834F'],
  ['cobbled_deepslate', '#4D4D51'], ['deepslate', '#505052'], ['polished_blackstone', '#2F2A31'], ['blackstone', '#2A2328'],
  ['tuff', '#6C6D66'], ['calcite', '#DFE0DC'], ['basalt', '#49494E'], ['red_nether', '#450709'], ['nether_brick', '#2D1619'],
  ['netherrack', '#612626'], ['soul', '#513E32'], ['magma', '#8E3F1F'], ['shroomlight', '#F19E44'], ['nether_wart', '#722B10'],
  ['quartz', '#EAE4DC'], ['red_sandstone', '#BA631D'], ['sandstone', '#D8CB9B'], ['red_sand', '#BE6621'], ['sand', '#DBCFA3'],
  ['dark_prismarine', '#33584B'], ['prismarine', '#639C97'], ['purpur', '#A97DA9'], ['end_stone', '#DBDE9E'],
  ['oxidized', '#52A385'], ['weathered', '#6D9F6D'], ['exposed', '#A17E68'], ['copper', '#C06C50'],
  ['packed_ice', '#8DB4FA'], ['blue_ice', '#74A8FD'], ['ice', '#91B7FD'], ['snow', '#F9FEFE'], ['powder_snow', '#F8FDFD'],
  ['grass_block', '#6FA544'], ['grass', '#6FA544'], ['fern', '#5E8E3A'], ['leaves', '#4A7A2B'], ['vine', '#4E7C2A'],
  ['moss', '#596E2D'], ['coarse_dirt', '#775537'], ['rooted_dirt', '#90674C'], ['podzol', '#5B3E1A'], ['mycelium', '#6F6265'],
  ['dirt_path', '#94793F'], ['farmland', '#6E4B2F'], ['dirt', '#866043'], ['packed_mud', '#8E6B50'], ['mud_brick', '#89684F'], ['mud', '#3C393D'],
  ['gravel', '#847F7F'], ['clay', '#A0A6B3'], ['dripstone', '#866B5C'], ['amethyst', '#8561BF'], ['sculk', '#0D1E24'],
  ['mossy', '#6F775E'], ['cracked_stone', '#767676'], ['stone_brick', '#7B7B7B'], ['smooth_stone', '#A0A0A0'],
  ['cobblestone', '#7A7A7A'], ['andesite', '#888888'], ['diorite', '#BDBCBD'], ['granite', '#956755'], ['stone', '#7D7D7D'],
  ['brick', '#976253'], ['bookshelf', '#75603A'], ['hay', '#A68B0C'], ['pumpkin', '#C67619'], ['melon', '#6F9124'],
  ['glowstone', '#AB8654'], ['sea_lantern', '#ACC8BE'], ['soul_lantern', '#4E7878'], ['lantern', '#6B5A4B'], ['torch', '#F5C254'],
  ['netherite', '#423D3F'], ['ancient_debris', '#5F4B45'], ['iron_bars', '#8B8D8E'], ['chain', '#3B3F49'], ['iron', '#DCDCDC'],
  ['gold', '#F6D03D'], ['diamond', '#62EDE4'], ['emerald', '#2AB04F'], ['lapis', '#1F4396'], ['redstone', '#AF1805'], ['coal', '#101010'],
  ['crying_obsidian', '#20093A'], ['obsidian', '#0F0A18'], ['bone', '#E1DDC9'], ['honey', '#FBB935'], ['slime', '#6FC05B'],
  ['sponge', '#C3C04A'], ['terracotta', '#985E43'], ['glass', '#C0DCE0'], ['water', '#3F76E4'], ['lava', '#CF5D14'],
  ['rail', '#7D6E58'], ['crafting_table', '#8B6A3E'], ['furnace', '#6E6E6E'], ['chest', '#A0742E'], ['barrel', '#86653A'],
  ['tnt', '#C3362A'], ['target', '#E3B7A8'], ['beacon', '#75DCD7'], ['cactus', '#5C8E2F'], ['kelp', '#5A8C35'],
];

/* Blöcke mit Farbvorsilbe: aus welcher Familie die Farbe kommt */
const COLOR_SUFFIX_FAMILY: [RegExp, 'concrete' | 'wool' | 'terracotta'][] = [
  [/_(concrete|concrete_powder|stained_glass|stained_glass_pane|glazed_terracotta|shulker_box)$/, 'concrete'],
  [/_terracotta$/, 'terracotta'],
];
const COLOR_PREFIXES = [...COLORS].sort((a, b) => b.length - a.length);

const pretty = (base: string) => {
  const [ns, name] = base.includes(':') ? base.split(':', 2) : ['', base];
  const words = name.split('_').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  return ns ? `${words} (${ns})` : words;
};

function guessHex(base: string): string {
  const name = base.includes(':') ? base.split(':')[1] : base;
  const c = COLOR_PREFIXES.find(c => name.startsWith(c + '_')) as ColorName | undefined;
  if (c) {
    const fam = COLOR_SUFFIX_FAMILY.find(([re]) => re.test(name))?.[1] ?? 'wool';
    return BLOCKS[`${c}_${fam}`]?.hex ?? colorHex(c);
  }
  if (/_(log|wood|stem|hyphae)$/.test(name) && !name.startsWith('stripped_')) {
    if (name.startsWith('birch')) return '#D8D7D2';
    const kw = KEYWORDS.find(([k]) => name.includes(k));
    if (kw) return darken(kw[1], 0.62);
  }
  const kw = KEYWORDS.find(([k]) => name.includes(k));
  if (kw) return kw[1];
  // unbekannt: gedeckte Farbe, aber für denselben Namen immer gleich
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) | 0;
  const v = (n: number) => Math.round(80 + 110 * hash3(h, n, 3, 5)).toString(16).padStart(2, '0');
  return `#${v(0)}${v(1)}${v(2)}`;
}

function darken(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16), ch = (s: number) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

const cache = new Map<string, BlockInfo>();

/** Name und Farbe eines Blocks (mit oder ohne Zustand in eckigen Klammern) */
export function blockInfo(id: string): BlockInfo {
  let info = cache.get(id);
  if (info) return info;
  const base = baseId(id), known = Object.hasOwn(BLOCKS, base) ? BLOCKS[base] : null;
  info = known ?? { de: pretty(base), hex: guessHex(base) };
  cache.set(id, info);
  return info;
}
