/* Übersetzt eine geprüfte Vorlage in ein Tier, das gebaut werden kann */

import { ell, ellS, flatEll, sell, tube, type Solid, type Vec3 } from '../shapes';
import { DEFAULT_MAX_SCALE } from '../settings';
import type { AnimalDef, BuildSettings, Coat, Hit, Model, Spot } from '../types';
import { compileNum, type Compiled, type Env } from './expr';
import type { FeatureJSON, Num, PartJSON, TemplateJSON, When, WhereKey } from './format';

/** Größte erlaubte Ausdehnung in Modelleinheiten (bei Größe 2,8 etwa 90 × 90 × 135 Blöcke, bei 4 etwa 128 × 128 × 192) */
export const MAX_EXTENT = { x: 16, y: 32, z: 24 };

export class TemplateError extends Error {}

export const matches = (w: When | undefined, opts: Record<string, string>) =>
  !w || Object.entries(w).every(([k, v]) => Array.isArray(v) ? v.includes(opts[k]) : opts[k] === v);

const vecFns = (v: [Num, Num, Num]) => v.map(compileNum) as [Compiled, Compiled, Compiled];

interface PartPlan {
  src: PartJSON;
  /** Ergebnis: Testfunktion (≥ 0 innen, bei Röhren Position 0..1) und Ausdehnung */
  build(env: Env): ActivePart;
  where: { zone: string; tests: [WhereKey, Compiled][] }[];
}

interface ActivePart {
  id?: string;
  zone: string;
  tube: boolean;
  len: number;
  inside: (x: number, y: number, z: number) => number;
  box: { x: number; yMax: number; zMin: number; zMax: number };
}

const fromSolid = (s: Solid) => (x: number, y: number, z: number) => s(x, y, z) ? 0 : -1;
const mirrorX = <F extends (x: number, y: number, z: number) => number>(f: F, on: boolean | undefined) =>
  on ? (x: number, y: number, z: number) => f(Math.abs(x), y, z) : f;

function positive(v: number, what: string) {
  if (!(v > 0)) throw new TemplateError(`${what} muss größer als 0 sein (ist ${v})`);
  return v;
}

function planPart(p: PartJSON): PartPlan {
  const where = (p.subzones ?? []).map(s => ({
    zone: s.zone,
    tests: Object.entries(s.where).map(([k, v]) => [k as WhereKey, compileNum(v as Num)] as [WhereKey, Compiled]),
  }));
  const base = { id: p.id, zone: p.zone };
  switch (p.shape) {
    case 'ellipsoid': {
      const c = vecFns(p.center), r = vecFns(p.radius), k = p.flatBottom !== undefined ? compileNum(p.flatBottom) : null;
      return { src: p, where, build(env) {
        const [cx, cy, cz] = c.map(f => f(env)), [rx, ry, rz] = r.map((f, i) => positive(f(env), `radius[${i}]`));
        const solid: Solid = k
          ? flatEll(positive(k(env), 'flatBottom'))(cx, cy, cz, rx, ry, rz, !!p.mirror)
          : p.mirror ? ellS(cx, cy, cz, rx, ry, rz) : ell(cx, cy, cz, rx, ry, rz);
        return { ...base, tube: false, len: 0, inside: fromSolid(solid), box: { x: Math.abs(cx) + rx, yMax: cy + ry, zMin: cz - rz, zMax: cz + rz } };
      } };
    }
    case 'superellipsoid': {
      const c = vecFns(p.center), r = vecFns(p.radius), pw = compileNum(p.power);
      return { src: p, where, build(env) {
        const [cx, cy, cz] = c.map(f => f(env)), [rx, ry, rz] = r.map((f, i) => positive(f(env), `radius[${i}]`));
        const solid = sell(cx, cy, cz, rx, ry, rz, positive(pw(env), 'power'));
        return { ...base, tube: false, len: 0, inside: mirrorX(fromSolid(solid), p.mirror), box: { x: Math.abs(cx) + rx, yMax: cy + ry, zMin: cz - rz, zMax: cz + rz } };
      } };
    }
    case 'tube': {
      const pts = p.points.map(vecFns), rad = compileNum(p.radius);
      return { src: p, where, build(env) {
        const P = pts.map(v => v.map(f => f(env)) as Vec3), r = positive(rad(env), 'radius'), t = tube(P, r);
        return {
          ...base, tube: true, len: t.len, inside: mirrorX(t, p.mirror),
          box: { x: Math.max(...P.map(q => Math.abs(q[0]))) + r, yMax: t.maxY, zMin: Math.min(...P.map(q => q[2])) - r, zMax: Math.max(...P.map(q => q[2])) + r },
        };
      } };
    }
    case 'pyramid': {
      const b = vecFns(p.base), h = compileNum(p.height), hw = compileNum(p.halfWidth), hd = compileNum(p.halfDepth);
      const tilt = compileNum(p.tilt ?? 0), pad = compileNum(p.pad ?? 0);
      return { src: p, where, build(env) {
        const [cx, by, cz] = b.map(f => f(env)), H = positive(h(env), 'height'), HW = positive(hw(env), 'halfWidth'), HD = positive(hd(env), 'halfDepth');
        const T = tilt(env), PAD = pad(env), mir = !!p.mirror;
        // Pyramide mit rechteckigem Querschnitt, die nach oben spitz zuläuft und um tilt nach außen kippt
        const inside = (x: number, y: number, z: number) => {
          const t = (y - by) / H;
          if (t < 0 || t > 1 || Math.abs(z - cz) > HD) return -1;
          return Math.abs((mir ? Math.abs(x) : x) - (cx + T * t)) <= HW * (1 - t) + PAD ? 0 : -1;
        };
        return { ...base, tube: false, len: 0, inside, box: { x: Math.abs(cx) + Math.abs(T) + HW + PAD, yMax: by + H, zMin: cz - HD, zMax: cz + HD } };
      } };
    }
  }
}

