/* 3D-Ansicht: Blöcke nach Tiefe sortiert zeichnen (Maleralgorithmus), verdeckte Flächen weglassen */

import { GROUND } from '../core/blocks';
import { blockInfo } from '../core/blockinfo';
import { hash3 } from '../core/noise';
import type { BuildResult } from '../core/types';
import { shade, type Theme } from './canvas';

export interface View { yaw: number; pitch: number; zoom: number }

export interface IsoOptions {
  view: View;
  /** Flachland-Welt um die Statue */
  world: boolean;
  /** nur bis zu dieser Ebene zeigen, sonst null */
  cutLayer: number | null;
}

/** Blick von Nordosten: eine nach Norden schauende Figur zeigt ihr Gesicht */
export const DEFAULT_VIEW: View = { yaw: -0.62, pitch: 0.5, zoom: 1 };
export const clampPitch = (p: number) => Math.max(0.12, Math.min(1.3, p));

/** kleinster Bildausschnitt (Raumdiagonale in Blöcken): ein leeres oder winziges Bauwerk füllt nicht das ganze Bild */
export const MIN_FRAME = 12;

/**
 * Wonach sich der Bildausschnitt richtet. Mit Änderungen von Hand nach dem gebauten Raster (base): so springt
 * das Bild nicht, wenn Blöcke dazukommen. Ein eigenes Bauwerk ist ohne die Änderungen aber leer (1 × 1 × 1),
 * dann zählt das Ergebnis R. Sonst wäre die Ansicht riesig vergrößert und Zoomen bewirkte nichts Sichtbares.
 */
export function viewFrame(base: BuildResult | undefined, R: BuildResult): BuildResult {
  return base && base.total > 0 ? base : R;
}

/** Pixel je Block: das Bauwerk (W × H × D) passt mit etwas Rand ins Bild, zoom vergrößert */
export function blockScale(w: number, h: number, W: number, H: number, D: number, zoom: number) {
  return Math.min(w, h) * 0.47 / (0.5 * Math.max(MIN_FRAME, Math.hypot(W, H, D))) * zoom;
}

type Pt = [number, number];

