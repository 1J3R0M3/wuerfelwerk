<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import BlockSwatch from './BlockSwatch.svelte';
  import { blockInfo, fullId } from '../core/blockinfo';
  import { boxText, fmt, materialSummary, materialText, shareText, SHULKER_SLOTS, stacks, stackText } from '../core/materials';
  import type { BuildResult } from '../core/types';
  import { copyText } from '../lib/clipboard';

  let { R, title }: { R: BuildResult; title: string } = $props();
  let toast = $state('');

  const m = $derived(materialSummary(R));

  async function copy() {
    toast = await copyText(materialText(R, title)) ? 'Materialliste kopiert.' : 'Kopieren ging nicht. Bitte die Tabelle markieren.';
  }
</script>

<article class="card">
  <div class="card-h">
    <h2><PixelIcon name="chest" />Materialliste</h2>
    <button type="button" class="btn" onclick={copy}>Liste kopieren</button>
  </div>
  <p class="mat-sum">
    <b>{fmt(m.total)}</b> Blöcke aus <b>{m.items.length}</b> {m.items.length === 1 ? 'Blockart' : 'Blockarten'}
    · <b>{fmt(m.slots)}</b> {m.slots === 1 ? 'Stack' : 'Stacks'} · passt in <b>{boxText(m.boxes)}</b>
  </p>
  <div class="tbl">
    <table class="mat">
      <thead><tr><th>Block</th><th class="num">Anzahl</th><th class="share">Anteil</th><th class="num">Im Inventar</th></tr></thead>
      <tbody>
        {#each m.items as it (it.id)}
          <tr>
            <td>
              <span class="blk"><BlockSwatch hex={blockInfo(it.id).hex} />
                <span><span class="nm">{blockInfo(it.id).de}</span><span class="id">{fullId(it.id).replace(/^minecraft:/, '')}</span></span>
              </span>
            </td>
            <td class="num big">{fmt(it.n)}</td>
            <td class="share">
              <span class="bar" aria-hidden="true"><i style:width="{Math.max(2, it.share)}%"></i></span>
              <span class="pct">{shareText(it.share)}</span>
            </td>
            <!-- auf schmalen Bildschirmen umbrechen als „108 Stacks“ / „+ 7“ -->
            <td class="num">{stacks(it.n).replace(/(\d) /, '$1 ').replace(' + ', ' + ')}</td>
          </tr>
        {/each}
      </tbody>
      <tfoot>
        <tr>
          <td>Gesamt</td><td class="num big">{fmt(m.total)}</td><td></td>
          <td class="num">{stackText(m.slots)}</td>
        </tr>
      </tfoot>
    </table>
  </div>
  <p class="hint mat-note">Jede Blockart braucht eigene Stacks zu je 64. Eine Shulkerkiste fasst {SHULKER_SLOTS} Stacks.</p>
  <p class="toast" aria-live="polite">{toast}</p>
</article>
