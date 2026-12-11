<script lang="ts">
  import { isBlock } from '../core/blocks';
  import { blockInfo } from '../core/blockinfo';
  import { settings } from '../lib/state.svelte';
  import BlockOptions from './BlockOptions.svelte';

  /** Körperteile der aktuellen Figur: [Name, Standard-Block] */
  /** by: Tausch je Blockart (settings.swaps) oder je Teil der Figur (settings.partSwaps) */
  let { roles, hint, open = false, by = 'block' }: { roles: [string, string][]; hint: string; open?: boolean; by?: 'block' | 'part' } = $props();

  const map = $derived(by === 'part' ? settings.partSwaps : settings.swaps);
  const chosen = (label: string) => isBlock(map[label]) ? map[label] : '';
  const changed = $derived(roles.filter(([label]) => chosen(label)).length);

  function set(label: string, id: string) {
    if (id) map[label] = id;
    else delete map[label];
  }
</script>

<details class="grp swaps" {open}>
  <summary><span class="lbl">Materialien</span><span class="count">{changed ? `${changed} geändert` : ''}</span></summary>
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
  <button type="button" class="btn small" hidden={!changed} onclick={() => { if (by === 'part') settings.partSwaps = {}; else settings.swaps = {}; }}>Alle auf Standard</button>
</details>
