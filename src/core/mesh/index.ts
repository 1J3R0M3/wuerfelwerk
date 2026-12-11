/* 3D-Modelle: Einstellmöglichkeiten und Standardblock */

import { BLOCKS, blockId, COLORS, type Family } from '../blocks';
import type { MeshDef, OptionDef } from '../types';
import type { MeshGroup } from './parse';

export { MESH_EXTENSIONS, MeshError, parseMesh, type MeshFormat, type MeshGroup, type MeshUp, type ParsedMesh } from './parse';
export { parse3MF, parseModelFile, parseZipModels, type Progress } from './archive';
export { MESH_LIMITS, voxelizeMesh } from './voxelize';

export const MESH_FORMAT_LABEL = { stl: 'STL', obj: 'OBJ', '3mf': '3MF', zip: 'ZIP' } as const;

/** Name der einzigen Blockart in „Materialien“ */
export const MESH_ROLE = 'Figur';
/** Standardblock: hell genug, dass die Form in der Vorschau gut zu sehen ist, und sieht nach Statue aus */
export const MESH_BLOCK = 'smooth_stone';

/** Block für einen Teil des Modells: bei Farbe aus der Datei der ähnlichste der gewählten Blockfamilie */
export function meshGroupBlock(g: MeshGroup, family: Family): string {
  if (!g.rgb) return MESH_BLOCK;
  let best = blockId('white', family), d = Infinity;
  for (const c of COLORS) {
    const id = blockId(c, family), n = parseInt(BLOCKS[id].hex.slice(1), 16);
    const dr = g.rgb[0] - ((n >> 16) & 255), dg = g.rgb[1] - ((n >> 8) & 255), db = g.rgb[2] - (n & 255);
    // grob an die Helligkeitsempfindung angepasst
    const e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (e < d) { d = e; best = id; }
  }
  return best;
}

/** Knöpfe im Reiter „Figuren“ (unter „Erweitert“). Sie verhalten sich wie die Optionen einer Tiervorlage und werden je Modell gemerkt. */
export const meshOptions = (def: Pick<MeshDef, 'up'>): OptionDef[] => [
  {
    key: 'up', label: 'Oben ist', default: def.up,
    choices: [['z', 'Z (3D-Druck)'], ['y', 'Y (Blender, Spiele)'], ['x', 'X']],
    hint: 'Liegt die Figur auf der Seite, hier eine andere Achse wählen.',
  },
  {
    key: 'thin', label: 'Dünne Teile', default: 'keep',
    choices: [['keep', 'Erhalten'], ['drop', 'Weglassen']],
    hint: '„Erhalten“ baut auch Teile, die dünner als ein Block sind. Die Figur wird dafür etwas fülliger.',
  },
];
