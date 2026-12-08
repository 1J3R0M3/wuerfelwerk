/* Eigene Block-Palette: im Browser gespeichert, für alle Figuren gleich */
import { addToList, cleanPalette, DEFAULT_PALETTE, moveInList, removeFromList, stepInList, toggleInList } from '../core/palette';

const KEY = 'tierstatue-palette';
/** Datentyp beim Ziehen von Kacheln (Blockauswahl → Palette, innerhalb der Palette) */
export const DRAG_TYPE = 'application/x-wuerfelwerk-block';

function load(): string[] {
  try {
    return cleanPalette(JSON.parse(localStorage.getItem(KEY) || 'null')) ?? [...DEFAULT_PALETTE];
  } catch {
    return [...DEFAULT_PALETTE];
  }
}

export const palette = $state({ ids: load() });

function set(ids: string[]) {
  palette.ids = ids;
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* voll oder privates Fenster */ }
}

export const inPalette = (id: string) => palette.ids.includes(id);
export const addToPalette = (ids: string[]) => set(addToList(palette.ids, ids));
export const removeFromPalette = (id: string) => set(removeFromList(palette.ids, id));
export const togglePalette = (id: string) => set(toggleInList(palette.ids, id));
export const moveInPalette = (id: string, to: number) => set(moveInList(palette.ids, id, to));
export const clearPalette = () => set([]);
export const resetPalette = () => set([...DEFAULT_PALETTE]);
export const stepPalette = (cur: string, d: 1 | -1) => stepInList(palette.ids, cur, d);
