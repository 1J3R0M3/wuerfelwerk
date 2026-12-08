<script lang="ts">
  /*
   * Werkstatt: eigene Figuren aus Grundformen bauen.
   * Links Teile, Figur-Angaben und Quelltext in Reitern, rechts die 3D-Ansicht.
   */
  import { evalEnv } from '../../core/editor/doc';
  import { close, compileDraft, discard, downloadDraft, editor, redo, save, undo, type EditorTab } from '../../lib/editor.svelte';
  import PixelIcon from '../PixelIcon.svelte';
  import EditorView from './EditorView.svelte';
  import FigureTab from './FigureTab.svelte';
  import PartsTab from './PartsTab.svelte';
  import SourceTab from './SourceTab.svelte';

  const t = $derived(editor.doc!);
  // Vorschau: Vorlage prüfen und übersetzen. Ist sie gerade ungültig, bleibt die letzte gültige Fassung stehen.
  const compiled = $derived(compileDraft($state.snapshot(t) as typeof t));
  let lastDef = $state.raw<ReturnType<typeof compileDraft> | null>(null);
  $effect(() => { if (compiled.ok) lastDef = compiled; });
  const def = $derived(compiled.ok ? compiled.def : lastDef?.ok ? lastDef.def : null);
  const error = $derived(compiled.ok ? null : compiled.errors[0]);
  const env = $derived(evalEnv(t, editor.opts, 1, 1 / editor.scale));

  const TABS: [EditorTab, string][] = [['parts', 'Teile'], ['figure', 'Figur'], ['source', 'Quelltext']];
  let confirmDiscard = $state(false);
</script>

<div class="wrap ws">
  <header class="ws-top">
    <div class="ws-title">
      <PixelIcon name="bricks" size={36} />
      <div>
        <h1>{t.name} <span>Werkstatt</span></h1>
        <p class="muted">{editor.editing ? 'Änderungen gelten erst nach „Übernehmen“.' : 'Neue Figur: „Übernehmen“ legt sie in deine Bibliothek.'} Der Entwurf bleibt im Browser gespeichert.</p>
      </div>
    </div>
    <div class="ws-actions">
      <button type="button" class="btn icon" title="Rückgängig (Strg+Z)" aria-label="Rückgängig" disabled={!editor.canUndo} onclick={undo}>↶</button>
      <button type="button" class="btn icon" title="Wiederholen (Strg+Y)" aria-label="Wiederholen" disabled={!editor.canRedo} onclick={redo}>↷</button>
      <span class="ws-sep"></span>
      <button type="button" class="btn" onclick={downloadDraft} title="Vorlage als .json-Datei speichern, zum Teilen oder Weiterbearbeiten">Herunterladen</button>
      <button type="button" class="btn" onclick={close} title="Zurück zum Bauplan; der Entwurf bleibt erhalten">Schließen</button>
      <button type="button" class="btn primary" onclick={save} disabled={!compiled.ok}>Übernehmen</button>
    </div>
  </header>

  {#if editor.saveErrors.length}
    <div class="banner" role="alert">
      <b>So lässt sich die Figur noch nicht übernehmen:</b>
      <ul>{#each editor.saveErrors as e (e)}<li>{e}</li>{/each}</ul>
    </div>
  {/if}

  <div class="ws-body">
    <aside class="panel ws-side" aria-label="Werkstatt">
      <div class="tabs" role="tablist" aria-label="Bereiche der Werkstatt">
        {#each TABS as [id, title] (id)}
          <button type="button" role="tab" id="wtab-{id}" aria-controls="wtp-{id}" aria-selected={editor.tab === id}
            tabindex={editor.tab === id ? 0 : -1} onclick={() => (editor.tab = id)}>{title}</button>
        {/each}
      </div>
      <div class="tab-body" role="tabpanel" id="wtp-{editor.tab}" aria-labelledby="wtab-{editor.tab}">
        {#if editor.tab === 'parts'}<PartsTab {env} />
        {:else if editor.tab === 'figure'}<FigureTab />
        {:else}<SourceTab />{/if}
      </div>
      <div class="ws-foot">
        {#if confirmDiscard}
          <span class="hint">Entwurf wirklich verwerfen?</span>
          <button type="button" class="btn small" onclick={discard}>Ja, verwerfen</button>
          <button type="button" class="btn small" onclick={() => (confirmDiscard = false)}>Nein</button>
        {:else}
          <button type="button" class="linkish" onclick={() => (confirmDiscard = true)}>Entwurf verwerfen</button>
        {/if}
      </div>
    </aside>

    <main class="ws-main">
      <EditorView {def} {env} {error} />
    </main>
  </div>
</div>
