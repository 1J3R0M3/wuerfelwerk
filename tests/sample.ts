/* Reproduzierbare Stichproben von Einstellungen für Tests */
import { BUILTIN } from '../src/core/animals';
import { buildInput, defaultSettings } from '../src/core/settings';
import type { BuildSettings } from '../src/core/types';

/* einfache, feste Zufallsfolge für reproduzierbare Stichproben */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = <T>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];

/** ids: nur diese mitgelieferten Figuren (z. B. für den Vergleich mit der alten Einzeldatei, die nur Katze und Kuh kennt) */
export function sample(n: number, seed = 42, ids: string[] = Object.keys(BUILTIN)): BuildSettings[] {
  const r = rng(seed), out: BuildSettings[] = [], defs = ids.map(id => BUILTIN[id]);
  for (let c = 0; c < n; c++) {
    const def = pick(r, defs);
    const s = buildInput(defaultSettings(def));
    s.opts = Object.fromEntries(def.options.map(o => [o.key, pick(r, o.choices)[0]]));
    Object.assign(s, {
      coat: pick(r, Object.keys(def.coats)),
      eyes: pick(r, ['lime', 'yellow', 'light_blue', 'orange', 'black'] as const),
      scale: pick(r, [0.8, 1.0, 1.2, 1.5, 2.0, 2.4]), family: pick(r, ['concrete', 'wool', 'terracotta'] as const),
      head: pick(r, [0.8, 1.0, 1.15, 1.4]), facing: pick(r, ['N', 'E', 'S', 'W'] as const), hollow: r() < 0.3,
      pedestal: r() < 0.8, pedShape: pick(r, ['rect', 'round'] as const), pedSize: pick(r, ['auto', 'custom'] as const),
      pedMargin: pick(r, [0, 1, 3]), pedW: pick(r, [5, 14, 30]), pedD: pick(r, [5, 20, 40]), pedH: pick(r, [1, 2, 4]),
      pedMat: pick(r, ['stone_bricks', 'quartz_block', 'oak_planks']), seed: pick(r, [7, 62, 1234]),
      swaps: r() < 0.3 ? { Fell: 'gold_block', Augen: 'diamond_block', Flecken: 'red_wool' } : {},
    });
    out.push(s);
  }
  return out;
}

