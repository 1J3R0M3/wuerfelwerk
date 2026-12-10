import { describe, expect, it } from 'vitest';
import { cellKind, fmtCoord, layerDiff, layerProgress, parsePos, readLayers, rowKeys, schematicOrigin, startLayer, worldX, worldY, worldZ } from '../src/core/plan';
import { buildCommands } from '../src/core/commands';
import type { BuildResult } from '../src/core/types';

/* kleines Bauwerk 3 × 2 × 2: Ebene 0 voll Stein, Ebene 1 teils Stein, teils Gold, ein Block schwebt nicht, einer neu */
function tiny(): BuildResult {
  const W = 3, H = 2, D = 2, grid = new Uint16Array(W * H * D), pal = [null, 'stone', 'gold_block'];
  const set = (x: number, y: number, z: number, v: number) => { grid[(y * D + z) * W + x] = v; };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) set(x, 0, z, 1);
  set(0, 0, 1, 0);
  set(0, 1, 0, 1); // wie darunter
  set(1, 1, 0, 2); // anderer Block
  set(0, 1, 1, 2); // nichts darunter
  return { W, H, D, grid, pal, counts: {}, total: 0, statueH: 1, statueW: W, statueL: D, pedH: 0, ped: null, roles: [], origin: [0, 0, 0] };
}

describe('Standort lesen', () => {
  it('nimmt drei Zahlen in verschiedenen Schreibweisen', () => {
    expect(parsePos('120 64 -38')).toEqual([120, 64, -38]);
    expect(parsePos('Block: 120 64 -38 [8 0 10]')).toEqual([120, 64, -38]);
    expect(parsePos('Block: 120 64 -38')).toEqual([120, 64, -38]);
    expect(parsePos('XYZ: 120.512 / 64.00000 / -37.600')).toEqual([120, 64, -38]);
    expect(parsePos('x=120, y=64, z=−38')).toEqual([120, 64, -38]);
    expect(parsePos('120.7 64 -38.2')).toEqual([120, 64, -39]);
  });
  it('lehnt alles andere ab', () => {
    for (const t of ['', '1 2', '1 2 3 4', 'abc', '1 2 99999999999']) expect(parsePos(t)).toBeNull();
  });
});

describe('Spielkoordinaten', () => {
  it('passen zu den Befehlen: Nordwest-Ecke von Ebene 1 bei ~1 ~ ~1', () => {
    const p = [100, 64, -40] as const;
    expect([worldX([...p], 0), worldY([...p], 0), worldZ([...p], 0)]).toEqual([101, 64, -39]);
    const R = tiny(), first = buildCommands(R, false).find(c => c.includes('gold_block') && c.includes(' ~1 '))!;
    // setblock ~x ~y ~z: dieselbe Verschiebung wie worldX/worldY/worldZ
    const [, x, y, z] = first.split(' ').map(s => s === '~' ? 0 : +s.slice(1));
    expect(R.grid[(y * R.D + (z - 1)) * R.W + (x - 1)]).toBe(2);
  });
  it('setzen den Litematica-Ursprung auf die untere Nordwest-Ecke', () => {
    expect(schematicOrigin([100, 64, -40])).toEqual([101, 64, -39]);
    expect(schematicOrigin([-1, -60, -1])).toEqual([0, -60, 0]);
  });
  it('schreibt negative Zahlen mit echtem Minus', () => {
    expect(fmtCoord(-38)).toBe('−38');
    expect(fmtCoord(0)).toBe('0');
  });
});

describe('Vergleich mit der Ebene darunter', () => {
  it('erkennt gleiche, neue und schwebende Blöcke', () => {
    const R = tiny();
    expect(cellKind(R, 1, 0, 0)).toBe(1);
    expect(cellKind(R, 1, 1, 0)).toBe(2);
    expect(cellKind(R, 1, 0, 1)).toBe(3);
    expect(cellKind(R, 1, 2, 1)).toBe(0);
    expect(layerDiff(R, 1)).toEqual({ same: 1, fresh: 2, floating: 1 });
    expect(layerDiff(R, 0)).toEqual({ same: 0, fresh: 5, floating: 0 });
  });
});

describe('Abhaken', () => {
  it('Schlüssel nur für Reihen mit Blöcken, abhängig vom Inhalt', () => {
    const R = tiny(), k = rowKeys(R);
    expect(k.length).toBe(2);
    expect(k[1].every(Boolean)).toBe(true);
    const R2 = tiny();
    R2.grid[(1 * R2.D + 0) * R2.W + 2] = 1; // Reihe 0 von Ebene 1 ändert sich
    const k2 = rowKeys(R2);
    expect(k2[1][0]).not.toBe(k[1][0]);
    expect(k2[1][1]).toBe(k[1][1]);
    expect(k2[0]).toEqual(k[0]);
  });
  it('zählt den Stand einer Ebene', () => {
    const k = rowKeys(tiny())[1];
    expect(layerProgress(k, new Set())).toEqual({ rows: 2, checked: 0, complete: false });
    expect(layerProgress(k, new Set([k[0]]))).toEqual({ rows: 2, checked: 1, complete: false });
    expect(layerProgress(k, new Set(k))).toEqual({ rows: 2, checked: 2, complete: true });
    expect(layerProgress(['', ''], new Set()).complete).toBe(true);
  });
});

describe('zuletzt angesehene Ebene', () => {
  it('nimmt die gespeicherte Ebene, sonst die erste über dem Sockel', () => {
    expect(startLayer(7, 20, 2)).toBe(7);
    expect(startLayer(undefined, 20, 2)).toBe(2);
    expect(startLayer(0, 20, 2)).toBe(0);
  });
  it('bleibt im Raster, wenn das Bauwerk kleiner geworden ist', () => {
    expect(startLayer(30, 12, 2)).toBe(11);
    expect(startLayer(undefined, 1, 3)).toBe(0);
  });
  it('liest nur brauchbare Werte aus dem Speicher', () => {
    expect(readLayers({ cat: 5, cow: 0, bad: -1, half: 2.5, text: '3', huge: 1e9 })).toEqual({ cat: 5, cow: 0 });
    expect(readLayers(null)).toEqual({});
    expect(readLayers([1, 2])).toEqual({});
  });
});
