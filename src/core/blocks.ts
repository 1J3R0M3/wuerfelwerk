/* Blockkatalog: alle Blöcke mit deutschem Namen und ungefährer Farbe */

export const COLORS = ['white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow',
  'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'] as const;
export type ColorName = (typeof COLORS)[number];

export type Family = 'concrete' | 'wool' | 'terracotta';

/* Adjektiv in männlicher und weiblicher Form: „Weißer Beton“, „Weiße Wolle“ */
const ADJ: Record<ColorName, [string, string]> = {
  white: ['Weißer', 'Weiße'], light_gray: ['Hellgrauer', 'Hellgraue'], gray: ['Grauer', 'Graue'], black: ['Schwarzer', 'Schwarze'],
  brown: ['Brauner', 'Braune'], red: ['Roter', 'Rote'], orange: ['Oranger', 'Orange'], yellow: ['Gelber', 'Gelbe'],
  lime: ['Hellgrüner', 'Hellgrüne'], green: ['Grüner', 'Grüne'], cyan: ['Türkiser', 'Türkise'], light_blue: ['Hellblauer', 'Hellblaue'],
  blue: ['Blauer', 'Blaue'], purple: ['Violetter', 'Violette'], magenta: ['Magenta', 'Magenta'], pink: ['Rosa', 'Rosa'],
};

export const FAMILIES: Record<Family, { noun: string; g: 0 | 1; label: string }> = {
  concrete: { noun: 'Beton', g: 0, label: 'Beton' },
  wool: { noun: 'Wolle', g: 1, label: 'Wolle' },
  terracotta: { noun: 'Keramik', g: 1, label: 'Keramik' },
};

const HEX: Record<Family, Record<ColorName, string>> = {
  concrete: { white: '#CFD5D6', light_gray: '#7D7D73', gray: '#373A3E', black: '#080A0F', brown: '#603C20', red: '#8E2121', orange: '#E06101', yellow: '#F1AF15',
    lime: '#5EA918', green: '#495B24', cyan: '#157788', light_blue: '#2489C7', blue: '#2D2F8F', purple: '#64209C', magenta: '#A9309F', pink: '#D5658F' },
  wool: { white: '#E9ECEC', light_gray: '#8E8E86', gray: '#3E4447', black: '#141519', brown: '#724728', red: '#A12722', orange: '#F07613', yellow: '#F8C527',
    lime: '#70B919', green: '#546D1B', cyan: '#158991', light_blue: '#3AAFD9', blue: '#35399D', purple: '#792AAC', magenta: '#BD44B3', pink: '#ED8DAC' },
  terracotta: { white: '#D1B2A1', light_gray: '#876A61', gray: '#392A23', black: '#251610', brown: '#4D3323', red: '#8F3D2E', orange: '#A15325', yellow: '#BA8523',
    lime: '#677534', green: '#4C532A', cyan: '#575B5B', light_blue: '#716C89', blue: '#4A3B5B', purple: '#764656', magenta: '#95576C', pink: '#A14E4E' },
};

