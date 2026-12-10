/*
 * Maustasten der Editor-Ansicht, wie in Voxel-Editoren: die Ansicht lässt sich mit jedem Werkzeug drehen.
 * Linke Taste: Werkzeug (auf leerer Fläche auch drehen), rechte Taste: drehen, mittlere Taste oder Umschalt + rechts: verschieben.
 * Vorher verschob die rechte Taste nur. Bei einem neuen Bauwerk füllt die Baufläche das Bild, dort setzte
 * jedes Ziehen mit links Blöcke, und Drehen ging gar nicht.
 */

export type ViewDrag = 'orbit' | 'pan';

/** Was ein Ziehen mit dieser Taste an der Ansicht macht; null: die Taste gehört dem Werkzeug */
export function viewDrag(button: number, shift: boolean): ViewDrag | null {
  if (button === 1) return 'pan';
  if (button === 2) return shift ? 'pan' : 'orbit';
  return null;
}
