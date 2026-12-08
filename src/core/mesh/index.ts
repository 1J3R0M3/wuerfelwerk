/* 3D-Modelle: Einstellmöglichkeiten und Standardblock */

import type { MeshDef, OptionDef } from '../types';

export { MESH_EXTENSIONS, MeshError, parseMesh, type MeshFormat, type MeshUp, type ParsedMesh } from './parse';
export { MESH_LIMITS, voxelizeMesh } from './voxelize';

export const MESH_FORMAT_LABEL = { stl: 'STL', obj: 'OBJ' } as const;

/** Name der einzigen Blockart in „Blöcke selbst wählen“ */
export const MESH_ROLE = 'Figur';
/** Standardblock: hell genug, dass die Form in der Vorschau gut zu sehen ist, und sieht nach Statue aus */
export const MESH_BLOCK = 'smooth_stone';

/** Knöpfe im Reiter „Figur“. Sie verhalten sich wie die Optionen einer Tiervorlage und werden je Modell gemerkt. */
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
