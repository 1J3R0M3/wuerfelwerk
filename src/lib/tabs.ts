/* Reiter der Einstellungen, in der Reihenfolge des Ablaufs: Figur einstellen, Bauwerk wählen, bauen */

export type TabId = 'figuren' | 'bauwerke' | 'bauen';

export const TABS: { id: TabId; title: string }[] = [
  { id: 'figuren', title: 'Figuren' }, { id: 'bauwerke', title: 'Bauwerke' }, { id: 'bauen', title: 'Bauen' },
];

/** Frühere Reiter: Figur und Aussehen gehören jetzt zu Figuren, Dateien heißt Bauwerke */
const OLD: Record<string, TabId> = { figure: 'figuren', look: 'figuren', build: 'bauen', files: 'bauwerke' };

/** Gespeicherten Reiter lesen, auch aus der Zeit vor dem Umbau; Unbekanntes wird Figuren */
export function tabFromStore(v: string | null): TabId {
  if (TABS.some(t => t.id === v)) return v as TabId;
  return (v !== null && Object.hasOwn(OLD, v)) ? OLD[v] : 'figuren';
}
