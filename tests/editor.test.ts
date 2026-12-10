/* Werkstatt: Werte schreiben (auch Formeln), Teile verschieben, Anfasser, Rückgängig, neue und kopierte Vorlagen */
import { describe, expect, it } from 'vitest';
import { viewDrag } from '../src/core/editor/mouse';
import {
  changeShape, clone, copyTemplate, evalEnv, evalPart, flipPart, freeId, movePart, newPart, partCenter, pretty, setNum, shiftNum,
  starterTemplate, tidy, SHAPES,
} from '../src/core/editor/doc';
import { dragPartHandle, dragSpotHandle, partHandles } from '../src/core/editor/handles';
import { History } from '../src/core/editor/history';
import { loadTemplate } from '../src/core/template';
import { BUILTIN } from '../src/core/animals';
import { buildStatue } from '../src/core/voxelize';
import { buildInput, defaultSettings } from '../src/core/settings';
import type { PartJSON } from '../src/core/template/format';

describe('Werte schreiben', () => {
  it('Zahlen werden verschoben und gerundet', () => {
    expect(shiftNum(1.2, 0.33, 0.05)).toBe(1.55);
    expect(shiftNum(-0.4, 0.4)).toBe(0);
  });

  it('Formeln behalten ihren Aufbau und bekommen eine Verschiebung', () => {
    expect(shiftNum('headCy + 1.5*hs', 0.3)).toBe('headCy + 1.5*hs + 0.3');
    expect(shiftNum('headCy + 1.5*hs + 0.3', -0.3)).toBe('headCy + 1.5*hs');
    expect(shiftNum('neckY - 2', 0.5)).toBe('neckY - 1.5');
    expect(shiftNum('2*hs - 2', 3)).toBe('2*hs + 1');
    // keine Verschiebung erkennen, wo keine ist
    expect(shiftNum('a*-2', 1)).toBe('a*-2 + 1');
    expect(shiftNum('max(a, 2)', 1)).toBe('max(a, 2) + 1');
    // Formel ohne Namen ist eine Zahl
    expect(shiftNum('1 + 2', 1)).toBe(4);
  });

  it('Faktor-Formeln behalten ihren Faktor-Aufbau', () => {
    expect(setNum('1.25*hs', 1.4, { hs: 1 })).toBe('1.4*hs');
    expect(setNum('2*hs', 3, { hs: 1.5 })).toBe('2*hs');
    expect(setNum('neckY + 1', 5, { neckY: 3 })).toBe('neckY + 2');
    expect(setNum(2, 2.345, {}, 0.05)).toBe(2.35);
  });
});

describe('Teile', () => {
  const env = { hs: 1, step: 1 / 1.2 };

  it('jede neue Form ergibt eine gültige, baubare Vorlage', () => {
    for (const s of SHAPES) {
      const t = starterTemplate('test-form');
      t.parts.unshift(newPart(s.kind, [0, 3, -2]));
      const r = loadTemplate(t);
      expect(r.ok, r.ok ? '' : r.errors.join('\n')).toBe(true);
    }
  });

  it('verschieben, spiegeln, Form wechseln', () => {
    const p = newPart('tube', [1, 3, 0], 'leg');
    movePart(p, [0.5, 0, -1]);
    expect(p.shape === 'tube' && p.points).toEqual([[1.5, 4.2, -1], [1.5, 1.8, -1]]);
    flipPart(p);
    expect(p.shape === 'tube' && p.points[0][0]).toBe(-1.5);

    const e: PartJSON = { zone: 'head', shape: 'ellipsoid', center: [0, '2*hs', 0], radius: [1, 1, 1], mirror: true };
    const s = changeShape(e, 'superellipsoid', evalPart(e, env));
    expect(s).toMatchObject({ shape: 'superellipsoid', center: [0, '2*hs', 0], power: 3, mirror: true, zone: 'head' });
    const t = changeShape(e, 'pyramid', evalPart(e, env));
    expect(t.shape).toBe('pyramid');
    expect(partCenter(evalPart(t, env)!)[1]).toBeGreaterThan(2);
  });

  it('rechnet Formeln mit den Werten der gewählten Variante aus', () => {
    const cat = BUILTIN.cat.source, sit = evalEnv(cat, { pose: 'sit', tail: 'wrap', base: 'flat' }, 1, 1 / 1.2);
    const lie = evalEnv(cat, { pose: 'lie', tail: 'wrap', base: 'flat' }, 1, 1 / 1.2);
    expect(sit.neckY).toBe(8.4);
    expect(lie.neckY).toBe(4.2);
    expect(sit.headCy).toBeCloseTo(10.6);
    const head = cat.parts.find(p => p.zone === 'head')!;
    expect(evalPart(head, sit)).toMatchObject({ shape: 'ellipsoid', c: [0, expect.closeTo(10.6), -1.4] });
    expect(evalPart({ ...head, center: [0, 'gibtsnicht', 0] } as PartJSON, sit)).toBeNull();
  });
});

