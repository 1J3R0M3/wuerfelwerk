<script lang="ts">
  import { isBlock } from '../core/blocks';
  import { blockInfo } from '../core/blockinfo';
  import { settings } from '../lib/state.svelte';
  import BlockOptions from './BlockOptions.svelte';

  /** Körperteile der aktuellen Figur: [Name, Standard-Block] */
  let { roles, hint, open = false }: { roles: [string, string][]; hint: string; open?: boolean } = $props();

  const chosen = (label: string) => isBlock(settings.swaps[label]) ? settings.swaps[label] : '';
  const changed = $derived(roles.filter(([label]) => chosen(label)).length);

  function set(label: string, id: string) {
    if (id) settings.swaps[label] = id;
    else delete settings.swaps[label];
  }
</script>

<details class="grp swaps" {open}>
  <summary><span class="lbl">Blöcke selbst wählen</span><span class="count">{changed ? `${changed} geändert` : ''}</span></summary>
  <p class="hint">{hint}</p>
  <div class="swap-list">
    {#each roles as [label, def], n (label)}
      {@const to = chosen(label)}
      <div class="swap" class:changed={!!to}>
        <div class="swap-h"><i class="sw" style:background={blockInfo(to || def).hex}></i><span>{label}</span></div>
        <select id="swap-{n}" aria-label="Block für {label}" value={to} onchange={e => set(label, e.currentTarget.value)}>
          <option value="">Standard: {blockInfo(def).de}</option>
          <BlockOptions />
        </select>
      </div>
    {/each}
  </div>
  <button type="button" class="btn small" hidden={!changed} onclick={() => (settings.swaps = {})}>Alle auf Standard</button>
</details>
