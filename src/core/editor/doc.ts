/*
 * Werkstatt: Bearbeiten einer Vorlage, ohne Oberfläche.
 * Das Dokument ist die Vorlage selbst (TemplateJSON). So geht beim Speichern nichts verloren, und alles,
 * was das Format kann, bleibt erhalten. Werte dürfen Formeln sein: Beim Ziehen bleibt die Formel stehen,
 * nur ihre Zahl wird angepasst („headCy + 1.5*hs“ → „headCy + 1.5*hs + 0.3“, „1.25*hs“ → „1.4*hs“).
 */

import { COLORS, colorHex, type ColorName } from '../blocks';
import { compileNum, type Env } from '../template/expr';
import { matches } from '../template/compile';
import { FORMAT, FORMAT_VERSION, type CoatJSON, type Num, type PartJSON, type SpotJSON, type TemplateJSON, type Vec } from '../template/format';

export type ShapeKind = PartJSON['shape'];
export type V3 = [number, number, number];

export const SHAPES: { kind: ShapeKind; label: string; hint: string }[] = [
  { kind: 'ellipsoid', label: 'Kugel', hint: 'Rund oder eiförmig: Rumpf, Kopf, Pfoten' },
  { kind: 'superellipsoid', label: 'Klotz', hint: 'Kantig mit runden Ecken: Rumpf, Schnauze' },
  { kind: 'tube', label: 'Röhre', hint: 'Entlang von Punkten: Beine, Hals, Schwanz, Hörner' },
  { kind: 'pyramid', label: 'Spitze', hint: 'Läuft nach oben spitz zu: Ohren, Stacheln' },
];
export const SHAPE_LABEL = Object.fromEntries(SHAPES.map(s => [s.kind, s.label])) as Record<ShapeKind, string>;

/** Zonen mit Namen für die Werkstatt. Im Tool heißen body, head usw. alle „Fell“; hier braucht man sie einzeln. */
export const ZONES: [zone: string, label: string][] = [
  ['body', 'Rumpf'], ['head', 'Kopf'], ['neck', 'Hals'], ['haunch', 'Hüfte'], ['chest', 'Brust'], ['face', 'Gesicht'],
  ['muzzle', 'Schnauze'], ['ear', 'Ohr'], ['leg', 'Bein'], ['paw', 'Pfote'], ['hoof', 'Huf'], ['tail', 'Schwanz'],
  ['tailTip', 'Schwanzspitze'], ['horn', 'Horn'], ['udder', 'Euter'],
];
const ZONE_NAME = Object.fromEntries(ZONES);

export const zoneName = (t: TemplateJSON, zone: string) => t.zoneLabels?.[zone] ?? ZONE_NAME[zone] ?? zone;

/** Alle Zonen der Vorlage: bekannte zuerst, dann eigene in der Reihenfolge ihres Auftretens */
export function usedZones(t: TemplateJSON): string[] {
  const seen = new Set<string>();
  for (const p of t.parts) { seen.add(p.zone); for (const s of p.subzones ?? []) seen.add(s.zone); }
  return [...seen];
}

export const COLOR_NAMES: Record<ColorName, string> = {
  white: 'Weiß', light_gray: 'Hellgrau', gray: 'Grau', black: 'Schwarz', brown: 'Braun', red: 'Rot', orange: 'Orange', yellow: 'Gelb',
  lime: 'Hellgrün', green: 'Grün', cyan: 'Türkis', light_blue: 'Hellblau', blue: 'Blau', purple: 'Violett', magenta: 'Magenta', pink: 'Rosa',
};
export const COLOR_OPTIONS = COLORS.map(c => [c, COLOR_NAMES[c]] as [ColorName, string]);

/** Farbe einer Zone im gewählten Fell, für die Formen in der Vorschau */
export function zoneColor(t: TemplateJSON, coatKey: string, zone: string): string {
  const c = t.coats[coatKey] ?? Object.values(t.coats)[0];
  if (!c) return colorHex('light_gray');
  return colorHex(c.map?.[zone] ?? (zone === 'face' ? c.map?.head : undefined) ?? c.fur);
}

