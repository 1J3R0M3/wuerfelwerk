import { describe, expect, it } from 'vitest';
import { compassMarks } from '../src/render/compass';
import { DEFAULT_VIEW, MIN_FRAME, blockScale, viewFrame } from '../src/render/iso';
import { figToGrid } from '../src/core/brush';
import type { BuildResult, Facing } from '../src/core/types';

const at = (yaw: number, pitch?: number) => Object.fromEntries(compassMarks(yaw, pitch).map(m => [m.dir, [m.x, m.y]]));

describe('Kompass der 3D-Ansicht', () => {
  it('von Norden gesehen: Norden vorne, Osten links wie im Spiel', () => {
    const m = at(0);
    expect(m.N).toEqual([0, 1]);
    expect(m.S).toEqual([0, -1]);
    expect(m.E).toEqual([-1, 0]);
    expect(m.W).toEqual([1, 0]);
  });
  it('von Süden gesehen: Norden hinten, Osten rechts', () => {
    const m = at(Math.PI);
    expect(m.N).toEqual([0, -1]);
    expect(m.E).toEqual([1, 0]);
  });
  it('Osten heißt O', () => {
    expect(compassMarks(0).map(m => m.label)).toEqual(['N', 'O', 'S', 'W']);
  });
  it('von schräg oben wird die Scheibe flacher, aber nie zum Strich', () => {
    expect(at(0, 0.5).N[1]).toBeCloseTo(Math.max(0.6, Math.sin(0.5)), 3);
    expect(at(0, 0.05).N[1]).toBeCloseTo(0.6, 3);
    expect(at(0, Math.PI / 2).N[1]).toBe(1);
  });
  it('Startansicht schaut von Nordosten: Norden vorne rechts', () => {
    const m = at(DEFAULT_VIEW.yaw);
    expect(m.N[0]).toBeGreaterThan(0);
    expect(m.N[1]).toBeGreaterThan(0);
  });
  it.each<[Facing, number[]]>([['N', [0, 1]], ['E', [-1, 0]], ['S', [0, -1]], ['W', [1, 0]]])(
    'Blickrichtung %s: die Nadel zeigt dorthin, wo die Nase der Figur landet', (facing, screen) => {
      // Nase eine Einheit vor der Figur (−z); von Norden gesehen liegt +x links und −z vorne (unten im Bild)
      const [x, , z] = figToGrid({ origin: [0, 0, 0] } as unknown as BuildResult, facing, [0, 0, -1]);
      expect([-x + 0, -z + 0]).toEqual(screen);
      expect(at(0)[facing]).toEqual(screen);
    });
});

/** Raster W × H × D mit n gesetzten Blöcken */
function grid(W: number, H: number, D: number, n: number): BuildResult {
  const g = new Uint16Array(W * H * D);
  g.fill(1, 0, n);
  return { W, H, D, grid: g, pal: [null, 'stone'], counts: {}, total: n, statueH: H, statueW: W, statueL: D, pedH: 0, ped: null, roles: [], origin: [0, 0, 0] };
}

describe('Bildausschnitt und Zoom', () => {
  it('leeres eigenes Bauwerk: Ausschnitt nach dem Ergebnis, nicht nach dem leeren 1 × 1 × 1-Raster', () => {
    const base = grid(1, 1, 1, 0), R = grid(6, 3, 4, 5);
    expect(viewFrame(base, R)).toBe(R);
  });
  it('mit Blöcken im gebauten Raster: Ausschnitt bleibt beim Raster, damit nichts springt', () => {
    const base = grid(10, 12, 9, 200), R = grid(11, 12, 9, 201);
    expect(viewFrame(base, R)).toBe(base);
    expect(viewFrame(undefined, R)).toBe(R);
  });
  it('winzige Bauwerke werden nicht riesig vergrößert, Zoom wirkt gleichmäßig', () => {
    const one = blockScale(500, 400, 1, 1, 1, 1), small = blockScale(500, 400, 3, 2, 1, 1);
    expect(one).toBe(small);
    expect(one).toBeCloseTo(400 * 0.47 / (0.5 * MIN_FRAME), 6);
    expect(blockScale(500, 400, 1, 1, 1, 0.5)).toBeCloseTo(one / 2, 6);
    // größere Bauwerke wie bisher
    expect(blockScale(500, 400, 11, 18, 17, 1)).toBeCloseTo(400 * 0.47 / (0.5 * Math.hypot(11, 18, 17)), 6);
  });
});