describe('Anfasser', () => {
  const env = { hs: 1, step: 1 };

  it('Kugel: Radius in jeder Richtung, abgeflachte Unterseite zählt mit', () => {
    const p: PartJSON = { zone: 'body', shape: 'ellipsoid', center: [0, 3, 0], radius: [2, 2, 2], flatBottom: 0.5 };
    const n = evalPart(p, env)!;
    const h = partHandles(n);
    expect(h).toHaveLength(6);
    expect(h.find(x => x.id === '-r1')!.pos[1]).toBe(0); // 3 − 2 / 0,5 liegt unter dem Boden
    const a = clone(p);
    dragPartHandle(a, n, 'r0', [0.5, 0, 0], env, 0.05);
    expect(a.shape === 'ellipsoid' && a.radius[0]).toBe(2.5);
    const b = clone(p);
    dragPartHandle(b, n, '-r1', [0, -1, 0], env, 0.05);
    expect(b.shape === 'ellipsoid' && b.radius[1]).toBe(2.5);
    const c = clone(p);
    dragPartHandle(c, n, 'r2', [0, 0, -5], env, 0.05);
    expect(c.shape === 'ellipsoid' && c.radius[2]).toBe(0.1); // nie kleiner als 0,1
  });

  it('Röhre: Punkte; Pyramide: Spitze kippt und wird höher', () => {
    const t = newPart('tube', [0, 3, 0]), nt = evalPart(t, env)!;
    expect(partHandles(nt).map(h => h.id)).toEqual(['p0', 'p1']);
    dragPartHandle(t, nt, 'p1', [1, 0, 0], env, 0.05);
    expect(t.shape === 'tube' && t.points[1]).toEqual([1, 1.8, 0]);

    const cat = BUILTIN.cat.source, ear = clone(cat.parts.find(p => p.shape === 'pyramid')!);
    const ce = evalEnv(cat, BUILTIN.cat.defaults.opts, 1, 1), ne = evalPart(ear, ce)!;
    dragPartHandle(ear, ne, 'tip', [0.2, 1, 0], ce, 0.05);
    expect(ear).toMatchObject({ height: '3.7*hs', tilt: '0.55*hs' });
  });

  it('Augen: Breite und Höhe', () => {
    const s = { x: 1, y: 5, rx: 0.3, ry: 0.3 };
    dragSpotHandle(s, { ...s, mirror: false }, 'srx', [0.2, 0, 0], env, 0.05);
    dragSpotHandle(s, { ...s, rx: 0.3, mirror: false }, 'sry', [0, -1, 0], env, 0.05);
    expect(s).toMatchObject({ rx: 0.5, ry: 0.05 });
  });
});

describe('Rückgängig', () => {
  it('merkt Stände, verwirft die Zukunft bei neuer Änderung', () => {
    const h = new History('a');
    expect(h.push('a')).toBe(false);
    h.push('b');
    h.push('c');
    expect(h.undo()).toBe('b');
    expect(h.undo()).toBe('a');
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBe('b');
    h.push('x');
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe('b');
  });

  it('hat eine Obergrenze', () => {
    const h = new History('0', 3);
    for (let i = 1; i <= 10; i++) h.push(String(i));
    let n = 0;
    while (h.undo() !== null) n++;
    expect(n).toBe(3);
  });
});

describe('Vorlagen', () => {
  it('Startfigur lädt und baut', () => {
    const r = loadTemplate(starterTemplate('meine-figur'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const R = buildStatue(r.def, buildInput(defaultSettings(r.def)));
    expect(R.total).toBeGreaterThan(50);
    expect(R.roles.map(x => x[0])).toContain('Augen');
  });

  it('Kopie der Katze baut genau wie das Original', () => {
    const c = copyTemplate(BUILTIN.cat.source, 'cat-eigen', 'Katze (Kopie)');
    expect(c.author).toBeUndefined();
    const r = loadTemplate(JSON.parse(pretty(tidy(c))));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = buildStatue(BUILTIN.cat, buildInput(defaultSettings(BUILTIN.cat)));
    const b = buildStatue(r.def, buildInput(defaultSettings(r.def)));
    expect(Array.from(b.grid)).toEqual(Array.from(a.grid));
  });

  it('Ursprung des Modells liegt im Raster', () => {
    const def = BUILTIN.cow, R = buildStatue(def, { ...buildInput(defaultSettings(def)), pedestal: false });
    // Modell x = 0 ist die Mittelachse: Ursprung in der Mitte der Breite
    expect(R.origin[0]).toBe((R.W - 1) / 2);
    expect(R.origin[1]).toBe(0);
  });

  it('freie ids und kompaktes JSON', () => {
    const taken = new Set(['katze', 'katze-2']);
    expect(freeId('Katze', id => taken.has(id))).toBe('katze-3');
    expect(freeId('Größe Ü!', () => false)).toBe('grosse-u');
    expect(freeId('9', () => false)).toBe('figur');
    expect(pretty({ a: [1, 2, 3], b: [['x', 'y']] })).toBe('{\n  "a": [1, 2, 3],\n  "b": [\n    ["x", "y"]\n  ]\n}');
  });
});

describe('Maustasten der Editor-Ansicht', () => {
  it('rechte Taste dreht immer, auch mit einem Block-Werkzeug', () => {
    expect(viewDrag(2, false)).toBe('orbit');
  });
  it('mittlere Taste und Umschalt + rechts verschieben', () => {
    expect(viewDrag(1, false)).toBe('pan');
    expect(viewDrag(1, true)).toBe('pan');
    expect(viewDrag(2, true)).toBe('pan');
  });
  it('linke Taste gehört dem Werkzeug', () => {
    expect(viewDrag(0, false)).toBeNull();
    expect(viewDrag(0, true)).toBeNull();
  });
});
