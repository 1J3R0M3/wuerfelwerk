/*
 * Ebenenplan: Draufsicht einer Ebene, Raster mit 5er-Linien.
 * Die Ebene darunter erscheint als gestrichelter Umriss, Blöcke ohne Block darunter sind schraffiert.
 * Links neben jeder Reihe mit Blöcken sitzt ein Kästchen zum Abhaken.
 */

import { blockInfo } from '../core/blockinfo';
import { cellKind, fmtCoord, worldX, worldZ, type Pos } from '../core/plan';
import type { BuildResult } from '../core/types';
import { shade, type Theme } from './canvas';

/** Höhe der Beschriftung oben */
const TOP = 26;
/** Breite der Spalte mit den Kästchen */
const BOX = 16;
/** Zeichenbreite der Monoschrift bei 10px, großzügig */
const CH = 6.3;

export interface PlanGeom {
  /** Kantenlänge eines Feldes */
  c: number;
  /** linke und obere Kante des Rasters */
  lx: number;
  ly: number;
  w: number;
  h: number;
  /** jede wievielte Spalte bzw. Reihe beschriftet wird */
  xStep: number;
  zStep: number;
  /** erste Spalte bzw. Reihe zusätzlich beschriften, wenn Platz bis zur nächsten Beschriftung ist */
  xFirst: boolean;
  zFirst: boolean;
}

const colLabel = (pos: Pos | null, x: number) => pos ? fmtCoord(worldX(pos, x)) : String(x + 1);
const rowLabel = (pos: Pos | null, z: number) => pos ? fmtCoord(worldZ(pos, z)) : String(z + 1);
const widest = (n: number, f: (i: number) => string) => Math.max(f(0).length, f(n - 1).length);

export function planGeom(R: BuildResult, avail: number, pos: Pos | null): PlanGeom {
  const lx = Math.max(BOX + 26, Math.ceil(BOX + 8 + widest(R.D, z => rowLabel(pos, z)) * CH));
  const c = Math.max(9, Math.min(28, Math.floor((avail - lx - 4) / R.W)));
  const need = widest(R.W, x => colLabel(pos, x)) * CH + 4;
  const xStep = [1, 2, 5, 10, 20].find(s => s * c >= need) ?? 20;
  const zStep = c >= 12 ? 1 : c >= 10 ? 2 : 5;
  return {
    c, lx, ly: TOP, w: lx + R.W * c + 2, h: TOP + R.D * c + 2, xStep, zStep,
    xFirst: (xStep - 1) * c >= need, zFirst: (zStep - 1) * c >= 11,
  };
}

/** Feld oder Kästchen unter dem Zeiger (Koordinaten relativ zur Canvas) */
export function planHit(R: BuildResult, g: PlanGeom, px: number, py: number): { x: number; z: number } | { row: number } | null {
  const z = Math.floor((py - g.ly) / g.c);
  if (z < 0 || z >= R.D) return null;
  if (px < g.lx) return { row: z };
  const x = Math.floor((px - g.lx) / g.c);
  return x >= 0 && x < R.W ? { x, z } : null;
}

export interface PlanOptions {
  hover: { x: number; z: number } | null;
  hoverRow: number | null;
  pos: Pos | null;
  /** gleiche Blöcke wie darunter abblenden */
  changes: boolean;
  /** je Reihe: hat Blöcke */
  rows: boolean[];
  /** je Reihe: abgehakt */
  done: boolean[];
}

