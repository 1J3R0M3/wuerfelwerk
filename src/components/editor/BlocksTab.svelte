<script lang="ts">
  /*
   * Reiter „Blöcke“ im Editor: was der Pinsel geändert hat, Blöcke der Figur als Palette
   * und bei 3D-Modellen Höhe und Optionen, für die die Änderungen gelten.
   */
  import { RANGES, subjectOptions } from '../../core/settings';
  import { blockInfo } from '../../core/blockinfo';
  import type { Subject } from '../../core/types';
  import { BLOCK_TOOLS, brush, discard, isBlockTool, setTool, type BrushCtx } from '../../lib/brush.svelte';
  import { editor, noteBlocks, openFrom } from '../../lib/editor.svelte';
  import { settings } from '../../lib/state.svelte';
  import RangeField from '../RangeField.svelte';
  import Segmented from '../Segmented.svelte';

  let { ctx, def }: { ctx: BrushCtx | null; def: Subject | null } = $props();

  const n = $derived(ctx ? Object.keys(ctx.edits).length : 0);
  const counts = $derived(ctx ? Object.entries(ctx.R.counts).sort((a, b) => b[1] - a[1]) : []);
  const R = $derived(ctx?.R);
  const tool = $derived(BLOCK_TOOLS.find(t => t[0] === brush.tool));

  function drop() {
    if (!ctx) return;
    discard(ctx);
    noteBlocks();
  }
  function use(id: string) {
    brush.block = id;
    if (!isBlockTool(brush.tool) || brush.tool === 'pick' || brush.tool === 'erase') setTool('paint');
    editor.shapes = false;
  }
</script>

{#if def}
  <div class="grp">
    <div class="lbl">{def.kind === 'mesh' ? '3D-Modell' : def.kind === 'structure' ? 'Bauwerk' : editor.subject ? 'Tier' : 'Figur'}</div>
    <p class="hint"><b>{def.name}</b>{#if R}&nbsp;· {R.W} × {R.D} × {R.H} · {R.total.toLocaleString('de-DE')} Blöcke{/if}</p>
    {#if def.kind === 'animal' && def.builtin}
      <p class="hint">Form grundlegend ändern, etwa Ohren, Beine oder Schwanz?
        <button type="button" class="linkish inline" onclick={() => openFrom(def)}>Als eigene Figur weiterbauen</button></p>
    {/if}
  </div>
  {#if def.kind === 'mesh'}
    <RangeField id="ed-meshH" label="Höhe" out="{R?.statueH ?? ''} Blöcke" range={RANGES.meshH} bind:value={settings.meshH} />
    {#each subjectOptions(def) as o (def.id + o.key)}
      <div class="grp">
        <div class="lbl">{o.label}</div>
        <Segmented name="ed-opt-{o.key}" label={o.label} options={o.choices} value={settings.opts[o.key]}
          onchange={v => (settings.opts[o.key] = v)} />
      </div>
    {/each}
  {/if}
{/if}

<div class="grp">
  <div class="lbl">Werkzeug</div>
  <p class="hint">
    {#if tool}<b>{tool[1]}:</b> {tool[2]}.{:else}Wähle links ein Block-Werkzeug: Setzen, Malen, Entfernen oder Pipette.{/if}
    {#if editor.layer !== null}<br>Gezeigt bis Ebene {editor.layer + 1}: so kommst du auch ins Innere.{/if}
  </p>
</div>

<div class="grp">
  <div class="lbl">Änderungen</div>
  <p class="hint">
    {#if n}{n} {n === 1 ? 'Block' : 'Blöcke'} von Hand geändert.
      <button type="button" class="linkish inline" onclick={drop} title="Lässt sich rückgängig machen">Alle verwerfen</button>
    {:else}Noch nichts von Hand geändert.{/if}
  </p>
  <p class="hint">Sie bleiben gespeichert und gelten für {def?.kind === 'mesh' ? 'genau diese Höhe und Optionen' : def?.kind === 'structure' ? 'dieses Bauwerk' : 'genau diese Größe und Variante'};
    Blickrichtung, Sockel und Blockwahl auf der Hauptseite ändern daran nichts.</p>
</div>

{#if counts.length}
  <div class="grp">
    <div class="lbl">Blöcke in der Figur</div>
    <ul class="bt-list">
      {#each counts as [id, c] (id)}
        <li>
          <button type="button" class="bt-row" class:on={id === brush.block} title="Als Pinselblock nehmen" onclick={() => use(id)}>
            <i class="sw" style:background={blockInfo(id).hex}></i><span>{blockInfo(id).de}</span><b>{c}</b>
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}
