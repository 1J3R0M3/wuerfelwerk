<script lang="ts">
  /* Werkzeugleiste des Block-Pinsels über der 3D-Ansicht: Werkzeug, Block, Rückgängig, Zahl der Änderungen */
  import { BLOCKS } from '../core/blocks';
  import { blockInfo } from '../core/blockinfo';
  import { brush, canRedo, canUndo, discard, redo, setTool, TOOLS, undo, type BrushCtx, type Tool } from '../lib/brush.svelte';
  import { editor } from '../lib/editor.svelte';
  import BlockOptions from './BlockOptions.svelte';
  import BlockSwatch from './BlockSwatch.svelte';
  import Segmented from './Segmented.svelte';

  let { ctx, webgl }: { ctx: BrushCtx | null; webgl: boolean } = $props();

  const n = $derived(ctx ? Object.keys(ctx.edits).length : 0);
  // Blöcke, die schon im Bauwerk stecken, häufigste zuerst: meist will man genau die
  const used = $derived(ctx ? Object.entries(ctx.R.counts).sort((a, b) => b[1] - a[1]).map(e => e[0]) : []);
  const known = $derived(used.includes(brush.block) || Object.hasOwn(BLOCKS, brush.block));
  const info = $derived(blockInfo(brush.block));

  const HINT: Record<Tool, string> = {
    add: 'Klick auf eine Fläche setzt davor einen Block, Ziehen mehrere in derselben Ebene.',
    paint: 'Klicken oder Ziehen übermalt Blöcke.',
    erase: 'Klicken oder Ziehen nimmt Blöcke weg.',
    pick: 'Klick auf einen Block macht ihn zum Pinselblock.',
  };

  function key(e: KeyboardEvent) {
    if (!brush.on || editor.open || !ctx) return;
    if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(ctx); else undo(ctx); }
    else if (ctrl && k === 'y') { e.preventDefault(); redo(ctx); }
    else if (!ctrl && !e.altKey && ['1', '2', '3', '4'].includes(k)) { e.preventDefault(); setTool(TOOLS[Number(k) - 1][0]); }
    else if (k === 'escape') brush.on = false;
  }
</script>

<svelte:window onkeydown={key} />

<div class="brushbar" role="toolbar" aria-label="Block-Pinsel">
  <Segmented name="brush-tool" label="Werkzeug" options={TOOLS.map(([v, l]) => [v, l] as [Tool, string])} value={brush.tool} onchange={setTool} />
  <label class="brush-block" title="Pinselblock">
    <BlockSwatch hex={info.hex} size={22} />
    <select aria-label="Pinselblock" value={brush.block} onchange={e => (brush.block = e.currentTarget.value)}>
      {#if !known}<option value={brush.block}>{info.de}</option>{/if}
      {#if used.length}
        <optgroup label="In diesem Bauwerk">
          {#each used as id (id)}<option value={id}>{blockInfo(id).de}</option>{/each}
        </optgroup>
      {/if}
      <BlockOptions />
    </select>
  </label>
  <span class="brush-hist">
    <button type="button" class="btn icon" title="Rückgängig (Strg+Z)" aria-label="Rückgängig" disabled={!canUndo(ctx)} onclick={() => ctx && undo(ctx)}>↶</button>
    <button type="button" class="btn icon" title="Wiederholen (Strg+Y)" aria-label="Wiederholen" disabled={!canRedo(ctx)} onclick={() => ctx && redo(ctx)}>↷</button>
  </span>
  <span class="brush-count muted">
    {n ? `${n} ${n === 1 ? 'Block' : 'Blöcke'} geändert` : 'noch nichts geändert'}
    {#if n}<button type="button" class="linkish" title="Lässt sich rückgängig machen" onclick={() => ctx && discard(ctx)}>alle verwerfen</button>{/if}
  </span>
</div>
<p class="brush-hint">
  {#if !ctx}Mit diesen Einstellungen gibt es nichts zu bemalen.
  {:else if !webgl}Die 3D-Ansicht braucht dafür WebGL. Im Ebenenplan geht der Pinsel trotzdem.
  {:else}{HINT[brush.tool]} <span class="muted">Rechte Maustaste dreht · Alt+Klick nimmt einen Block auf · 1–4 wechselt das Werkzeug</span>{/if}
</p>
