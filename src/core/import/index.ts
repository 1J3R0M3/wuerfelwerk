/* Bauwerk-Dateien erkennen und einlesen: .schem, .litematic, .nbt, .vox */

import { gunzip, isGzip } from '../gzip';
import { NbtError, readNBT } from '../nbt';
import { ImportError, isCompound, type Imported } from './common';
import { looksLikeLitematic, parseLitematic } from './litematic';
import { looksLikeSchem, parseSchem } from './schem';
import { looksLikeStructure, parseStructure } from './structure';
import { looksLikeVox, parseVox } from './vox';

export type ImportResult = { ok: true; imported: Imported } | { ok: false; errors: string[] };

/** Dateiendungen, die als Bauwerk gelesen werden */
export const IMPORT_EXTENSIONS = ['.schem', '.litematic', '.nbt', '.vox', '.schematic'];

const baseName = (file: string) => file.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'Bauwerk';

export async function importStructure(bytes: Uint8Array, fileName: string): Promise<ImportResult> {
  const name = baseName(fileName);
  try {
    if (looksLikeVox(bytes)) return { ok: true, imported: parseVox(bytes, name) };
    let raw = bytes;
    if (isGzip(bytes)) {
      try { raw = await gunzip(bytes); } catch { throw new ImportError('Die Datei ist beschädigt (gzip lässt sich nicht entpacken)'); }
    }
    const { value: root } = readNBT(raw);
    if (looksLikeLitematic(root)) return { ok: true, imported: parseLitematic(root, name) };
    if (looksLikeSchem(root)) return { ok: true, imported: parseSchem(root, name) };
    if (looksLikeStructure(root)) return { ok: true, imported: parseStructure(root, name) };
    if (root.Blocks instanceof Int8Array && 'Materials' in root)
      throw new ImportError('Das ist ein altes .schematic aus der Zeit vor Minecraft 1.13 mit Zahlen-IDs. Bitte mit WorldEdit oder Amulet als .schem speichern.');
    if (isCompound(root.Data) || isCompound(root.Level)) throw new ImportError('Das sieht nach einer Welt- oder Chunk-Datei aus, nicht nach einem Bauwerk.');
    throw new ImportError('Unbekanntes Format. Unterstützt: .schem, .litematic, .nbt (Strukturblock), .vox sowie 3D-Modelle als .stl und .obj');
  } catch (e) {
    if (e instanceof ImportError || e instanceof NbtError) return { ok: false, errors: [e.message] };
    return { ok: false, errors: [`Die Datei konnte nicht gelesen werden: ${e instanceof Error ? e.message : String(e)}`] };
  }
}

export { FORMAT_LABEL, type Imported, type ImportFormat } from './common';
