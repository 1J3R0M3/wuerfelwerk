<script lang="ts">
  import type { AnimalDef } from '../core/types';
  import { downloadTemplate, library } from '../lib/templates.svelte';
  import { addTemplateFile, removeTemplate, templateStatus } from '../lib/state.svelte';

  let { def }: { def: AnimalDef } = $props();
  let input: HTMLInputElement;

  async function picked() {
    const f = input.files?.[0];
    input.value = '';
    if (f) await addTemplateFile(f);
  }
</script>

<details class="grp swaps" open={!!templateStatus.errors.length}>
  <summary><span class="lbl">Vorlagen</span><span class="count">{library.custom.length ? `${library.custom.length} eigene` : ''}</span></summary>
  <p class="hint">Weitere Tiere kommen als Vorlagendatei (<code>.json</code>) ins Tool: über den Knopf oder indem du die Datei einfach auf die Seite ziehst.</p>
  <div class="tpl-actions">
    <button type="button" class="btn small" onclick={() => input.click()}>Vorlage laden …</button>
    <button type="button" class="btn small" onclick={() => downloadTemplate(def)} title="Als Ausgangspunkt für ein eigenes Tier">„{def.name}“ herunterladen</button>
  </div>
  <input type="file" accept=".json,application/json" hidden bind:this={input} onchange={picked}>

  {#if templateStatus.message}
    <div class="tpl-msg" class:bad={templateStatus.errors.length} role="status">
      <p>{templateStatus.message}</p>
      {#if templateStatus.errors.length}
        <ul>{#each templateStatus.errors as e (e)}<li>{e}</li>{/each}</ul>
      {/if}
    </div>
  {/if}

  {#if library.custom.length}
    <ul class="tpl-list" aria-label="Eigene Vorlagen">
      {#each library.custom as d (d.id)}
        <li>
          <span><b>{d.name}</b>{#if d.author}<span class="muted"> · {d.author}</span>{/if}</span>
          <button type="button" class="btn small" onclick={() => removeTemplate(d.id)} aria-label="Vorlage {d.name} entfernen">Entfernen</button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if def.description || def.author || def.license}
    <p class="hint">
      <b>{def.name}:</b> {def.description ?? ''}
      {#if def.author}Von {def.author}.{/if}
      {#if def.license}Lizenz: {def.license}.{/if}
    </p>
  {/if}
</details>