/* ---------- neue Vorlagen und Teile ---------- */

export const TEMPLATE_ID = /^[a-z][a-z0-9_-]{1,39}$/;

/** freie id aus einem Wunsch, z. B. „cat-eigen“, „cat-eigen-2“ */
export function freeId(base: string, taken: (id: string) => boolean): string {
  let b = base.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 34);
  if (b.length < 2) b = 'figur';
  if (!taken(b)) return b;
  for (let n = 2; ; n++) if (!taken(`${b}-${n}`)) return `${b}-${n}`;
}

const coat = (fur: ColorName, extra: Partial<CoatJSON> = {}): CoatJSON => ({ name: 'Standard', fur, nose: 'black', ...extra });

/** Einfache Figur zum Loslegen: Rumpf, Kopf, vier Beine und Augen */
export function starterTemplate(id: string, name = 'Meine Figur'): TemplateJSON {
  return {
    format: FORMAT, version: FORMAT_VERSION, id, name, options: [],
    defaults: { coat: 'standard', eyes: 'black' },
    parts: [
      { zone: 'head', shape: 'ellipsoid', center: [0, 6.2, -3.2], radius: [1.9, 1.8, 1.8] },
      { zone: 'body', shape: 'ellipsoid', center: [0, 3.6, 0.4], radius: [2.2, 2.0, 3.4], flatBottom: 1 },
      { zone: 'leg', shape: 'tube', mirror: true, points: [[1.3, 2.6, -1.8], [1.3, 0.4, -1.8]], radius: 0.7 },
      { zone: 'leg', shape: 'tube', mirror: true, points: [[1.3, 2.6, 2.4], [1.3, 0.4, 2.4]], radius: 0.7 },
    ],
    eyes: { on: ['head'], spots: [{ x: 0.8, y: 6.7, rx: 0.35, ry: 0.35, mirror: true }] },
    coats: { standard: coat('white') },
  };
}

