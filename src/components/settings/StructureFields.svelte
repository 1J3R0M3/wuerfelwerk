<script lang="ts">
  /*
   * Reiter „Bauwerke“: Bauwerke bestehen aus festen Blöcken und haben keine Größe.
   * Oben die Liste (eigene und importierte), darunter neues Bauwerk und Import der Block-Formate.
   */
  import { FORMAT_LABEL } from '../../core/import';
  import type { StructureDef } from '../../core/types';
  import { library } from '../../lib/templates.svelte';
  import { chooseBauwerk, fileStatus, removeEntry, settings } from '../../lib/state.svelte';
  import { actions, cloneBauwerk } from '../../lib/actions.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { loadFile, newBuild, openSubject } from '../../lib/editor.svelte';
  import PixelIcon from '../PixelIcon.svelte';
  import NameDialog from '../NameDialog.svelte';
  import { theme } from '../../lib/state.svelte';
  import { thumbnail } from '../../lib/thumbs';

  // Vorschaubilder nacheinander im Leerlauf, damit die Liste sofort bedienbar ist
  const SIZE = 36;
  let urls = $state<Record<string, string>>({});
  $effect(() => {
    const list = library.structures.filter(d => d.blockCount > 0), key = `${theme.tick}`;
    let stop = false, i = 0;
    const next = () => {
      if (stop || i >= list.length) return;
      const d = list[i++];
      urls[d.id] = thumbnail(d, SIZE, key);
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
    return () => { stop = true; };
  });

  let { def }: { def: StructureDef | null } = $props();
  let input: HTMLInputElement;

  async function picked() {
    const f = input.files?.[0];
    input.value = '';
    if (f) await loadFile(f);
  }

  function remove(d: StructureDef) {
    if (confirm(`Bauwerk „${d.name}“ entfernen? Deine Änderungen daran gehen dabei verloren.`)) removeEntry(d.id);
  }

  let nameDlg = $state<{ open: boolean; value: string; onsave: (name: string) => void }>(
    { open: false, value: '', onsave: () => {} },
  );

  function rename(d: StructureDef) {
    nameDlg = { open: true, value: d.name, onsave: name => library.rename(d.id, name) };
  }

  const size = (d: StructureDef) => d.format === 'own' ? 'eigenes Bauwerk'
    : `${d.origin ? `aus ${d.origin.name}` : FORMAT_LABEL[d.format]} · ${d.W} × ${d.D} × ${d.H}`;
</script>

<div class="grp">
  <div class="lbl">Bauwerk <output>{library.structures.length || 'noch keins'}</output></div>
  {#if library.structures.length}
    <ul class="tpl-list" aria-label="Bauwerke">
      {#each library.structures as d (d.id)}
        <li class:current={settings.animal === d.id}>
          <button type="button" class="tpl-pick" onclick={() => chooseBauwerk(d.id)} aria-pressed={settings.animal === d.id}>
            {#if urls[d.id]}<img class="th" src={urls[d.id]} alt="" width={SIZE} height={SIZE}>{:else}<span class="th" aria-hidden="true"></span>{/if}
            <span><b>{d.name}</b> <span class="muted">· {size(d)}</span></span>
          </button>
          <span class="tpl-actions row">
            <button type="button" class="btn small" onclick={() => { chooseBauwerk(d.id); openSubject(d.id); }}
              title="Blöcke im Editor setzen, übermalen oder entfernen">Bearbeiten</button>
          </span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="hint">Noch keine Bauwerke. Baue eines Block für Block oder lade eine Datei.</p>
  {/if}
  {#if def}
    <div class="tpl-actions" aria-label="Aktionen für {def.name}">
      <button type="button" class="btn small primary" onclick={() => (ui.tab = 'bauen')}>Bauen</button>
      <button type="button" class="btn small" onclick={() => cloneBauwerk(def)} disabled={actions.busy}
        title="Kopie samt deiner Änderungen anlegen">Klonen</button>
      <button type="button" class="btn small" onclick={() => rename(def)}>Umbenennen</button>
      <button type="button" class="btn small" onclick={() => remove(def)}>Entfernen</button>
    </div>
    {#if actions.message}<p class="tpl-msg" class:bad={actions.bad} role="status">{actions.message}</p>{/if}
  {:else if library.structures.length}
    <p class="hint">Klick auf ein Bauwerk, um es zu wählen.</p>
  {/if}
  <p class="hint">Eigene Figuren werden zu Bauwerken mit „Als Bauwerk speichern“ im Reiter „Figuren“.</p>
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

{#if def && def.format !== 'own' && !def.origin}
  <p class="hint">
    <b>{def.name}:</b> {FORMAT_LABEL[def.format]}, {def.blockCount.toLocaleString('de-DE')} Blöcke, {def.palette.length - 1} verschiedene Zustände.
    {#if def.author}Von {def.author}.{/if}
    Treppen, Stufen und andere halbe Blöcke zeigt die Vorschau als ganze Würfel; die Befehle setzen sie richtig.
  </p>
{/if}

<NameDialog bind:open={nameDlg.open} title="Bauwerk umbenennen" label="Name" value={nameDlg.value} onsave={nameDlg.onsave} />

<style>
  .row { flex: none; flex-wrap: nowrap; }
  .tpl-pick { display: flex; align-items: center; gap: 8px; }
  .th { flex: none; width: 36px; height: 36px; border-radius: 4px; background: var(--sunken); }
  img.th { background: none; }
</style>
