import { fullId } from './blockinfo';
import type { BuildResult } from './types';

/**
 * Minecraft-Befehle, Ebene für Ebene. Gleiche Blöcke werden zu fill-Rechtecken zusammengefasst.
 * Die Nordwest-Ecke von Ebene 1 liegt bei ~1 ~ ~1.
 */
export function buildCommands(R: BuildResult, slash: boolean): string[] {
  const { W, H, D, grid, pal } = R, used = new Uint8Array(W * D), out: string[] = [], pre = slash ? '/' : '';
  const t = (v: number) => v ? '~' + v : '~';
  for (let y = 0; y < H; y++) {
    used.fill(0);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const v = grid[(y * D + z) * W + x];
      if (!v || used[z * W + x]) continue;
      let x1 = x;
      while (x1 + 1 < W && grid[(y * D + z) * W + x1 + 1] === v && !used[z * W + x1 + 1]) x1++;
      let z1 = z;
      grow: while (z1 + 1 < D) {
        for (let xx = x; xx <= x1; xx++) if (grid[(y * D + z1 + 1) * W + xx] !== v || used[(z1 + 1) * W + xx]) break grow;
        z1++;
      }
      for (let zz = z; zz <= z1; zz++) for (let xx = x; xx <= x1; xx++) used[zz * W + xx] = 1;
      const id = fullId(pal[v]!);
      out.push(x === x1 && z === z1
        ? `${pre}setblock ${t(x + 1)} ${t(y)} ${t(z + 1)} ${id}`
        : `${pre}fill ${t(x + 1)} ${t(y)} ${t(z + 1)} ${t(x1 + 1)} ${t(y)} ${t(z1 + 1)} ${id}`);
    }
  }
  return out;
}
