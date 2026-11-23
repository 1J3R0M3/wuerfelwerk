/*
 * Blockzustände drehen, wenn das Bauwerk gedreht wird: Treppen, Türen, Zäune, Schienen, Schilder …
 * Eine Vierteldrehung im Uhrzeigersinn (von oben gesehen) macht aus Norden Osten.
 */

const DIRS = ['north', 'east', 'south', 'west'] as const;
const turn = (d: string, q: number) => {
  const i = DIRS.indexOf(d as (typeof DIRS)[number]);
  return i < 0 ? d : DIRS[(i + q) % 4];
};

/* Schienen schreiben Nord/Süd immer vor Ost/West: „north_east“, nicht „east_north“ */
function turnShape(v: string, q: number) {
  const parts = v.split('_');
  if (parts[0] === 'ascending') return 'ascending_' + turn(parts[1], q);
  if (parts.length !== 2 || !parts.every(p => (DIRS as readonly string[]).includes(p))) return v;
  const t = parts.map(p => turn(p, q));
  if ((t[0] === 'east' || t[0] === 'west') && (t[1] === 'north' || t[1] === 'south')) t.reverse();
  if (t[0] === 'west' && t[1] === 'east') return 'east_west';
  if (t[0] === 'south' && t[1] === 'north') return 'north_south';
  return t.join('_');
}

const cache = new Map<string, string>();

/** Dreht einen Zustand um q Vierteldrehungen im Uhrzeigersinn */
export function rotateState(id: string, q: number): string {
  q = ((q % 4) + 4) % 4;
  const open = id.indexOf('[');
  if (!q || open < 0 || !id.endsWith(']')) return id;
  const key = q + id;
  const hit = cache.get(key);
  if (hit) return hit;
  const props = id.slice(open + 1, -1).split(',').map(p => p.split('=') as [string, string]);
  const out = props.map(([k, v]) => {
    if (v === undefined) return k;
    if ((DIRS as readonly string[]).includes(k)) return `${turn(k, q)}=${v}`; // Zäune, Mauern, Ranken: Seiten als Namen
    if (k === 'facing' || k === 'horizontal_facing' || k === 'orientation') {
      const [a, b] = v.split('_');
      return `${k}=${b ? `${turn(a, q)}_${turn(b, q)}` : turn(a, q)}`;
    }
    if (k === 'axis' && q % 2) return `${k}=${v === 'x' ? 'z' : v === 'z' ? 'x' : v}`;
    if (k === 'rotation' && /^\d+$/.test(v)) return `${k}=${(Number(v) + 4 * q) % 16}`;
    if (k === 'shape') return `${k}=${turnShape(v, q)}`;
    return `${k}=${v}`;
  });
  const res = `${id.slice(0, open)}[${out.join(',')}]`;
  cache.set(key, res);
  return res;
}

/** „oak_stairs[facing=north]“ → { name: 'minecraft:oak_stairs', props: { facing: 'north' } } */
export function parseState(id: string): { name: string; props: Record<string, string> } {
  const open = id.indexOf('[');
  const base = open < 0 ? id : id.slice(0, open);
  const name = base.includes(':') ? base : `minecraft:${base}`;
  const props: Record<string, string> = {};
  if (open >= 0 && id.endsWith(']'))
    for (const p of id.slice(open + 1, -1).split(',')) {
      const [k, v] = p.split('=');
      if (k && v !== undefined) props[k.trim()] = v.trim();
    }
  return { name, props };
}
