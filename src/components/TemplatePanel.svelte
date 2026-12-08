<script lang="ts">
  import { FORMAT_LABEL } from '../core/import';
  import { MESH_FORMAT_LABEL } from '../core/mesh';
  import type { Subject } from '../core/types';
  import { downloadTemplate, library } from '../lib/templates.svelte';
  import { chooseAnimal, fileStatus, removeEntry, settings } from '../lib/state.svelte';
  import { editor, loadFile, openFrom, openNew, resume } from '../lib/editor.svelte';

  /* Reiter „Dateien“: eigene Tiere (JSON) und Bauwerke laden, wählen, entfernen */
  let { def }: { def: Subject } = $props();
  let input: HTMLInputElement;

  async function picked() {
    const f = input.files?.[0];
    input.value = '';
    if (f) await loadFile(f);
  }
</script>

<div class="grp">
  <div class="lbl">Eigene Figuren</div>
  <p class="hint">Baue eigene Figuren aus Kugeln, Klötzen, Röhren und Spitzen, oder ändere ein vorhandenes Tier.</p>
  <div class="tpl-actions">
    {#if editor.doc}
      <button type="button" class="btn small primary" onclick={resume}>„{editor.doc.name}“ weiterbauen</button>
    {/if}
    <button type="button" class="btn small" onclick={openNew}>Neue Figur</button>
    {#if def.kind === 'animal'}
      <button type="button" class="btn small" onclick={() => openFrom(def)}
        title={def.builtin ? 'Mitgelieferte Tiere werden als Kopie geöffnet' : ''}>„{def.name}“ {def.builtin ? 'als Kopie ' : ''}bearbeiten</button>
    {/if}
  </div>
  {#if editor.doc}<p class="hint">Ein neuer Start ersetzt den Entwurf „{editor.doc.name}“.</p>{/if}
</div>

<div class="grp">
  <p class="hint">
    Lade weitere Tiere als Vorlage (<code>.json</code>) oder fertige Bauwerke aus WorldEdit (<code>.schem</code>),
    Litematica (<code>.litematic</code>), Strukturblöcken (<code>.nbt</code>) oder MagicaVoxel (<code>.vox</code>).
    3D-Modelle (<code>.stl</code>, <code>.obj</code>, <code>.3mf</code> oder ZIP), z. B. von MakerWorld, Printables oder Thingiverse,
    werden in Blöcke umgerechnet, mit den Farben aus der Datei.
    Du kannst die Datei auch einfach auf die Seite ziehen.
  </p>
  <div class="tpl-actions">
    <button type="button" class="btn small" onclick={() => input.click()}>Datei laden …</button>
    {#if def.kind === 'animal'}
      <button type="button" class="btn small" onclick={() => downloadTemplate(def)} title="Als Ausgangspunkt für ein eigenes Tier">„{def.name}“ als Vorlage</button>
    {/if}
  </div>
  <input type="file" accept=".json,.schem,.litematic,.nbt,.vox,.stl,.obj,.3mf,.zip,application/json" hidden bind:this={input} onchange={picked}>

  {#if fileStatus.message}
    <div class="tpl-msg" class:bad={fileStatus.errors.length} role="status">
      <p>{fileStatus.message}</p>
      {#if fileStatus.errors.length || fileStatus.notes.length}
        <ul>{#each [...fileStatus.errors, ...fileStatus.notes] as e (e)}<li>{e}</li>{/each}</ul>
      {/if}
    </div>
  {/if}

  {#if library.structures.length}
    <div class="lbl">Bauwerke</div>
    <ul class="tpl-list" aria-label="Importierte Bauwerke">
      {#each library.structures as d (d.id)}
        <li class:current={settings.animal === d.id}>
          <button type="button" class="tpl-pick" onclick={() => chooseAnimal(d.id)} aria-pressed={settings.animal === d.id}>
            <b>{d.name}</b><span class="muted"> · {d.format === 'own' ? 'eigenes Bauwerk' : `${d.W}×${d.D}×${d.H}`}</span>
          </button>
          <button type="button" class="btn small" onclick={() => removeEntry(d.id)} aria-label="Bauwerk {d.name} entfernen">Entfernen</button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if library.meshes.length}
    <div class="lbl">3D-Modelle</div>
    <ul class="tpl-list" aria-label="3D-Modelle">
      {#each library.meshes as d (d.id)}
        <li class:current={settings.animal === d.id}>
          <button type="button" class="tpl-pick" onclick={() => chooseAnimal(d.id)} aria-pressed={settings.animal === d.id}>
            <b>{d.name}</b><span class="muted"> · {MESH_FORMAT_LABEL[d.format]}</span>
          </button>
          <button type="button" class="btn small" onclick={() => removeEntry(d.id)} aria-label="3D-Modell {d.name} entfernen">Entfernen</button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if library.custom.length}
    <div class="lbl">Eigene Tiere</div>
    <ul class="tpl-list" aria-label="Eigene Vorlagen">
      {#each library.custom as d (d.id)}
        <li>
          <span><b>{d.name}</b>{#if d.author}<span class="muted"> · {d.author}</span>{/if}</span>
          <button type="button" class="btn small" onclick={() => removeEntry(d.id)} aria-label="Vorlage {d.name} entfernen">Entfernen</button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if def.kind === 'mesh'}
    <p class="hint">
      <b>{def.name}:</b> 3D-Modell ({MESH_FORMAT_LABEL[def.format]}) mit {def.triCount.toLocaleString('de-DE')} Dreiecken.
      Höhe, Achse und dünne Teile stellst du im Reiter „Figur“ ein, den Block im Reiter „Aussehen“.
    </p>
  {:else if def.kind === 'structure'}
    <p class="hint">
      <b>{def.name}:</b> {FORMAT_LABEL[def.format]}, {def.blockCount.toLocaleString('de-DE')} Blöcke, {def.palette.length - 1} verschiedene Zustände.
      {#if def.author}Von {def.author}.{/if}
      Treppen, Stufen und andere halbe Blöcke zeigt die Vorschau als ganze Würfel; die Befehle setzen sie richtig.
    </p>
  {:else if def.description || def.author || def.license}
    <p class="hint">
      <b>{def.name}:</b> {def.description ?? ''}
      {#if def.author}Von {def.author}.{/if}
      {#if def.license}Lizenz: {def.license}.{/if}
    </p>
  {/if}
</div>
