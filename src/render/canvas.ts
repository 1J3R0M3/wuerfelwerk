/* Hilfen fürs Zeichnen: Farbschema aus CSS, Schattierung, scharfe Canvas auf hochauflösenden Bildschirmen */

export interface Theme {
  canvas: string; grid: string; gridStrong: string; muted: string; accent: string;
  edge: string; shadow: string; skyTop: string; skyBottom: string; fontMono: string;
}

export function readTheme(): Theme {
  const cs = getComputedStyle(document.documentElement), v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    canvas: v('--canvas'), grid: v('--grid'), gridStrong: v('--grid-strong'), muted: v('--muted'), accent: v('--accent'),
    edge: v('--edge'), shadow: v('--shadow'), skyTop: v('--sky-top'), skyBottom: v('--sky-bottom'), fontMono: v('--f-mono'),
  };
}

const rgbOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** Farbe aufhellen oder abdunkeln. Ganz dunkle Blöcke bleiben erkennbar. */
export function shade(hex: string, f: number): string {
  let [r, g, b] = rgbOf(hex);
  r = Math.max(r, 22); g = Math.max(g, 22); b = Math.max(b, 26);
  return `rgb(${Math.min(255, r * f) | 0},${Math.min(255, g * f) | 0},${Math.min(255, b * f) | 0})`;
}

export function fitCanvas(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const d = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  const ctx = cv.getContext('2d')!;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return ctx;
}
