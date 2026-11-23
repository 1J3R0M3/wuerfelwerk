/* Ebenenplan: Draufsicht einer Ebene, Raster mit 5er-Linien, blasse Felder zeigen die Ebene darunter */

import { blockInfo } from '../core/blockinfo';
import type { BuildResult } from '../core/types';
import { shade, type Theme } from './canvas';

/** Platz für die Beschriftung oben und links */
export const LAB = 26;

export const planCellSize = (avail: number, W: number) => Math.max(9, Math.min(28, Math.floor((avail - LAB - 4) / W)));
export const planSize = (R: BuildResult, c: number) => ({ w: LAB + R.W * c + 2, h: LAB + R.D * c + 2 });

export function drawPlan(ctx: CanvasRenderingContext2D, R: BuildResult, layer: number, c: number, hover: { x: number; z: number } | null, th: Theme) {
  const { W, D, grid, pal } = R, { w, h } = planSize(R, c);
  ctx.clearRect(0, 0, w, h);
  // Grundraster
  ctx.fillStyle = th.grid;
  ctx.fillRect(LAB, LAB, W * c, D * c);
  ctx.fillStyle = th.canvas;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) ctx.fillRect(LAB + x * c + 1, LAB + z * c + 1, c - 1, c - 1);
  const L = layer;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const px = LAB + x * c + 1, pz = LAB + z * c + 1, v = grid[(L * D + z) * W + x];
    if (v) {
      ctx.fillStyle = shade(blockInfo(pal[v]!).hex, 1);
      ctx.fillRect(px, pz, c - 1, c - 1);
      if (c >= 12) {
        ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(px, pz, c - 1, 2); ctx.fillRect(px, pz, 2, c - 1);
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(px, pz + c - 3, c - 1, 2); ctx.fillRect(px + c - 3, pz, 2, c - 1);
      }
    } else if (L > 0) {
      const u = grid[((L - 1) * D + z) * W + x];
      if (u) {
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = shade(blockInfo(pal[u]!).hex, 1);
        ctx.fillRect(px, pz, c - 1, c - 1);
        ctx.globalAlpha = 1;
      }
    }
  }
  // 5er-Linien zum Abzählen
  ctx.strokeStyle = th.gridStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 5) { ctx.moveTo(LAB + x * c + 0.5, LAB); ctx.lineTo(LAB + x * c + 0.5, LAB + D * c); }
  for (let z = 0; z <= D; z += 5) { ctx.moveTo(LAB, LAB + z * c + 0.5); ctx.lineTo(LAB + W * c, LAB + z * c + 0.5); }
  ctx.stroke();
  ctx.strokeRect(LAB + 0.5, LAB + 0.5, W * c, D * c);
  // Beschriftung
  ctx.fillStyle = th.muted;
  ctx.font = `500 ${c >= 14 ? 10 : 9}px ${th.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const every = c >= 16 ? 1 : c >= 11 ? 2 : 5;
  for (let x = 0; x < W; x++) if ((x + 1) % every === 0 || x === 0) ctx.fillText(String(x + 1), LAB + x * c + c / 2, LAB / 2);
  ctx.textAlign = 'right';
  for (let z = 0; z < D; z++) if ((z + 1) % every === 0 || z === 0) ctx.fillText(String(z + 1), LAB - 5, LAB + z * c + c / 2);
  if (hover && hover.x < W && hover.z < D) {
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(LAB + hover.x * c + 1, LAB + hover.z * c + 1, c - 1, c - 1);
  }
}
