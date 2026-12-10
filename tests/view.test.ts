import { describe, expect, it } from 'vitest';
import { compassMarks } from '../src/render/compass';
import { DEFAULT_VIEW } from '../src/render/iso';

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
});
