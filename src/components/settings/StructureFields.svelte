<script lang="ts">
  /*
   * Reiter „Bauwerke“: Bauwerke bestehen aus festen Blöcken und haben keine Größe.
   * Oben die Liste (eigene und importierte), darunter neues Bauwerk und Import der Block-Formate.
   */
  import { FORMAT_LABEL } from '../../core/import';
  import type { StructureDef, Subject } from '../../core/types';
  import { library } from '../../lib/templates.svelte';
  import { chooseAnimal, fileStatus, removeEntry, settings } from '../../lib/state.svelte';
  import { loadFile, newBuild, openSubject } from '../../lib/editor.svelte';
  import PixelIcon from '../PixelIcon.svelte';

  let { def }: { def: Subject } = $props();
  let input: HTMLInputElement;

  async function picked() {
    const f = input.files?.[0];
    input.value = '';
    if (f) await loadFile(f);
  }

  function remove(d: StructureDef) {
    if (confirm(`Bauwerk „${d.name}“ entfernen? Deine Änderungen daran gehen dabei verloren.`)) removeEntry(d.id);
  }

  const size = (d: StructureDef) => d.format === 'own' ? 'eigenes Bauwerk' : `${FORMAT_LABEL[d.format]} · ${d.W} × ${d.D} × ${d.H}`;
</script>

<div class="grp">
  <div class="lbl">Bauwerk <output>{library.structures.length || 'noch keins'}</output></div>
  {#if library.structures.length}
    <ul class="tpl-list" aria-label="Bauwerke">
      {#each library.structures as d (d.id)}
        <li class:current={settings.animal === d.id}>
          <button type="button" class="tpl-pick" onclick={() => chooseAnimal(d.id)} aria-pressed={settings.animal === d.id}>
            <b>{d.name}</b> <span class="muted">· {size(d)}</span>
          </button>
          <span class="tpl-actions row">
            <button type="button" class="btn small" onclick={() => { chooseAnimal(d.id); openSubject(d.id); }}
              title="Blöcke im Editor setzen, übermalen oder entfernen">Bearbeiten</button>
            <button type="button" class="btn small" onclick={() => remove(d)} aria-label="Bauwerk {d.name} entfernen">Entfernen</button>
          </span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="hint">Noch keine Bauwerke. Baue eines Block für Block oder lade eine Datei.</p>
  {/if}
  {#if def.kind !== 'structure' && library.structures.length}
    <p class="hint">Gerade ist die Figur <b>{def.name}</b> gewählt. Klick auf ein Bauwerk, um es zu wählen.</p>
  {/if}
</div>

<div class="start-row">
  <button type="button" class="start-card" onclick={newBuild}>
    <PixelIcon name="bricks" size={28} />
    <span><b>Neues Bauwerk</b><small>Block für Block bauen, mit Quader, Kugel und Linie</small></span>
  </button>
  <button type="button" class="start-card" onclick={() => input.click()} disabled={fileStatus.busy}>
    <PixelIcon name="book" size={28} />
    <span><b>{fileStatus.busy ? 'Wird geladen …' : 'Bauwerk laden'}</b><small>.schem, .litematic, .nbt oder .vox</small></span>
  </button>
  <input type="file" accept=".schem,.schematic,.litematic,.nbt,.vox" hidden bind:this={input} onchange={picked}>
</div>

{#if fileStatus.message && fileStatus.kind === 'structure' && !fileStatus.alert}
  <div class="tpl-msg" class:bad={fileStatus.errors.length} role="status">
    <p>{fileStatus.message}</p>
    {#if fileStatus.errors.length || fileStatus.notes.length}
      <ul>{#each [...fileStatus.errors, ...fileStatus.notes] as e (e)}<li>{e}</li>{/each}</ul>
    {/if}
  </div>
{/if}

<p class="hint">
  Bauwerke aus WorldEdit (<code>.schem</code>), Litematica (<code>.litematic</code>), Strukturblöcken (<code>.nbt</code>)
  oder MagicaVoxel (<code>.vox</code>). Du kannst die Datei auch einfach auf die Seite ziehen.
  3D-Modelle und Vorlagen lädst du im Reiter „Figuren“.
</p>

{#if def.kind === 'structure' && def.format !== 'own'}
  <p class="hint">
    <b>{def.name}:</b> {FORMAT_LABEL[def.format]}, {def.blockCount.toLocaleString('de-DE')} Blöcke, {def.palette.length - 1} verschiedene Zustände.
    {#if def.author}Von {def.author}.{/if}
    Treppen, Stufen und andere halbe Blöcke zeigt die Vorschau als ganze Würfel; die Befehle setzen sie richtig.
  </p>
{/if}

<style>
  .row { flex: none; flex-wrap: nowrap; }
</style>
