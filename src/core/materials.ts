import { baseId, blockInfo, fullId } from './blockinfo';
import type { BuildResult } from './types';

/** 14372 → „14.372“ */
export const fmt = (n: number) => n.toLocaleString('de-DE');

/** 1 → „1 Stack“, 3 → „3 Stacks“ */
export const stackText = (n: number) => `${fmt(n)} ${n === 1 ? 'Stack' : 'Stacks'}`;

/** 130 → „2 Stacks + 2“, 128 → „2 Stacks“, 5 → „5 Blöcke“ */
export const stacks = (n: number) => {
  const s = Math.floor(n / 64), r = n % 64;
  if (!s) return r === 1 ? '1 Block' : `${r} Blöcke`;
  return r ? `${stackText(s)} + ${r}` : stackText(s);
};

/** Plätze im Inventar: jede Blockart braucht eigene Stacks zu je 64 */
export const slots = (n: number) => Math.ceil(n / 64);

/** Eine Shulkerkiste hat 27 Plätze */
export const SHULKER_SLOTS = 27;

/* Zweite Hälfte von Türen, Betten und hohen Pflanzen: im Spiel setzt ein Item beide Hälften */
const TALL = /(_door|tall_grass|large_fern|sunflower|lilac|rose_bush|peony|pitcher_plant|tall_seagrass|small_dripleaf)$/;
export const isSecondHalf = (id: string) => {
  const b = baseId(id);
  return (TALL.test(b) && id.includes('half=upper')) || (b.endsWith('_bed') && id.includes('part=head'));
};

/** Zusammenzählen nach Blockart: Treppen mit verschiedener Ausrichtung sind dasselbe Item */
function group(counts: Iterable<[string, number]>): [id: string, n: number][] {
  const out = new Map<string, number>();
  for (const [id, n] of counts) { if (isSecondHalf(id)) continue; const b = baseId(id); out.set(b, (out.get(b) ?? 0) + n); }
  return [...out].sort((a, b) => b[1] - a[1]);
}

/** Benötigte Blöcke nach Blockart, meistgebrauchte zuerst */
export const itemCounts = (R: BuildResult) => group(Object.entries(R.counts));

/** Anzahl Items (Türen und Betten einmal gezählt) */
export function itemTotal(R: BuildResult): number {
  let n = 0;
  for (const [, c] of itemCounts(R)) n += c;
  return n;
}

export interface MaterialSummary {
  /** je Blockart: Anzahl und Anteil an allen Blöcken in Prozent */
  items: { id: string; n: number; share: number }[];
  total: number;
  /** Plätze im Inventar, je Blockart aufgerundet */
  slots: number;
  /** so viele Shulkerkisten reichen für alles */
  boxes: number;
}

export function materialSummary(R: BuildResult): MaterialSummary {
  const counts = itemCounts(R), total = counts.reduce((a, [, n]) => a + n, 0);
  const items = counts.map(([id, n]) => ({ id, n, share: total ? (n / total) * 100 : 0 }));
  const used = counts.reduce((a, [, n]) => a + slots(n), 0);
  return { items, total, slots: used, boxes: Math.ceil(used / SHULKER_SLOTS) };
}

/** 48,3 → „48 %“, 0,4 → „< 1 %“ */
export const shareText = (p: number) => p > 0 && p < 1 ? '< 1 %' : `${Math.round(p)} %`;

export const boxText = (n: number) => n === 1 ? '1 Shulkerkiste' : `${fmt(n)} Shulkerkisten`;

export function materialText(R: BuildResult, title: string): string {
  const m = materialSummary(R);
  return `${title} ${R.W}×${R.D}×${R.H}\n`
    + m.items.map(({ id, n }) => `${fmt(n)}× ${blockInfo(id).de} (${stacks(n)}) – ${fullId(id)}`).join('\n')
    + `\nGesamt: ${fmt(m.total)} Blöcke, ${stackText(m.slots)}, ${boxText(m.boxes)}`;
}

/** Blöcke einer Ebene nach Blockart, meistgebrauchte zuerst */
export function layerCounts(R: BuildResult, layer: number): [id: string, n: number][] {
  const { W, D, grid, pal } = R, cnt = new Map<string, number>();
  for (let i = 0; i < W * D; i++) {
    const v = grid[layer * W * D + i];
    if (v) { const id = pal[v]!; cnt.set(id, (cnt.get(id) ?? 0) + 1); }
  }
  return group(cnt);
}