export function drawPlan(ctx: CanvasRenderingContext2D, R: BuildResult, layer: number, g: PlanGeom, o: PlanOptions, th: Theme) {
  const { W, D, grid, pal } = R, { c, lx, ly, w, h } = g, L = layer;
  const below = (x: number, z: number) => L > 0 && x >= 0 && z >= 0 && x < W && z < D ? grid[((L - 1) * D + z) * W + x] : 0;
  ctx.clearRect(0, 0, w, h);
  // Grundraster
  ctx.fillStyle = th.grid;
  ctx.fillRect(lx, ly, W * c, D * c);
  ctx.fillStyle = th.canvas;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) ctx.fillRect(lx + x * c + 1, ly + z * c + 1, c - 1, c - 1);

  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const px = lx + x * c + 1, pz = ly + z * c + 1, v = grid[(L * D + z) * W + x];
    if (v) {
      const kind = cellKind(R, L, x, z);
      ctx.globalAlpha = o.changes && kind === 1 ? 0.22 : 1;
      ctx.fillStyle = shade(blockInfo(pal[v]!).hex, 1);
      ctx.fillRect(px, pz, c - 1, c - 1);
      if (c >= 12) {
        ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(px, pz, c - 1, 2); ctx.fillRect(px, pz, 2, c - 1);
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(px, pz + c - 3, c - 1, 2); ctx.fillRect(px + c - 3, pz, 2, c - 1);
      }
      ctx.globalAlpha = 1;
      if (kind === 3) hatch(ctx, px, pz, c - 1);
    } else {
      const u = below(x, z);
      if (u) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = shade(blockInfo(pal[u]!).hex, 1);
        ctx.fillRect(px, pz, c - 1, c - 1);
        ctx.globalAlpha = 1;
      }
    }
  }

  // abgehakte Reihen zurücknehmen
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = th.canvas;
  for (let z = 0; z < D; z++) if (o.done[z]) ctx.fillRect(lx, ly + z * c, W * c, c);
  ctx.globalAlpha = 1;

  // 5er-Linien zum Abzählen
  ctx.strokeStyle = th.gridStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 5) { ctx.moveTo(lx + x * c + 0.5, ly); ctx.lineTo(lx + x * c + 0.5, ly + D * c); }
  for (let z = 0; z <= D; z += 5) { ctx.moveTo(lx, ly + z * c + 0.5); ctx.lineTo(lx + W * c, ly + z * c + 0.5); }
  ctx.stroke();
  ctx.strokeRect(lx + 0.5, ly + 0.5, W * c, D * c);

  // Umriss der Ebene darunter: Kanten zwischen belegten und leeren Feldern
  if (L > 0) {
    ctx.beginPath();
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (!below(x, z)) continue;
      const x0 = lx + x * c + 0.5, z0 = ly + z * c + 0.5;
      if (!below(x, z - 1)) { ctx.moveTo(x0, z0); ctx.lineTo(x0 + c, z0); }
      if (!below(x, z + 1)) { ctx.moveTo(x0, z0 + c); ctx.lineTo(x0 + c, z0 + c); }
      if (!below(x - 1, z)) { ctx.moveTo(x0, z0); ctx.lineTo(x0, z0 + c); }
      if (!below(x + 1, z)) { ctx.moveTo(x0 + c, z0); ctx.lineTo(x0 + c, z0 + c); }
    }
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = th.canvas;
    ctx.lineDashOffset = 3.5;
    ctx.stroke();
    ctx.strokeStyle = th.ink;
    ctx.lineDashOffset = 0;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Beschriftung
  ctx.fillStyle = th.muted;
  ctx.font = `500 ${c >= 14 ? 10 : 9}px ${th.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const show = (i: number, step: number, first: boolean) => step === 1 || (i + 1) % step === 0 || (i === 0 && first);
  for (let x = 0; x < W; x++) if (show(x, g.xStep, g.xFirst)) ctx.fillText(colLabel(o.pos, x), lx + x * c + c / 2, ly / 2);
  ctx.textAlign = 'right';
  for (let z = 0; z < D; z++) if (show(z, g.zStep, g.zFirst)) ctx.fillText(rowLabel(o.pos, z), lx - 5, ly + z * c + c / 2);

  // Kästchen zum Abhaken
  const b = Math.max(6, Math.min(11, c - 3));
  for (let z = 0; z < D; z++) {
    if (!o.rows[z]) continue;
    const bx = 3.5, by = Math.round(ly + z * c + (c - b) / 2) + 0.5, hot = o.hoverRow === z;
    if (o.done[z]) {
      ctx.fillStyle = th.accent;
      ctx.fillRect(bx - 0.5, by - 0.5, b + 1, b + 1);
      ctx.strokeStyle = th.canvas;
      ctx.lineWidth = b >= 9 ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + b * 0.2, by + b * 0.52);
      ctx.lineTo(bx + b * 0.42, by + b * 0.74);
      ctx.lineTo(bx + b * 0.8, by + b * 0.26);
      ctx.stroke();
    } else {
      ctx.strokeStyle = hot ? th.accent : th.gridStrong;
      ctx.lineWidth = hot ? 2 : 1.25;
      ctx.strokeRect(bx, by, b, b);
    }
  }

  if (o.hover && o.hover.x < W && o.hover.z < D) {
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(lx + o.hover.x * c + 1, ly + o.hover.z * c + 1, c - 1, c - 1);
  }
  if (o.hoverRow != null && o.rows[o.hoverRow]) {
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(lx + 0.75, ly + o.hoverRow * c + 0.75, W * c - 0.5, c - 0.5);
  }
}

/** Schräge Streifen, dunkel und hell, damit sie auf jedem Block sichtbar sind */
function hatch(ctx: CanvasRenderingContext2D, px: number, pz: number, s: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, pz, s, s);
  ctx.clip();
  const step = s >= 14 ? 6 : 5;
  for (const [col, lw, off] of [['rgba(0,0,0,.6)', 1.6, 0], ['rgba(255,255,255,.55)', 1, step / 2]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let t = -s + off; t < s; t += step) { ctx.moveTo(px + t, pz + s); ctx.lineTo(px + t + s, pz); }
    ctx.stroke();
  }
  ctx.restore();
}
