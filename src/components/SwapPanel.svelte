<script lang="ts">
  import { BLOCKS, isBlock } from '../core/blocks';
  import { settings } from '../lib/state.svelte';
  import BlockOptions from './BlockOptions.svelte';

  /** Körperteile der aktuellen Figur: [Name, Standard-Block] */
  let { roles }: { roles: [string, string][] } = $props();

  const chosen = (label: string) => isBlock(settings.swaps[label]) ? settings.swaps[label] : '';
  const changed = $derived(roles.filter(([label]) => chosen(label)).length);

  function set(label: string, id: string) {
    if (id) settings.swaps[label] = id;
    else delete settings.swaps[label];
  }
</script>

<details class="grp swaps">
  <summary><span class="lbl">Blöcke selbst wählen</span><span class="count">{changed ? `${changed} geändert` : ''}</span></summary>
  <p class="hint">Für jeden Teil der Figur kannst du einen anderen Block nehmen. „Standard“ nutzt die Farbe aus Fell und Blockart.</p>
  <div class="swap-list">
    {#each roles as [label, def], n (label)}
      {@const to = chosen(label)}
      <div class="swap" class:changed={!!to}>
        <div class="swap-h"><i class="sw" style:background={BLOCKS[to || def].hex}></i><span>{label}</span></div>
        <select id="swap-{n}" aria-label="Block für {label}" value={to} onchange={e => set(label, e.currentTarget.value)}>
          <option value="">Standard: {BLOCKS[def].de}</option>
          <BlockOptions />
        </select>
      </div>
    {/each}
  </div>
  <button type="button" class="btn small" hidden={!changed} onclick={() => (settings.swaps = {})}>Alle auf Standard</button>
</details>
