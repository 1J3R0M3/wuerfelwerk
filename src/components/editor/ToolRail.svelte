<script lang="ts">
  /*
   * Werkzeugleiste links im Editor: Auswählen, neue Formen, Block-Werkzeuge und der Pinselblock.
   * Bei Bauwerken und 3D-Modellen gibt es nur die Block-Werkzeuge.
   */
  import { SHAPES } from '../../core/editor/doc';
  import { blockInfo } from '../../core/blockinfo';
  import { BLOCK_TOOLS, brush, isBlockTool, setTool, type Tool } from '../../lib/brush.svelte';
  import { addPart, editor } from '../../lib/editor.svelte';
  import BlockPicker from './BlockPicker.svelte';

  let { blocksOnly, used }: { blocksOnly: boolean; used: string[] } = $props();

  const ICON: Record<Tool, string> = {
    select: 'M5 2.5 15.5 9l-4.6 1.3 2.6 5.2-2.2 1.1-2.6-5.2L5 14.5Z',
    add: 'M3.5 3.5h13v13h-13ZM10 6.5v7M6.5 10h7',
    paint: 'M15 2.5 17.5 5 10 12.5 7.5 10ZM7 10.5l-2.8 2.8c-.9 2.4.4 4 2.8 3.2l2.8-2.8',
    erase: 'M2.8 12.6 10 5.4l5.6 5.6-5.4 5.5H6.7ZM9 16.5h8.5',
    pick: 'M13.5 2.8 17.2 6.5 15 8.7 11.3 5ZM12.2 6 4 14.2V16h1.8L14 7.8',
  };

  let picker = $state(false);

  function choose(t: Tool) {
    setTool(t);
    // Block-Werkzeuge brauchen die Blöcke, nicht die glatten Formen
    if (isBlockTool(t)) { editor.shapes = false; if (!blocksOnly) editor.tab = 'blocks'; }
    else if (editor.tab === 'blocks') editor.tab = 'parts';
  }
</script>

<nav class="rail float" aria-label="Werkzeuge">
  {#if !blocksOnly}
    <button type="button" class="rail-btn" class:on={brush.tool === 'select'} aria-pressed={brush.tool === 'select'}
      title="Auswählen: Teile anklicken, ziehen, an den Quadraten vergrößern (V)" onclick={() => choose('select')}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON.select} /></svg><span>Wählen</span>
    </button>
    <div class="rail-lbl">Formen</div>
    {#each SHAPES as s (s.kind)}
      <button type="button" class="rail-btn" title="{s.label} hinzufügen: {s.hint}" onclick={() => { addPart(s.kind); choose('select'); }}>
        <i class="sh sh-{s.kind}"></i><span>{s.label}</span>
      </button>
    {/each}
    <div class="rail-lbl">Blöcke</div>
  {/if}
  {#each BLOCK_TOOLS as [t, label, hint, key] (t)}
    <button type="button" class="rail-btn" class:on={brush.tool === t} aria-pressed={brush.tool === t}
      title="{label}: {hint} ({key})" onclick={() => choose(t)}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON[t]} /></svg><span>{label}</span>
    </button>
  {/each}
  <button type="button" class="rail-btn rail-block" title="Pinselblock: {blockInfo(brush.block).de}. Klicken zum Wechseln."
    aria-expanded={picker} onclick={() => (picker = !picker)}>
    <i class="sw big" style:background={blockInfo(brush.block).hex}></i><span>Block</span>
  </button>
</nav>
{#if picker}<BlockPicker {used} onclose={() => (picker = false)} />{/if}
