import { baseId, blockInfo, fullId } from './blockinfo';
import type { BuildResult } from './types';

/** 130 → „2 × 64 + 2“ */
export const stacks = (n: number) => {
  const s = Math.floor(n / 64), r = n % 64;
  return s ? (r ? `${s} × 64 + ${r}` : `${s} × 64`) : `${r}`;
};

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

export function materialText(R: BuildResult, title: string): string {
  return `${title} ${R.W}×${R.D}×${R.H}\n`
    + itemCounts(R).map(([id, n]) => `${n}× ${blockInfo(id).de} (${stacks(n)}) – ${fullId(id)}`).join('\n')
    + `\nGesamt: ${itemTotal(R)}`;
}

/** Anzahl Items (Türen und Betten einmal gezählt) */
export function itemTotal(R: BuildResult): number {
  let n = 0;
  for (const [, c] of itemCounts(R)) n += c;
  return n;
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
