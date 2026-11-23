<script lang="ts">
  import { blockInfo, fullId } from '../core/blockinfo';
  import { layerCounts } from '../core/materials';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { LAB, drawPlan, planCellSize, planSize } from '../render/plan';
  import { theme } from '../lib/state.svelte';

  interface Props { R: BuildResult; layer: number; animal: string; compass: string }
  let { R, layer = $bindable(), animal, compass }: Props = $props();

  let canvas: HTMLCanvasElement;
  let boxW = $state(0);
  let hover = $state<{ x: number; z: number } | null>(null);

  const cell = $derived(planCellSize(boxW - 12, R.W));
  const chips = $derived(layerCounts(R, layer));
  const n = $derived(chips.reduce((a, c) => a + c[1], 0));
  const info = $derived.by(() => {
    if (!hover || hover.x >= R.W || hover.z >= R.D) return null;
    const v = R.grid[(layer * R.D + hover.z) * R.W + hover.x];
    return { ...hover, id: v ? R.pal[v] : null };
  });

  $effect(() => {
    void theme.tick;
    if (!boxW || !canvas) return;
    const { w, h } = planSize(R, cell);
    drawPlan(fitCanvas(canvas, w, h), R, layer, cell, hover, readTheme());
  });

  const setLayer = (v: number) => { layer = Math.max(0, Math.min(R.H - 1, v)); };
  function cellAt(e: PointerEvent) {
    const r = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - r.left - LAB) / cell), z = Math.floor((e.clientY - r.top - LAB) / cell);
    return x >= 0 && z >= 0 && x < R.W && z < R.D ? { x, z } : null;
  }
  function move(e: PointerEvent) {
    const c = cellAt(e);
    if (c?.x !== hover?.x || c?.z !== hover?.z) hover = c;
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); setLayer(layer + 1); }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); setLayer(layer - 1); }
  }
</script>

<article class="card">
  <div class="card-h">
    <h2>Ebenenplan</h2>
    <span class="badge">{compass}</span>
  </div>
  <div class="layer-title">
    <strong>Ebene {layer + 1} von {R.H}</strong>
    <span class="muted">{n} Blöcke · {layer < R.pedH ? 'Sockel' : animal} · Höhe ~{layer}</span>
  </div>
  <div class="layer-nav">
    <button type="button" class="btn icon" aria-label="Eine Ebene tiefer" onclick={() => setLayer(layer - 1)}>▼</button>
    <input type="range" min="0" max={R.H - 1} step="1" aria-label="Ebene wählen" value={layer} oninput={e => setLayer(+e.currentTarget.value)}>
    <button type="button" class="btn icon" aria-label="Eine Ebene höher" onclick={() => setLayer(layer + 1)}>▲</button>
  </div>
  <div class="planbox" bind:clientWidth={boxW}>
    <canvas bind:this={canvas} tabindex="0" aria-label="Draufsicht der aktuellen Ebene. Pfeiltasten hoch und runter wechseln die Ebene."
      onkeydown={key} onpointermove={move} onpointerdown={e => (hover = cellAt(e))}
      onpointerleave={e => { if (e.pointerType === 'mouse') hover = null; }}></canvas>
  </div>
  <p class="info">
    {#if info}
      Spalte <b>{info.x + 1}</b> · Reihe <b>{info.z + 1}</b> ·
      {#if info.id}<b>{blockInfo(info.id).de}</b> <span class="mono">{fullId(info.id)}</span>{:else}leer{/if}
    {:else}
      Tippe auf ein Feld, um den Block zu sehen. Blasse Felder zeigen die Ebene darunter.
    {/if}
  </p>
  <ul class="chips" aria-label="Blöcke in dieser Ebene">
    {#each chips as [id, c] (id)}
      <li><i class="sw" style:background={blockInfo(id).hex}></i>{blockInfo(id).de} <b>{c}</b></li>
    {/each}
  </ul>
</article>
