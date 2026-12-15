/*
 * Kompass für die 3D-Ansicht: wo Norden, Osten, Süden und Westen gerade auf dem Bildschirm liegen.
 * Gleiche Kamera wie scene3d.ts und iso.ts: Blickwinkel yaw um die Hochachse, yaw = 0 schaut von Norden
 * nach Süden (dann liegt Osten links, wie im Spiel). Norden ist −z, Osten +x.
 */

export type Dir = 'N' | 'E' | 'S' | 'W';

/** Beschriftung auf Deutsch: Osten heißt O */
export const DIR_LABEL: Record<Dir, string> = { N: 'N', E: 'O', S: 'S', W: 'W' };
export const DIR_NAME: Record<Dir, string> = { N: 'Norden', E: 'Osten', S: 'Süden', W: 'Westen' };

const VEC: Record<Dir, [x: number, z: number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

export interface CompassMark { dir: Dir; label: string; x: number; y: number }

/**
 * Lage der vier Himmelsrichtungen auf einer Scheibe mit Radius 1, x nach rechts, y nach unten.
 * Die Scheibe liegt wie der Boden: von schräg oben gesehen wird sie flacher (pitch), aber nie zu einem Strich.
 */
export function compassMarks(yaw: number, pitch = Math.PI / 2): CompassMark[] {
  const right = [-Math.cos(yaw), Math.sin(yaw)], away = [Math.sin(yaw), Math.cos(yaw)];
  const flat = Math.max(0.6, Math.min(1, Math.sin(pitch)));
  return (Object.keys(VEC) as Dir[]).map(dir => {
    const [x, z] = VEC[dir];
    // auf ganze Tausendstel runden: kein −0 und kein 6e-17 in der Ausgabe
    const r = (v: number) => Math.round(v * 1000) / 1000 + 0;
    return { dir, label: DIR_LABEL[dir], x: r(x * right[0] + z * right[1]), y: r(-(x * away[0] + z * away[1]) * flat) };
  });
}