/** tiefe Kopie über JSON: Vorlagen bestehen nur aus Zahlen, Texten, Listen und Objekten */
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Kopie einer Vorlage zum Bearbeiten unter neuer id */
export function copyTemplate(t: TemplateJSON, id: string, name = t.name): TemplateJSON {
  const c = clone(t);
  c.id = id;
  c.name = name;
  c.author = undefined; // die Kopie gehört dem, der sie bearbeitet
  if (c.title && c.title !== t.name) c.title = undefined;
  return c;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Neues Teil an einer Stelle. Größe passt zu einer Figur von etwa 8 Einheiten Höhe. */
export function newPart(kind: ShapeKind, at: V3, zone = 'body'): PartJSON {
  const [x, y, z] = at.map(r2) as V3;
  switch (kind) {
    case 'ellipsoid': return { zone, shape: 'ellipsoid', center: [x, y, z], radius: [1.2, 1.2, 1.2] };
    case 'superellipsoid': return { zone, shape: 'superellipsoid', center: [x, y, z], radius: [1.4, 1.2, 1.6], power: 3 };
    case 'tube': return { zone, shape: 'tube', points: [[x, r2(y + 1.2), z], [x, r2(Math.max(0.4, y - 1.2)), z]], radius: 0.5 };
    case 'pyramid': return { zone, shape: 'pyramid', base: [x, y, z], height: 1.8, halfWidth: 0.8, halfDepth: 0.4, tilt: 0, pad: 0.15 };
  }
}

/* ---------- Werte lesen ---------- */

/** Rechenwerte für die gewählten Optionen, wie beim Bauen */
export function evalEnv(t: TemplateJSON, opts: Record<string, string>, head: number, step: number): Env {
  const env: Env = { hs: head, step };
  for (const b of t.vars ?? []) {
    if (!matches(b.when, opts)) continue;
    for (const [k, v] of Object.entries(b.set)) {
      try { env[k] = compileNum(v)(env); } catch { env[k] = NaN; }
    }
  }
  return env;
}

export function num(v: Num | undefined, env: Env, fallback = 0): number {
  if (v === undefined) return fallback;
  if (typeof v === 'number') return v;
  try { const r = compileNum(v)(env); return Number.isFinite(r) ? r : NaN; } catch { return NaN; }
}

const vec = (v: Vec, env: Env): V3 => [num(v[0], env), num(v[1], env), num(v[2], env)];

/** Teil mit ausgerechneten Zahlen, für Vorschau und Anfasser */
export type NumPart =
  | { shape: 'ellipsoid'; c: V3; r: V3; k: number }
  | { shape: 'superellipsoid'; c: V3; r: V3; p: number }
  | { shape: 'tube'; pts: V3[]; r: number }
  | { shape: 'pyramid'; b: V3; h: number; hw: number; hd: number; tilt: number; pad: number };

export function evalPart(p: PartJSON, env: Env): NumPart | null {
  let out: NumPart;
  switch (p.shape) {
    case 'ellipsoid': out = { shape: p.shape, c: vec(p.center, env), r: vec(p.radius, env), k: num(p.flatBottom, env, 1) }; break;
    case 'superellipsoid': out = { shape: p.shape, c: vec(p.center, env), r: vec(p.radius, env), p: num(p.power, env, 2) }; break;
    case 'tube': out = { shape: p.shape, pts: p.points.map(q => vec(q, env)), r: num(p.radius, env) }; break;
    case 'pyramid': out = { shape: p.shape, b: vec(p.base, env), h: num(p.height, env), hw: num(p.halfWidth, env), hd: num(p.halfDepth, env), tilt: num(p.tilt, env), pad: num(p.pad, env) }; break;
  }
  const all = JSON.stringify(out).match(/null/); // NaN wird in JSON zu null
  return all ? null : out;
}

/** Mittelpunkt eines Teils (für neue Teile daneben, Kamera, Tastatur) */
export function partCenter(n: NumPart): V3 {
  switch (n.shape) {
    case 'ellipsoid': case 'superellipsoid': return n.c;
    case 'tube': {
      const s: V3 = [0, 0, 0];
      for (const p of n.pts) for (let i = 0; i < 3; i++) s[i] += p[i] / n.pts.length;
      return s;
    }
    case 'pyramid': return [n.b[0] + n.tilt / 2, n.b[1] + n.h / 2, n.b[2]];
  }
}

export interface NumSpot { x: number; y: number; rx: number; ry: number; mirror: boolean }
export const evalSpot = (s: SpotJSON, env: Env): NumSpot =>
  ({ x: num(s.x, env), y: num(s.y, env), rx: num(s.rx, env), ry: num(s.ry, env), mirror: !!s.mirror });

/** Gilt das Teil bei den gewählten Optionen? */
export const partActive = (p: PartJSON, opts: Record<string, string>) => matches(p.when, opts);

/* ---------- Werte schreiben ---------- */

export const snap = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1000) / 1000;
const fmt = (v: number) => String(Math.round(v * 1000) / 1000);

