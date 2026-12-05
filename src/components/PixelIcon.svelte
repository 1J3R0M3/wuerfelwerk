<script lang="ts">
  import { ICONS, pixelRuns, type IconName } from '../lib/icons';

  /** size: Breite in CSS-Pixeln; ganzzahlige Vielfache der Pixelzahl bleiben gestochen scharf */
  let { name, size = 24 }: { name: IconName; size?: number } = $props();

  const art = $derived(ICONS[name]);
  const runs = $derived(pixelRuns(art));
  const w = $derived(art.rows[0].length);
  const h = $derived(art.rows.length);
</script>

<svg class="px" width={size} height={size * h / w} viewBox="0 0 {w} {h}" shape-rendering="crispEdges" aria-hidden="true">
  {#each runs as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />{/each}
</svg>