export function drawIso(ctx: CanvasRenderingContext2D, w: number, h: number, R: BuildResult, o: IsoOptions, th: Theme) {
  const { view } = o, cut = o.cutLayer !== null;
  if (o.world) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, th.skyTop);
    sky.addColorStop(1, th.skyBottom);
    ctx.fillStyle = sky;
  } else ctx.fillStyle = th.canvas;
  ctx.fillRect(0, 0, w, h);

  const { W, H, D, grid, pal } = R;
  const maxY = cut ? o.cutLayer! : H - 1;
  const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const mx = W / 2, my = H / 2, mz = D / 2;
  const s = blockScale(w, h, W, H, D, view.zoom);
  const ox = w / 2, oy = h / 2 + 6;
  const P = (x: number, y: number, z: number): Pt => {
    x -= mx; y -= my; z -= mz;
    // ox − …: von Norden gesehen liegt Osten links, wie im Spiel (früher war das Bild gespiegelt)
    const xr = x * cy - z * sy, zr = x * sy + z * cy;
    return [ox - xr * s, oy - (y * cp + zr * sp) * s];
  };
  const filled = (x: number, y: number, z: number) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y <= maxY && grid[(y * D + z) * W + x] !== 0;
  const sides = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([nx, nz]) => ({ nx, nz, vis: nx * sy + nz * cy < -1e-6, f: 0.74 + 0.15 * (nx * cy - nz * sy) }));

  const quad = (q: Pt[], fill: string, stroke: string | null, lw?: number) => {
    ctx.beginPath();
    ctx.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke || fill;
    ctx.lineWidth = lw ?? (stroke ? 1 : 0.6);
    ctx.stroke();
  };

  if (o.world) {
    // Flachland: eine Grasschicht, zwei Schichten Erde, Grundgestein – rundherum ein Stück Welt
    const pad = 10, x0 = -pad, x1 = W + pad, z0 = -pad, z1 = D + pad;
    const vary = (x: number, z: number, salt: number) => 0.93 + 0.12 * hash3(x, salt, z, 11);
    const line = s >= 6 ? 'rgba(0,0,0,.10)' : null;
    const layers: [number, string, boolean][] = [[-1, GROUND.dirt, true], [-2, GROUND.dirt, false], [-3, GROUND.dirt, false], [-4, GROUND.bedrock, false]];
    for (const sd of sides) {
      if (!sd.vis) continue;
      for (const [y, hex, grassTop] of layers) {
        const along = sd.nx ? [z0, z1] : [x0, x1];
        for (let t = along[0]; t < along[1]; t++) {
          const x = sd.nx ? (sd.nx > 0 ? x1 : x0) : t, z = sd.nz ? (sd.nz > 0 ? z1 : z0) : t;
          const q = sd.nx ? [P(x, y, z), P(x, y, z + 1), P(x, y + 1, z + 1), P(x, y + 1, z)] : [P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z)];
          quad(q, shade(hex, sd.f * vary(t, y, sd.nx * 3 + sd.nz)), line);
          if (grassTop) {
            const g2 = sd.nx ? [P(x, y + 0.8, z), P(x, y + 0.8, z + 1), P(x, y + 1, z + 1), P(x, y + 1, z)] : [P(x, y + 0.8, z), P(x + 1, y + 0.8, z), P(x + 1, y + 1, z), P(x, y + 1, z)];
            quad(g2, shade(GROUND.grass, sd.f * 0.95), null);
          }
        }
      }
    }
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++)
      quad([P(x, 0, z), P(x + 1, 0, z), P(x + 1, 0, z + 1), P(x, 0, z + 1)], shade(GROUND.grass, vary(x, z, 0)), line);
  }

  // Schatten
  const g = P(W / 2, 0, D / 2), rx = s * Math.max(W, D) * 0.62;
  ctx.fillStyle = o.world ? 'rgba(0,0,0,.16)' : th.shadow;
  ctx.beginPath();
  ctx.ellipse(g[0], g[1], rx, rx * sp * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  const cols = pal.map(id => id ? { top: shade(blockInfo(id).hex, 1.0), side: sides.map(sd => shade(blockInfo(id).hex, sd.f)) } : null);
  const list: [depth: number, x: number, y: number, z: number, p: number, mask: number][] = [];
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const p = grid[(y * D + z) * W + x];
    if (!p) continue;
    let mask = 0;
    if (!filled(x, y + 1, z)) mask |= 16;
    for (let i = 0; i < 4; i++) { const sd = sides[i]; if (sd.vis && !filled(x + sd.nx, y, z + sd.nz)) mask |= 1 << i; }
    if (mask) { const cx = x + 0.5 - mx, cy2 = y + 0.5 - my, cz = z + 0.5 - mz; list.push([(cx * sy + cz * cy) * cp - cy2 * sp, x, y, z, p, mask]); }
  }
  list.sort((a, b) => b[0] - a[0]);
  const edges = s >= 5;
  ctx.lineJoin = 'round';
  for (const [, x, y, z, p, mask] of list) {
    const c = cols[p]!;
    for (let i = 0; i < 4; i++) if (mask & (1 << i)) {
      const sd = sides[i];
      let q: Pt[];
      if (sd.nx === 1) q = [P(x + 1, y, z), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z)];
      else if (sd.nx === -1) q = [P(x, y, z), P(x, y, z + 1), P(x, y + 1, z + 1), P(x, y + 1, z)];
      else if (sd.nz === 1) q = [P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)];
      else q = [P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z)];
      quad(q, c.side[i], edges ? th.edge : null, edges ? 1 : 0.6);
    }
    if (mask & 16) {
      const q = [P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)];
      const cur = cut && y === maxY;
      quad(q, c.top, cur ? th.accent : edges ? th.edge : null, cur ? 1.4 : edges ? 1 : 0.6);
    }
  }
}