/** Zahl oder Formel um d verschieben; Formeln bekommen ein „+ d“ am Ende (ein vorhandenes wird angepasst) */
export function shiftNum(v: Num, d: number, step = 0.01): Num {
  if (typeof v === 'number') return snap(v + d, step);
  // Formel ohne Namen ist eine feste Zahl
  if (!/[A-Za-z_]/.test(v.replace(/\d[eE][+-]?\d/g, ''))) {
    const c = num(v, {});
    if (Number.isFinite(c)) return snap(c + d, step);
  }
  // vorhandene Verschiebung am Ende: „… + 0.3“ oder „… - 2“, aber nicht „a*-2“ oder „1e-3“
  const m = v.match(/^(.*\S)\s*([+-])\s*(\d+(?:\.\d+)?)\s*$/);
  let base = v.trim(), off = 0;
  if (m && !/[*/(,+-]$/.test(m[1]) && !/\d[eE]$/.test(m[1])) { base = m[1].trim(); off = (m[2] === '-' ? -1 : 1) * Number(m[3]); }
  const o = snap(off + d, step);
  if (Math.abs(o) < 1e-9) return base;
  return `${base} ${o < 0 ? '-' : '+'} ${fmt(Math.abs(o))}`;
}

/** Wert auf target setzen. Formeln der Form „1.25*hs“ behalten ihren Faktor-Aufbau, andere bekommen eine Verschiebung. */
export function setNum(v: Num, target: number, env: Env, step = 0.01): Num {
  if (typeof v === 'number') return snap(target, step);
  const m = v.match(/^\s*(\d*\.?\d+)\s*\*\s*([A-Za-z_]\w*)\s*$/);
  if (m) {
    const rest = env[m[2]];
    if (Number.isFinite(rest) && Math.abs(rest) > 1e-9) return `${fmt(snap(target, step) / rest)}*${m[2]}`;
  }
  const now = num(v, env);
  return Number.isFinite(now) ? shiftNum(v, target - now, step) : snap(target, step);
}

const shiftVec = (v: Vec, d: V3, step: number): Vec => [shiftNum(v[0], d[0], step), shiftNum(v[1], d[1], step), shiftNum(v[2], d[2], step)];

/** Ganzes Teil verschieben */
export function movePart(p: PartJSON, d: V3, step = 0.05) {
  switch (p.shape) {
    case 'ellipsoid': case 'superellipsoid': p.center = shiftVec(p.center, d, step); break;
    case 'tube': p.points = p.points.map(q => shiftVec(q, d, step)); break;
    case 'pyramid': p.base = shiftVec(p.base, d, step); break;
  }
}

export function moveSpot(s: SpotJSON, dx: number, dy: number, step = 0.05) {
  s.x = shiftNum(s.x, dx, step);
  s.y = shiftNum(s.y, dy, step);
}

/** Spiegeln an der Mitte (x → −x), z. B. nach dem Duplizieren eines Beins */
export function flipPart(p: PartJSON) {
  const neg = (v: Num): Num => typeof v === 'number' ? -v || 0 : `-(${v})`;
  switch (p.shape) {
    case 'ellipsoid': case 'superellipsoid': p.center[0] = neg(p.center[0]); break;
    case 'tube': for (const q of p.points) q[0] = neg(q[0]); break;
    case 'pyramid': p.base[0] = neg(p.base[0]); if (p.tilt !== undefined) p.tilt = neg(p.tilt); break;
  }
}

/** Eine neue Form mit denselben Maßen, so weit möglich (Kugel ↔ Klotz behalten Mitte und Radien) */
export function changeShape(p: PartJSON, kind: ShapeKind, n: NumPart | null): PartJSON {
  if (p.shape === kind) return p;
  const common = { zone: p.zone, when: p.when, mirror: p.mirror, id: p.id, unless: p.unless, subzones: p.subzones };
  if ((p.shape === 'ellipsoid' || p.shape === 'superellipsoid') && (kind === 'ellipsoid' || kind === 'superellipsoid'))
    return kind === 'ellipsoid' ? { ...common, shape: kind, center: p.center, radius: p.radius } : { ...common, shape: kind, center: p.center, radius: p.radius, power: 3 };
  const c = n ? partCenter(n) : [0, 3, 0] as V3;
  return { ...newPart(kind, c, p.zone), ...common, shape: kind } as PartJSON;
}

/** leere Felder (undefined) entfernen, damit die JSON-Datei sauber bleibt */
export function tidy(t: TemplateJSON): TemplateJSON {
  return JSON.parse(JSON.stringify(t, (_k, v) => Array.isArray(v) && v.length === 0 && _k !== 'options' && _k !== 'parts' && _k !== 'spots' ? undefined : v));
}

/** JSON mit Einrückung; kurze Listen aus Zahlen und Texten bleiben in einer Zeile ([1, 2, 3], ["sit", "Sitzend"]) */
export function pretty(v: unknown): string {
  return JSON.stringify(v, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_m, inner: string) => `[${inner.split(/,\s*\n\s*/).join(', ')}]`);
}
