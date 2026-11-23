<script lang="ts">
  import { blockInfo, fullId } from '../core/blockinfo';
  import { itemCounts, itemTotal, materialText, stacks } from '../core/materials';
  import type { BuildResult } from '../core/types';
  import { copyText } from '../lib/clipboard';

  let { R, title }: { R: BuildResult; title: string } = $props();
  let toast = $state('');

  const items = $derived(itemCounts(R));
  const total = $derived(itemTotal(R));

  async function copy() {
    toast = await copyText(materialText(R, title)) ? 'Materialliste kopiert.' : 'Kopieren ging nicht. Bitte die Tabelle markieren.';
  }
</script>

<article class="card">
  <div class="card-h">
    <h2>Materialliste</h2>
    <button type="button" class="btn" onclick={copy}>Liste kopieren</button>
  </div>
  <div class="tbl">
    <table>
      <thead><tr><th>Block</th><th>ID</th><th class="num">Anzahl</th><th class="num">Stapel</th></tr></thead>
      <tbody>
        {#each items as [id, n] (id)}
          <tr>
            <td><span class="blk"><i class="sw" style:background={blockInfo(id).hex}></i>{blockInfo(id).de}</span></td>
            <td class="id">{fullId(id).replace(/^minecraft:/, '')}</td>
            <td class="num">{n}</td>
            <td class="num">{stacks(n)}</td>
          </tr>
        {/each}
      </tbody>
      <tfoot><tr><td colspan="2">Gesamt</td><td class="num">{total}</td><td class="num">{Math.ceil(total / 64)} Stapel</td></tr></tfoot>
    </table>
  </div>
  <p class="toast" aria-live="polite">{toast}</p>
</article>
