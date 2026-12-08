<script lang="ts">
  /*
   * Blockauswahl als Bildchen mit Pixelmuster: zuerst die Blöcke der Figur, dann der Katalog in Gruppen, mit Suche.
   * Rechtsklick oder Ziehen nach links legt einen Block in die eigene Palette.
   */
  import { CATALOG } from '../../core/blocks';
  import { blockInfo } from '../../core/blockinfo';
  import { brush, useBlock } from '../../lib/brush.svelte';
  import { addToPalette, DRAG_TYPE, inPalette, palette, togglePalette } from '../../lib/palette.svelte';
  import BlockTile from './BlockTile.svelte';

  let { used, onclose }: { used: string[]; onclose: () => void } = $props();

  let q = $state('');
  const match = (id: string) => !q.trim() || blockInfo(id).de.toLowerCase().includes(q.trim().toLowerCase()) || id.includes(q.trim().toLowerCase());
  const groups = $derived([
    ...(used.length ? [{ label: 'In dieser Figur', ids: used }] : []),
    ...CATALOG,
  ].map(g => ({ label: g.label, ids: g.ids.filter(match) })).filter(g => g.ids.length));

  function choose(id: string) {
    useBlock(id);
    onclose();
  }
  let search: HTMLInputElement;
  $effect(() => search?.focus());
  const has = $derived(inPalette(brush.block));
  const usedMissing = $derived(used.filter(id => !palette.ids.includes(id)));
</script>

<svelte:window onkeydown={e => { if (e.key === 'Escape') onclose(); }} />

<div class="bp float" role="dialog" aria-label="Block wählen">
  <div class="bp-head">
    <BlockTile id={brush.block} size={22} />
    <b>{blockInfo(brush.block).de}</b>
    <button type="button" class="bp-star" class:on={has} aria-pressed={has} onclick={() => togglePalette(brush.block)}
      title={has ? 'Aus der Palette nehmen' : 'In die Palette legen'}>{has ? '★' : '☆'}<span class="bp-star-l">Palette</span></button>
    <button type="button" class="btn icon tiny" aria-label="Schließen" onclick={onclose}>×</button>
  </div>
  <input bind:this={search} type="search" placeholder="Block suchen, z. B. Gold" aria-label="Block suchen" bind:value={q}>
  <div class="bp-list">
    {#each groups as g (g.label)}
      <div class="bp-group">
        <div class="lbl bp-lbl">{g.label}
          {#if g.label === 'In dieser Figur' && usedMissing.length}
            <button type="button" class="linkish" onclick={() => addToPalette(usedMissing)}>alle in die Palette</button>
          {/if}
        </div>
        <div class="bp-grid">
          {#each g.ids as id (id)}
            <button type="button" class="bp-sw" class:on={id === brush.block} class:pal={palette.ids.includes(id)}
              title="{blockInfo(id).de}{palette.ids.includes(id) ? ' · in der Palette' : ''}" aria-label={blockInfo(id).de}
              draggable="true" onclick={() => choose(id)}
              oncontextmenu={e => { e.preventDefault(); togglePalette(id); }}
              ondragstart={e => { e.dataTransfer?.setData(DRAG_TYPE, id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'; }}
              ><BlockTile {id} size={26} /></button>
          {/each}
        </div>
      </div>
    {:else}
      <p class="hint">Kein Block passt zu „{q}“.</p>
    {/each}
  </div>
  <p class="hint bp-tip">Rechtsklick oder nach links in die Palette ziehen legt einen Block in deine Palette.</p>
</div>
