<script lang="ts">
  /*
   * Werkzeugleiste links im Editor, aufgebaut wie in Voxel-Editoren:
   * Werkzeug (Setzen, Malen, Entfernen, Pipette) × Pinselform (Einzeln, Quader, Kugel, Linie), dazu Spiegeln
   * und der Pinselblock. Bei Tier-Vorlagen kommt „Wählen“ für die Grundformen dazu.
   * Darunter die eigene Palette wie in GIMP: Klick wählt, Ziehen ordnet um, Rechtsklick entfernt,
   * Kacheln aus der Blockauswahl lassen sich hineinziehen.
   */
  import { blockInfo } from '../../core/blockinfo';
  import { BLOCK_TOOLS, brush, BRUSH_SHAPES, isBlockTool, setTool, useBlock, type BrushShape, type Tool } from '../../lib/brush.svelte';
  import { addToPalette, DRAG_TYPE, inPalette, moveInPalette, palette, removeFromPalette } from '../../lib/palette.svelte';
  import { editor } from '../../lib/editor.svelte';
  import BlockPicker from './BlockPicker.svelte';
  import BlockTile from './BlockTile.svelte';

  let { blocksOnly, used }: { blocksOnly: boolean; used: string[] } = $props();

  const ICON: Record<Tool | BrushShape | 'mirror', string> = {
    select: 'M5 2.5 15.5 9l-4.6 1.3 2.6 5.2-2.2 1.1-2.6-5.2L5 14.5Z',
    add: 'M3.5 3.5h13v13h-13ZM10 6.5v7M6.5 10h7',
    paint: 'M15 2.5 17.5 5 10 12.5 7.5 10ZM7 10.5l-2.8 2.8c-.9 2.4.4 4 2.8 3.2l2.8-2.8',
    erase: 'M2.8 12.6 10 5.4l5.6 5.6-5.4 5.5H6.7ZM9 16.5h8.5',
    pick: 'M13.5 2.8 17.2 6.5 15 8.7 11.3 5ZM12.2 6 4 14.2V16h1.8L14 7.8',
    block: 'M10 3.5 15.5 6.5v6.5L10 16l-5.5-3V6.5ZM4.5 6.5 10 9.5l5.5-3M10 9.5V16',
    box: 'M2.5 7.5h11l4-4h-11ZM2.5 7.5v9h11v-9M13.5 16.5l4-4v-9',
    sphere: 'M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14ZM3 10c2.5 2.6 11.5 2.6 14 0M10 3c-3 3.5-3 10.5 0 14',
    line: 'M6 14 14 6M2.5 13.5h4v4h-4ZM13.5 2.5h4v4h-4Z',
    mirror: 'M10 2v16M7.5 5.5 3 10l4.5 4.5ZM12.5 5.5 17 10l-4.5 4.5Z',
  };

  let picker = $state(false);

  function choose(t: Tool) {
    setTool(t);
    // Block-Werkzeuge brauchen die Blöcke, nicht die glatten Formen
    if (isBlockTool(t)) { editor.shapes = false; if (!blocksOnly) editor.tab = 'blocks'; }
    else if (editor.tab === 'blocks') editor.tab = 'parts';
  }
  function shape(sh: BrushShape) {
    brush.shape = sh;
    if (!isBlockTool(brush.tool) || brush.tool === 'pick') choose('add');
  }
  const shapesOff = $derived(!isBlockTool(brush.tool) || brush.tool === 'pick');

  /* Ziehen in der Palette: wohin die Kachel fällt (Index vor dem Verschieben) */
  let dropAt = $state<number | null>(null);
  function over(e: DragEvent, i: number) {
    if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    dropAt = i;
  }
  function drop(e: DragEvent, i: number) {
    const id = e.dataTransfer?.getData(DRAG_TYPE);
    dropAt = null;
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    moveInPalette(id, i);
  }
  const has = $derived(inPalette(brush.block));
</script>

<nav class="rail float" aria-label="Werkzeuge">
  {#if !blocksOnly}
    <button type="button" class="rail-btn" class:on={brush.tool === 'select'} aria-pressed={brush.tool === 'select'}
      title="Wählen: Grundformen der Vorlage anklicken, ziehen, an den Quadraten vergrößern (V)" onclick={() => choose('select')}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON.select} /></svg><span>Wählen</span>
    </button>
  {/if}
  <!-- Block-Werkzeuge nur für Bauwerke; Figuren ändert man über ihre Formen -->
  {#if blocksOnly}
  <div class="rail-lbl" class:first={blocksOnly}>Werkzeug</div>
  {#each BLOCK_TOOLS as [t, label, hint, key] (t)}
    <button type="button" class="rail-btn" class:on={brush.tool === t} aria-pressed={brush.tool === t}
      title="{label}: {hint} ({key})" onclick={() => choose(t)}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON[t]} /></svg><span>{label}</span>
    </button>
  {/each}
  <div class="rail-lbl">Form</div>
  <div class="rail-grid" class:off={shapesOff}>
    {#each BRUSH_SHAPES as [sh, label, hint, key] (sh)}
      <button type="button" class="rail-btn sq" class:on={brush.shape === sh && !shapesOff} aria-pressed={brush.shape === sh}
        title="{label}: {hint} ({key})" aria-label={label} onclick={() => shape(sh)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON[sh]} /></svg>
      </button>
    {/each}
  </div>
  <button type="button" class="rail-btn" class:on={brush.mirror} aria-pressed={brush.mirror}
    title="Spiegeln: links und rechts gleich bauen (X)" onclick={() => (brush.mirror = !brush.mirror)}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d={ICON.mirror} /></svg><span>Spiegeln</span>
  </button>
  <button type="button" class="rail-btn rail-block" title="Pinselblock: {blockInfo(brush.block).de}. Klicken zum Wechseln."
    aria-expanded={picker} onclick={() => (picker = !picker)}>
    <BlockTile id={brush.block} size={26} /><span>Block</span>
  </button>
  <div class="rail-lbl">Palette</div>
  <div class="rail-pal" role="group" aria-label="Meine Palette"
    ondragover={e => over(e, palette.ids.length)} ondrop={e => drop(e, palette.ids.length)} ondragleave={() => (dropAt = null)}>
    {#each palette.ids as id, i (id)}
      <button type="button" class="pal-sw" class:on={brush.block === id} class:drop={dropAt === i}
        draggable="true" title="{blockInfo(id).de} · Ziehen ordnet um, Rechtsklick entfernt" aria-label={blockInfo(id).de}
        aria-pressed={brush.block === id} onclick={() => useBlock(id)}
        oncontextmenu={e => { e.preventDefault(); removeFromPalette(id); }}
        ondragstart={e => { e.dataTransfer?.setData(DRAG_TYPE, id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
        ondragover={e => over(e, i)} ondrop={e => drop(e, i)} ondragend={() => (dropAt = null)}>
        <BlockTile {id} size={22} />
      </button>
    {/each}
    <button type="button" class="pal-sw pal-add" class:drop={dropAt === palette.ids.length} disabled={has}
      title={has ? 'Der Pinselblock ist schon in der Palette' : `${blockInfo(brush.block).de} in die Palette legen`}
      aria-label="Pinselblock in die Palette legen" onclick={() => addToPalette([brush.block])}>+</button>
  </div>
  {/if}
</nav>
{#if picker}<BlockPicker {used} onclose={() => (picker = false)} />{/if}
