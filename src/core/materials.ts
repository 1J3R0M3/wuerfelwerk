import { BLOCKS } from './blocks';
import type { BuildResult } from './types';

/** 130 → „2 × 64 + 2“ */
export const stacks = (n: number) => {
  const s = Math.floor(n / 64), r = n % 64;
  return s ? (r ? `${s} × 64 + ${r}` : `${s} × 64`) : `${r}`;
};

/** Block-IDs, die meistgebrauchten zuerst */
export const sortedIds = (R: BuildResult) => Object.keys(R.counts).sort((a, b) => R.counts[b] - R.counts[a]);

export function materialText(R: BuildResult, title: string): string {
  return `${title} ${R.W}×${R.D}×${R.H}\n`
    + sortedIds(R).map(id => `${R.counts[id]}× ${BLOCKS[id].de} (${stacks(R.counts[id])}) – minecraft:${id}`).join('\n')
    + `\nGesamt: ${R.total}`;
}

/** Blöcke einer Ebene mit Anzahl, meistgebrauchte zuerst */
export function layerCounts(R: BuildResult, layer: number): [id: string, n: number][] {
  const { W, D, grid, pal } = R, cnt: Record<string, number> = {};
  for (let i = 0; i < W * D; i++) {
    const v = grid[layer * W * D + i];
    if (v) { const id = pal[v]!; cnt[id] = (cnt[id] || 0) + 1; }
  }
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]);
}
