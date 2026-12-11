/* Zustand der Oberfläche, der über mehrere Teile geht: der gewählte Reiter bestimmt auch die Hauptansicht */

import { tabFromStore, type TabId } from './tabs';

/** Der gewählte Reiter bleibt nach dem Neuladen erhalten (nur Bequemlichkeit, darf fehlen) */
const KEY = 'tierstatue-reiter';

function load(): TabId {
  try {
    return tabFromStore(localStorage.getItem(KEY));
  } catch {
    return 'figuren';
  }
}

export const ui = $state({ tab: load() });

export function saveTab() {
  try { localStorage.setItem(KEY, ui.tab); } catch { /* privater Modus */ }
}
