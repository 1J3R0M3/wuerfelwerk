/*
 * Prüft eine Vorlage, bevor sie ins Tool kommt. Fehlermeldungen nennen die Stelle in der Datei,
 * z. B. „parts[3].radius: Formel: Unbekannte Funktion „sinus““.
 */

import { COLORS } from '../blocks';
import { compileExpr, ExprError } from './expr';
import { FORMAT, FORMAT_VERSION, LEGACY_FORMATS, type TemplateJSON, type WhereKey } from './format';

export type ValidateResult = { ok: true; template: TemplateJSON } | { ok: false; errors: string[] };

export const LIMITS = {
  options: 8, choices: 8, combos: 512, varBlocks: 64, parts: 64, tubePoints: 32, subzones: 8,
  spots: 8, coats: 16, patches: 8, zoneLabels: 32,
} as const;

/** erlaubter Bereich für maxScale */
export const MAX_SCALE = { min: 1, max: 4 } as const;

/** Namen, die das Programm selbst in Formeln bereitstellt */
export const BUILTIN_VARS = ['hs', 'step'] as const;
const WHERE_KEYS: WhereKey[] = ['xMin', 'xMax', 'absXMin', 'absXMax', 'yMin', 'yMax', 'zMin', 'zMax'];
const SHAPES = ['ellipsoid', 'superellipsoid', 'tube', 'pyramid'];
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,31}$/;
const VALUE = /^[A-Za-z0-9_-]{1,32}$/;
const TEMPLATE_ID = /^[a-z][a-z0-9_-]{1,39}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export function validateTemplate(raw: unknown, eyeColors: readonly string[]): ValidateResult {
  const errors: string[] = [];
  const err = (path: string, msg: string) => { if (errors.length < 25) errors.push(path ? `${path}: ${msg}` : msg); };

  const str = (v: unknown, path: string, max: number, optional = false): v is string => {
    if (v === undefined && optional) return false;
    if (typeof v !== 'string' || !v.trim()) { err(path, 'Text fehlt'); return false; }
    if (v.length > max) { err(path, `Text ist zu lang (höchstens ${max} Zeichen)`); return false; }
    return true;
  };
  const ident = (v: unknown, path: string, what = 'Name') => {
    if (typeof v !== 'string' || !IDENT.test(v)) { err(path, `${what} muss mit einem Buchstaben beginnen und darf nur Buchstaben, Ziffern und _ enthalten`); return false; }
    return true;
  };
  const num = (v: unknown, path: string) => {
    if (typeof v === 'number') { if (!Number.isFinite(v)) err(path, 'Zahl ist ungültig'); return; }
    if (typeof v !== 'string') { err(path, 'Zahl oder Formel erwartet'); return; }
    try { compileExpr(v); } catch (e) { err(path, `Formel: ${e instanceof ExprError ? e.message : String(e)}`); }
  };
  const vec = (v: unknown, path: string) => {
    if (!Array.isArray(v) || v.length !== 3) { err(path, 'Drei Werte [x, y, z] erwartet'); return; }
    v.forEach((n, i) => num(n, `${path}[${i}]`));
  };
  const color = (v: unknown, path: string) => {
    if (typeof v !== 'string' || !(COLORS as readonly string[]).includes(v)) err(path, `Unbekannte Farbe. Erlaubt: ${COLORS.join(', ')}`);
  };
  const list = (v: unknown, path: string, min: number, max: number): v is unknown[] => {
    if (!Array.isArray(v)) { err(path, 'Liste erwartet'); return false; }
    if (v.length < min || v.length > max) { err(path, `${min} bis ${max} Einträge erwartet`); return false; }
    return true;
  };

  if (!isObj(raw)) return { ok: false, errors: ['Die Datei enthält kein JSON-Objekt'] };
  if (raw.format !== FORMAT && !(LEGACY_FORMATS as readonly unknown[]).includes(raw.format)) return { ok: false, errors: [`Das ist keine Würfelwerk-Vorlage ("format" muss "${FORMAT}" sein)`] };
  if (raw.version !== FORMAT_VERSION) return { ok: false, errors: [`Vorlagenversion ${String(raw.version)} wird nicht unterstützt (erwartet: ${FORMAT_VERSION})`] };

  if (typeof raw.id !== 'string' || !TEMPLATE_ID.test(raw.id)) err('id', 'Kleinbuchstaben, Ziffern, _ und -, 2 bis 40 Zeichen, beginnend mit einem Buchstaben');
  str(raw.name, 'name', 40);
  str(raw.title, 'title', 40, true);
  str(raw.author, 'author', 80, true);
  str(raw.license, 'license', 80, true);
  str(raw.description, 'description', 500, true);
  if (raw.maxScale !== undefined && !(typeof raw.maxScale === 'number' && raw.maxScale >= MAX_SCALE.min && raw.maxScale <= MAX_SCALE.max))
    err('maxScale', `Zahl von ${MAX_SCALE.min} bis ${MAX_SCALE.max} erwartet`);

  // Optionen
  const optChoices = new Map<string, Set<string>>();
  if (list(raw.options, 'options', 0, LIMITS.options)) raw.options.forEach((o, i) => {
    const p = `options[${i}]`;
    if (!isObj(o)) { err(p, 'Objekt erwartet'); return; }
    if (!ident(o.key, `${p}.key`)) return;
    const key = o.key as string;
    if ((BUILTIN_VARS as readonly string[]).includes(key)) err(`${p}.key`, `„${key}“ ist reserviert`);
    if (optChoices.has(key)) err(`${p}.key`, `„${key}“ gibt es doppelt`);
    str(o.label, `${p}.label`, 40);
    str(o.hint, `${p}.hint`, 200, true);
    const values = new Set<string>();
    if (list(o.choices, `${p}.choices`, 1, LIMITS.choices)) o.choices.forEach((c, j) => {
      if (!Array.isArray(c) || c.length !== 2 || typeof c[0] !== 'string' || !VALUE.test(c[0])) { err(`${p}.choices[${j}]`, '["wert", "Beschriftung"] erwartet'); return; }
      str(c[1], `${p}.choices[${j}][1]`, 40);
      if (values.has(c[0])) err(`${p}.choices[${j}]`, `„${c[0]}“ gibt es doppelt`);
      values.add(c[0]);
    });
    if (typeof o.default !== 'string' || !values.has(o.default)) err(`${p}.default`, 'muss einer der Werte aus choices sein');
    optChoices.set(key, values);
  });
  const combos = [...optChoices.values()].reduce((n, s) => n * Math.max(1, s.size), 1);
  if (combos > LIMITS.combos) err('options', `zu viele Kombinationen (${combos}, höchstens ${LIMITS.combos})`);

  const when = (v: unknown, path: string) => {
    if (v === undefined) return;
    if (!isObj(v)) { err(path, 'Objekt erwartet, z. B. {"pose": "sit"}'); return; }
    for (const [k, val] of Object.entries(v)) {
      const allowed = optChoices.get(k);
      if (!allowed) { err(`${path}.${k}`, 'unbekannte Option'); continue; }
      const vals = Array.isArray(val) ? val : [val];
      if (!vals.length) err(`${path}.${k}`, 'mindestens ein Wert erwartet');
      for (const x of vals) if (typeof x !== 'string' || !allowed.has(x)) err(`${path}.${k}`, `„${String(x)}“ ist kein Wert dieser Option`);
    }
  };

  // Rechenwerte
  if (raw.vars !== undefined && list(raw.vars, 'vars', 0, LIMITS.varBlocks)) raw.vars.forEach((b, i) => {
    const p = `vars[${i}]`;
    if (!isObj(b)) { err(p, 'Objekt erwartet'); return; }
    when(b.when, `${p}.when`);
    if (!isObj(b.set)) { err(`${p}.set`, 'Objekt erwartet'); return; }
    for (const [k, v] of Object.entries(b.set)) {
      if (!ident(k, `${p}.set.${k}`)) continue;
      if ((BUILTIN_VARS as readonly string[]).includes(k)) err(`${p}.set.${k}`, `„${k}“ ist reserviert`);
      num(v, `${p}.set.${k}`);
    }
  });

  // Körperteile
  const ids = new Set<string>();
  if (list(raw.parts, 'parts', 1, LIMITS.parts)) {
    for (const part of raw.parts) if (isObj(part) && typeof part.id === 'string') ids.add(part.id);
    raw.parts.forEach((part, i) => {
      const p = `parts[${i}]`;
      if (!isObj(part)) { err(p, 'Objekt erwartet'); return; }
      if (part.id !== undefined) ident(part.id, `${p}.id`);
      ident(part.zone, `${p}.zone`, 'Zone');
      when(part.when, `${p}.when`);
      if (part.mirror !== undefined && typeof part.mirror !== 'boolean') err(`${p}.mirror`, 'true oder false erwartet');
      if (part.unless !== undefined && list(part.unless, `${p}.unless`, 1, 8))
        for (const u of part.unless) if (typeof u !== 'string' || !ids.has(u)) err(`${p}.unless`, `kein Teil mit id „${String(u)}“`);
      if (part.subzones !== undefined && list(part.subzones, `${p}.subzones`, 1, LIMITS.subzones)) part.subzones.forEach((s, j) => {
        const q = `${p}.subzones[${j}]`;
        if (!isObj(s)) { err(q, 'Objekt erwartet'); return; }
        ident(s.zone, `${q}.zone`, 'Zone');
        if (!isObj(s.where) || !Object.keys(s.where).length) { err(`${q}.where`, `Objekt mit ${WHERE_KEYS.join(', ')} erwartet`); return; }
        for (const [k, v] of Object.entries(s.where)) {
          if (!(WHERE_KEYS as string[]).includes(k)) err(`${q}.where.${k}`, `erlaubt sind ${WHERE_KEYS.join(', ')}`);
          else num(v, `${q}.where.${k}`);
        }
      });
      switch (part.shape) {
        case 'ellipsoid':
          vec(part.center, `${p}.center`); vec(part.radius, `${p}.radius`);
          if (part.flatBottom !== undefined) num(part.flatBottom, `${p}.flatBottom`);
          break;
        case 'superellipsoid':
          vec(part.center, `${p}.center`); vec(part.radius, `${p}.radius`); num(part.power, `${p}.power`);
          break;
        case 'tube':
          if (list(part.points, `${p}.points`, 2, LIMITS.tubePoints)) part.points.forEach((pt, j) => vec(pt, `${p}.points[${j}]`));
          num(part.radius, `${p}.radius`);
          break;
        case 'pyramid':
          vec(part.base, `${p}.base`);
          for (const k of ['height', 'halfWidth', 'halfDepth'] as const) num(part[k], `${p}.${k}`);
          for (const k of ['tilt', 'pad'] as const) if (part[k] !== undefined) num(part[k], `${p}.${k}`);
          break;
        default:
          err(`${p}.shape`, `unbekannte Form. Erlaubt: ${SHAPES.join(', ')}`);
      }
    });
  }

  // Augen und Nase
  for (const f of ['eyes', 'nose'] as const) {
    const v = raw[f];
    if (v === undefined) continue;
    if (!isObj(v)) { err(f, 'Objekt erwartet'); continue; }
    if (list(v.on, `${f}.on`, 1, 8)) v.on.forEach((z, j) => ident(z, `${f}.on[${j}]`, 'Zone'));
    if (list(v.spots, `${f}.spots`, 1, LIMITS.spots)) v.spots.forEach((s, j) => {
      const q = `${f}.spots[${j}]`;
      if (!isObj(s)) { err(q, 'Objekt erwartet'); return; }
      for (const k of ['x', 'y', 'rx', 'ry'] as const) num(s[k], `${q}.${k}`);
      if (s.mirror !== undefined && typeof s.mirror !== 'boolean') err(`${q}.mirror`, 'true oder false erwartet');
    });
  }

  // Fellvarianten
  const coatKeys = new Set<string>();
  if (!isObj(raw.coats)) err('coats', 'Objekt erwartet');
  else {
    const entries = Object.entries(raw.coats);
    if (!entries.length || entries.length > LIMITS.coats) err('coats', `1 bis ${LIMITS.coats} Fellvarianten erwartet`);
    for (const [k, c] of entries) {
      const p = `coats.${k}`;
      if (!VALUE.test(k)) err(p, 'Name darf nur Buchstaben, Ziffern, _ und - enthalten');
      coatKeys.add(k);
      if (!isObj(c)) { err(p, 'Objekt erwartet'); continue; }
      str(c.name, `${p}.name`, 40);
      color(c.fur, `${p}.fur`);
      color(c.nose, `${p}.nose`);
      if (c.stripe !== undefined) color(c.stripe, `${p}.stripe`);
      if (c.earInner !== undefined) color(c.earInner, `${p}.earInner`);
      if (c.patches !== undefined && list(c.patches, `${p}.patches`, 1, LIMITS.patches)) c.patches.forEach((pa, j) => {
        const q = `${p}.patches[${j}]`;
        if (!Array.isArray(pa) || pa.length !== 3) { err(q, '["farbe", von, bis] erwartet'); return; }
        color(pa[0], `${q}[0]`);
        if (typeof pa[1] !== 'number' || typeof pa[2] !== 'number' || pa[1] < 0 || pa[2] > 1 || pa[1] >= pa[2]) err(q, 'von und bis: Zahlen zwischen 0 und 1, von kleiner als bis');
      });
      if (c.patchScale !== undefined && (typeof c.patchScale !== 'number' || !(c.patchScale > 0 && c.patchScale <= 20))) err(`${p}.patchScale`, 'Zahl zwischen 0 und 20 erwartet');
      if (c.patchSkip !== undefined && list(c.patchSkip, `${p}.patchSkip`, 0, 16)) c.patchSkip.forEach((z, j) => ident(z, `${p}.patchSkip[${j}]`, 'Zone'));
      if (c.map !== undefined) {
        if (!isObj(c.map)) err(`${p}.map`, 'Objekt erwartet');
        else for (const [z, col] of Object.entries(c.map)) { ident(z, `${p}.map.${z}`, 'Zone'); color(col, `${p}.map.${z}`); }
      }
    }
  }

  if (!isObj(raw.defaults)) err('defaults', 'Objekt mit coat und eyes erwartet');
  else {
    if (typeof raw.defaults.coat !== 'string' || !coatKeys.has(raw.defaults.coat)) err('defaults.coat', 'muss eine der Fellvarianten sein');
    if (typeof raw.defaults.eyes !== 'string' || !eyeColors.includes(raw.defaults.eyes)) err('defaults.eyes', `erlaubt: ${eyeColors.join(', ')}`);
  }

  if (raw.zoneLabels !== undefined) {
    if (!isObj(raw.zoneLabels) || Object.keys(raw.zoneLabels).length > LIMITS.zoneLabels) err('zoneLabels', `Objekt mit höchstens ${LIMITS.zoneLabels} Einträgen erwartet`);
    else for (const [z, l] of Object.entries(raw.zoneLabels)) { ident(z, `zoneLabels.${z}`, 'Zone'); str(l, `zoneLabels.${z}`, 40); }
  }

  return errors.length ? { ok: false, errors } : { ok: true, template: { ...raw, format: FORMAT } as unknown as TemplateJSON };
}
