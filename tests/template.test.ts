import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileExpr } from '../src/core/template/expr';
import { loadTemplate } from '../src/core/template';
import { buildStatue } from '../src/core/voxelize';
import { buildInput, defaultSettings } from '../src/core/settings';
import cat from '../src/templates/cat.json';
import { BUILTIN } from '../src/core/animals';
import { optionCombos } from '../src/core/template/compile';
import { FORMAT } from '../src/core/template/format';

describe('Formeln', () => {
  const ev = (s: string, env = {}) => compileExpr(s)(env);
  it('rechnen wie JavaScript', () => {
    expect(ev('1 + 2 * 3')).toBe(7);
    expect(ev('(1 + 2) * 3')).toBe(9);
    expect(ev('-2 - -3')).toBe(1);
    expect(ev('headCy + 1.5*hs', { headCy: 10.6, hs: 1.2 })).toBe(10.6 + 1.5 * 1.2);
    expect(ev('max(0.4*hs, step*0.55)', { hs: 1, step: 1 / 0.8 })).toBe(Math.max(0.4, (1 / 0.8) * 0.55));
    expect(ev('2.9 - 0.35')).toBe(2.9 - 0.35);
    expect(ev('1e-1 * .5')).toBe(0.05);
  });
  it('lehnen alles andere ab', () => {
    for (const bad of ['', '1 +', 'alert(1)', 'a.b', '1; 2', 'x = 3', '"text"', '[1]', 'max(1,)', '2 ** 3'])
      expect(() => compileExpr(bad), bad).toThrow();
    expect(() => compileExpr('foo')({})).toThrow(/Unbekannter Wert/);
  });
});

// lose Typen, um absichtlich kaputte Vorlagen zu bauen
type Loose = { parts: Record<string, any>[]; coats: Record<string, Record<string, unknown>>; defaults: Record<string, string> };
const clone = () => structuredClone(cat) as unknown as Loose;

describe('Vorlagen prüfen', () => {
  it('mitgelieferte Vorlagen sind gültig', () => {
    expect(loadTemplate(cat).ok).toBe(true);
  });
  it('Vorlagen mit dem alten Formatnamen „tierstatue-vorlage“ laden weiter und bekommen den neuen', () => {
    const r = loadTemplate({ ...structuredClone(cat), format: 'tierstatue-vorlage' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.def.source.format).toBe(FORMAT);
    expect(loadTemplate({ ...structuredClone(cat), format: 'katzenstatue' }).ok).toBe(false);
  });
  it('alle mitgelieferten Figuren bauen sich in jeder Variante', () => {
    expect(Object.keys(BUILTIN).length).toBeGreaterThanOrEqual(10);
    for (const def of Object.values(BUILTIN)) {
      expect(def.source.format, def.id).toBe(FORMAT);
      for (const opts of optionCombos(def)) {
        const R = buildStatue(def, { ...buildInput(defaultSettings(def)), opts, pedestal: false });
        expect(R.total, `${def.id} ${JSON.stringify(opts)}`).toBeGreaterThan(100);
      }
    }
  }, 30_000);
  it('Beispiel-Schwein ist gültig und baut sich', () => {
    const pig = JSON.parse(readFileSync(new URL('../beispiele/schwein.wuerfelwerk.json', import.meta.url), 'utf8'));
    const r = loadTemplate(pig);
    expect(r.ok, r.ok ? '' : r.errors.join('\n')).toBe(true);
    if (r.ok) expect(buildStatue(r.def, buildInput(defaultSettings(r.def))).total).toBeGreaterThan(100);
  });
  it('maxScale: Standard 2,8, eigener Wert nur von 1 bis 4', () => {
    const r = loadTemplate(cat);
    expect(r.ok && r.def.maxScale).toBe(2.8);
    const ok = loadTemplate({ ...structuredClone(cat), maxScale: 3.5 });
    expect(ok.ok && ok.def.maxScale).toBe(3.5);
    const bad = loadTemplate({ ...structuredClone(cat), maxScale: 9 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors).toContain('maxScale: Zahl von 1 bis 4 erwartet');
  });
  it('fremdes JSON', () => {
    const r = loadTemplate({ hallo: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/keine Würfelwerk-Vorlage/);
  });
  it('Fehler mit Stelle in der Datei', () => {
    const t = clone();
    t.parts[0].radius[0] = 'sinus(hs)';
    t.coats.black.fur = 'lila';
    t.defaults.coat = 'gibtsnicht';
    const r = loadTemplate(t);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toContain('parts[0].radius[0]: Formel: Unbekannte Funktion „sinus“');
    expect(r.errors.some(e => e.startsWith('coats.black.fur: Unbekannte Farbe'))).toBe(true);
    expect(r.errors).toContain('defaults.coat: muss eine der Fellvarianten sein');
  });
  it('unbekannter Wert fällt beim Probe-Rechnen auf und nennt die Optionen', () => {
    const t = clone();
    t.parts[0].center[1] = 'mCyy';
    const r = loadTemplate(t);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/^Bei pose=sit, tail=wrap, base=round: .*„mCyy“/);
  });
  it('Bedingungen müssen gültige Optionen nennen', () => {
    const t = clone();
    t.parts[3].when = { pose: 'steht' };
    const r = loadTemplate(t);
    expect(!r.ok && r.errors.some(e => e.includes('parts[3].when.pose'))).toBe(true);
  });
  it('zu große Figuren werden abgelehnt', () => {
    const t = clone();
    t.parts[0].radius = [40, 1, 1];
    const r = loadTemplate(t);
    expect(!r.ok && r.errors.some(e => e.includes('zu groß'))).toBe(true);
  });
});