function zoneAt(plan: PartPlan, wheres: { zone: string; tests: [WhereKey, number][] }[], x: number, y: number, z: number) {
  for (const w of wheres) {
    let ok = true;
    for (const [k, v] of w.tests) {
      const val = k[0] === 'x' ? x : k[0] === 'y' ? y : k[0] === 'z' ? z : Math.abs(x);
      if (k.endsWith('Min') ? !(val >= v) : !(val < v)) { ok = false; break; }
    }
    if (ok) return w.zone;
  }
  return plan.src.zone;
}

function evalSpots(f: FeatureJSON | undefined, env: Env): Spot[] {
  if (!f) return [];
  const out: Spot[] = [];
  for (const s of f.spots) {
    const x = compileNum(s.x)(env), y = compileNum(s.y)(env), rx = positive(compileNum(s.rx)(env), 'rx'), ry = positive(compileNum(s.ry)(env), 'ry');
    if (s.mirror) out.push({ x: -x, y, rx, ry }, { x, y, rx, ry });
    else out.push({ x, y, rx, ry });
  }
  return out;
}

/** Vorlage → Tier. Die Vorlage muss vorher mit validateTemplate geprüft sein. */
export function compileTemplate(t: TemplateJSON, builtin = false): AnimalDef {
  const vars = (t.vars ?? []).map(b => ({ when: b.when, set: Object.entries(b.set).map(([k, v]) => [k, compileNum(v)] as const) }));
  const plans = t.parts.map(planPart);

  function make(st: BuildSettings, step: number): Model {
    const env: Env = { hs: st.head, step };
    for (const b of vars) if (matches(b.when, st.opts)) for (const [k, f] of b.set) {
      const v = f(env);
      if (!Number.isFinite(v)) throw new TemplateError(`Wert „${k}“ ist keine gültige Zahl`);
      env[k] = v;
    }
    const active: { plan: PartPlan; part: ActivePart; wheres: { zone: string; tests: [WhereKey, number][] }[] }[] = [];
    for (const plan of plans) {
      if (!matches(plan.src.when, st.opts)) continue;
      const part = plan.build(env);
      const wheres = plan.where.map(w => ({ zone: w.zone, tests: w.tests.map(([k, f]) => [k, f(env)] as [WhereKey, number]) }));
      active.push({ plan, part, wheres });
    }
    // „unless“: Teil gilt nicht, wo eines der genannten Teile liegt
    const byId = (id: string) => active.filter(a => a.part.id === id).map(a => a.part.inside);
    const items = active.map(a => ({ ...a, unless: (a.plan.src.unless ?? []).flatMap(byId) }));

    function test(x: number, y: number, z: number): Hit | null {
      for (const it of items) {
        const r = it.part.inside(x, y, z);
        if (r < 0) continue;
        if (it.unless.length && it.unless.some(u => u(x, y, z) >= 0)) continue;
        const zone = it.wheres.length ? zoneAt(it.plan, it.wheres, x, y, z) : it.part.zone;
        return it.part.tube ? { zone, t: r } : { zone };
      }
      return null;
    }

    const bounds = { x: 0, yMax: 0, zMin: 0, zMax: 0 };
    for (const { part: { box } } of active) {
      bounds.x = Math.max(bounds.x, box.x);
      bounds.yMax = Math.max(bounds.yMax, box.yMax);
      bounds.zMin = Math.min(bounds.zMin, box.zMin);
      bounds.zMax = Math.max(bounds.zMax, box.zMax);
    }
    if (bounds.x > MAX_EXTENT.x || bounds.yMax > MAX_EXTENT.y || -bounds.zMin > MAX_EXTENT.z || bounds.zMax > MAX_EXTENT.z)
      throw new TemplateError(`Figur ist zu groß (erlaubt: |x| ≤ ${MAX_EXTENT.x}, y ≤ ${MAX_EXTENT.y}, |z| ≤ ${MAX_EXTENT.z})`);

    const tail = active.find(a => a.part.tube && a.part.zone === 'tail');
    return {
      test, bounds, hs: env.hs, headCy: env.headCy ?? 0, tailLen: tail ? tail.part.len : 1,
      eyes: evalSpots(t.eyes, env), eyeZones: t.eyes?.on ?? [],
      noses: evalSpots(t.nose, env), noseZones: t.nose?.on ?? [],
    };
  }

  const coats: Record<string, Coat> = Object.fromEntries(Object.entries(t.coats).map(([k, c]) => [k, { ...c, map: { ...c.map } }]));
  return {
    kind: 'animal', id: t.id, name: t.name, title: t.title ?? t.name, author: t.author, description: t.description, license: t.license, builtin,
    maxScale: t.maxScale ?? DEFAULT_MAX_SCALE,
    options: t.options.map(o => ({ key: o.key, label: o.label, choices: o.choices.map(c => [c[0], c[1]]), default: o.default, hint: o.hint })),
    coats,
    defaults: { opts: Object.fromEntries(t.options.map(o => [o.key, o.default])), coat: t.defaults.coat, eyes: t.defaults.eyes },
    zoneLabels: { ...t.zoneLabels },
    make,
    source: t,
  };
}

/** Alle Kombinationen der Optionen, z. B. [{pose:'sit', tail:'wrap'}, …] */
export function optionCombos(def: AnimalDef): Record<string, string>[] {
  let out: Record<string, string>[] = [{}];
  for (const o of def.options) out = out.flatMap(c => o.choices.map(([v]) => ({ ...c, [o.key]: v })));
  return out;
}
