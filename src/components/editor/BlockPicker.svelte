<script lang="ts">
  /* Blockauswahl als Bildchen mit Pixelmuster: zuerst die Blöcke der Figur, dann der Katalog in Gruppen, mit Suche */
  import { CATALOG } from '../../core/blocks';
  import { blockInfo } from '../../core/blockinfo';
  import { brush } from '../../lib/brush.svelte';
  import BlockTile from './BlockTile.svelte';

  let { used, onclose }: { used: string[]; onclose: () => void } = $props();

  let q = $state('');
  const match = (id: string) => !q.trim() || blockInfo(id).de.toLowerCase().includes(q.trim().toLowerCase()) || id.includes(q.trim().toLowerCase());
  const groups = $derived([
    ...(used.length ? [{ label: 'In dieser Figur', ids: used }] : []),
    ...CATALOG,
  ].map(g => ({ label: g.label, ids: g.ids.filter(match) })).filter(g => g.ids.length));

  function choose(id: string) {
    brush.block = id;
    onclose();
  }
  let search: HTMLInputElement;
  $effect(() => search?.focus());
</script>

<svelte:window onkeydown={e => { if (e.key === 'Escape') onclose(); }} />

<div class="bp float" role="dialog" aria-label="Block wählen">
  <div class="bp-head">
    <BlockTile id={brush.block} size={22} />
    <b>{blockInfo(brush.block).de}</b>
    <button type="button" class="btn icon tiny" aria-label="Schließen" onclick={onclose}>×</button>
  </div>
  <input bind:this={search} type="search" placeholder="Block suchen, z. B. Gold" aria-label="Block suchen" bind:value={q}>
  <div class="bp-list">
    {#each groups as g (g.label)}
      <div class="bp-group">
        <div class="lbl">{g.label}</div>
        <div class="bp-grid">
          {#each g.ids as id (id)}
            <button type="button" class="bp-sw" class:on={id === brush.block} title={blockInfo(id).de}
              aria-label={blockInfo(id).de} onclick={() => choose(id)}><BlockTile {id} size={26} /></button>
          {/each}
        </div>
      </div>
    {:else}
      <p class="hint">Kein Block passt zu „{q}“.</p>
    {/each}
  </div>
</div>