/* Weitere Blöcke für Sockel und eigene Auswahl, nach Gruppen */
const EXTRA: Record<string, Record<string, [de: string, hex: string]>> = {
  'Stein & Ziegel': {
    stone: ['Stein', '#7D7D7D'], cobblestone: ['Bruchstein', '#7A7A7A'], stone_bricks: ['Steinziegel', '#7B7B7B'], mossy_stone_bricks: ['Bemooste Steinziegel', '#6F775E'],
    smooth_stone: ['Glatter Stein', '#A0A0A0'], andesite: ['Andesit', '#888888'], polished_andesite: ['Polierter Andesit', '#848685'], diorite: ['Diorit', '#BDBCBD'],
    polished_diorite: ['Polierter Diorit', '#C0C1C2'], granite: ['Granit', '#956755'], polished_granite: ['Polierter Granit', '#9A6A59'], deepslate_bricks: ['Tiefenschieferziegel', '#464646'],
    blackstone: ['Schwarzstein', '#2A2328'], polished_blackstone_bricks: ['Polierte Schwarzsteinziegel', '#2F2A31'], bricks: ['Ziegelsteine', '#976253'],
    mud_bricks: ['Schlammziegel', '#89684F'], packed_mud: ['Festgestampfter Schlamm', '#8E6B50'], end_stone: ['Endstein', '#DBDE9E'], netherrack: ['Netherrack', '#612626'], obsidian: ['Obsidian', '#0F0A18'],
  },
  'Sand, Quarz & Schnee': {
    sandstone: ['Sandstein', '#D8CB9B'], smooth_sandstone: ['Glatter Sandstein', '#DCD09F'], red_sandstone: ['Roter Sandstein', '#BA631D'],
    quartz_block: ['Quarzblock', '#EAE4DC'], smooth_quartz: ['Glatter Quarzblock', '#ECE6DF'], snow_block: ['Schneeblock', '#F9FEFE'], clay: ['Ton', '#A0A6B3'], terracotta: ['Keramik', '#985E43'],
  },
  'Holz & Natur': {
    oak_planks: ['Eichenholzbretter', '#A2834F'], spruce_planks: ['Fichtenholzbretter', '#735531'], birch_planks: ['Birkenholzbretter', '#C0AF79'],
    dark_oak_planks: ['Schwarzeichenholzbretter', '#42291A'], hay_block: ['Strohballen', '#A68B0C'], moss_block: ['Moosblock', '#596E2D'],
  },
  'Edle Blöcke': {
    gold_block: ['Goldblock', '#F6D03D'], iron_block: ['Eisenblock', '#DCDCDC'], copper_block: ['Kupferblock', '#C06C50'], diamond_block: ['Diamantblock', '#62EDE4'],
    emerald_block: ['Smaragdblock', '#2AB04F'], lapis_block: ['Lapislazuliblock', '#1F4396'], redstone_block: ['Redstone-Block', '#AF1805'], coal_block: ['Kohleblock', '#101010'],
  },
  'Leuchtend & Besonders': {
    glowstone: ['Leuchtstein', '#AB8654'], sea_lantern: ['Seelaterne', '#ACC8BE'], prismarine: ['Prismarin', '#639C97'], purpur_block: ['Purpurblock', '#A97DA9'],
  },
};

export interface BlockInfo { de: string; hex: string }

/** Alle bekannten Blöcke nach Minecraft-ID (ohne „minecraft:“) */
export const BLOCKS: Record<string, BlockInfo> = {};
for (const f of Object.keys(FAMILIES) as Family[])
  for (const c of COLORS) BLOCKS[`${c}_${f}`] = { de: `${ADJ[c][FAMILIES[f].g]} ${FAMILIES[f].noun}`, hex: HEX[f][c] };
for (const list of Object.values(EXTRA)) for (const [id, [de, hex]] of Object.entries(list)) BLOCKS[id] = { de, hex };

export interface CatalogGroup { label: string; ids: string[] }

/** Katalog für Auswahllisten, in Gruppen */
export const CATALOG: CatalogGroup[] = [
  ...(Object.keys(FAMILIES) as Family[]).map(f => ({ label: FAMILIES[f].label, ids: COLORS.map(c => `${c}_${f}`) })),
  ...Object.entries(EXTRA).map(([label, list]) => ({ label, ids: Object.keys(list) })),
];

/** Flachland: Gras, Erde, Grundgestein */
export const GROUND = { grass: '#6FA544', dirt: '#866043', bedrock: '#575757' } as const;

export const isBlock = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(BLOCKS, id);
export const blockId = (c: ColorName, f: Family) => `${c}_${f}`;
/** Farbe einer Farbbezeichnung für Vorschaufelder (Betonfarbe) */
export const colorHex = (c: ColorName) => HEX.concrete[c];
