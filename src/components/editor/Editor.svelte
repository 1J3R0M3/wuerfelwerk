<script lang="ts">
  /*
   * Editor im Vollbild: die 3D-Ansicht füllt das Fenster, alles andere schwebt darüber.
   * Oben Name und Aktionen, links Werkzeuge, rechts Teile/Blöcke/Figur/Quelltext, unten Ansicht und Größe.
   * Bearbeitet wird eine Vorlage (Formen und Blöcke) oder ein Bauwerk bzw. 3D-Modell (nur Blöcke).
   */
  import { onDestroy, untrack } from 'svelte';
  import { evalEnv } from '../../core/editor/doc';
  import { buildInput, defaultSettings } from '../../core/settings';
  import type { BuildSettings, Subject } from '../../core/types';
  import { Builder, type Built } from '../../lib/builder.svelte';
  import { brushCtx } from '../../lib/brush.svelte';
  import { close, compileDraft, discard, downloadDraft, editor, redo, save, undo, type EditorTab } from '../../lib/editor.svelte';
  import { settings } from '../../lib/state.svelte';
  import { library } from '../../lib/templates.svelte';
  import PixelIcon from '../PixelIcon.svelte';
  import BlocksTab from './BlocksTab.svelte';
  import EditorView from './EditorView.svelte';
  import FigureTab from './FigureTab.svelte';
  import PartsTab from './PartsTab.svelte';
  import SourceTab from './SourceTab.svelte';
  import ToolRail from './ToolRail.svelte';

  /* ---------- Was bearbeitet wird ---------- */
  const subj = $derived<Subject | null>(editor.subject ? library.all[editor.subject] ?? null : null);
  const blocksOnly = $derived(!!subj);
  const t = $derived(editor.doc);
  // Vorlage prüfen und übersetzen. Ist sie gerade ungültig, bleibt die letzte gültige Fassung stehen.
  const compiled = $derived(!subj && t ? compileDraft($state.snapshot(t) as typeof t) : null);
  let lastDef = $state.raw<Subject | null>(null);
  $effect(() => { if (compiled?.ok) lastDef = compiled.def; });
  const def = $derived<Subject | null>(subj ?? (compiled?.ok ? compiled.def : lastDef));
  const error = $derived(compiled && !compiled.ok ? compiled.errors[0] : null);
  const env = $derived(t && !subj ? evalEnv(t, editor.opts, 1, 1 / editor.scale) : {});

  /* ---------- Bauen (eigener Worker) ---------- */
  // Bauwerke und 3D-Modelle genau wie auf der Hauptseite, damit Pinsel-Änderungen dort gleich aussehen.
  // Vorlagen ohne Sockel, nach Norden, in der Größe der Vorschau.
  const input = $derived<BuildSettings | null>(!def ? null : subj ? buildInput(settings) : {
    ...buildInput(defaultSettings(def)), opts: { ...editor.opts }, coat: editor.coat, eyes: t?.defaults.eyes ?? 'black',
    scale: editor.scale, head: 1, facing: 'N', pedestal: false, hollow: false, width: 1, length: 1, swaps: {},
  });
  let builder = $state.raw<Builder | null>(null);
  let good = $state.raw<Built | null>(null), buildError = $state<string | null>(null);
  $effect(() => {
    if (!def || !input) return;
    const b = untrack(() => builder);
    if (!b) builder = new Builder(def, input);
    else b.request(def, input);
  });
  $effect(() => {
    // Nur gelungene Ergebnisse zeigen; bei Fehlern bleibt das letzte stehen
    const b = builder;
    if (!b) return;
    const built = b.built;
    if (built.error) buildError = built.error;
    else { good = built; buildError = null; }
  });
  onDestroy(() => builder?.destroy());
  const ctx = $derived(good ? brushCtx(good) : null);
  const used = $derived(ctx ? Object.entries(ctx.R.counts).sort((a, b) => b[1] - a[1]).map(e => e[0]) : []);

  /* ---------- Rechte Leiste ---------- */
  const TABS = $derived<[EditorTab, string][]>(blocksOnly ? [['blocks', 'Blöcke']]
    : [['parts', 'Teile'], ['figure', 'Figur'], ['source', 'Quelltext']]);
  const tab = $derived(blocksOnly ? 'blocks' : editor.tab === 'blocks' ? 'parts' : editor.tab);
  let confirmDiscard = $state(false);

  // Platz, den die schwebenden Leisten verdecken: die Figur wird im freien Bereich eingepasst
  let railW = $state(0), panelW = $state(0), panelH = $state(0), winW = $state(1200);
  const side = $derived(winW > 760);
  const pad = $derived({
    l: railW + 20, t: 64, b: side ? 64 : 64 + (editor.panelClosed ? 0 : panelH),
    r: side && !editor.panelClosed ? panelW + 20 : 20,
  });

  const kind = $derived(subj ? (subj.kind === 'mesh' ? '3D-Modell' : subj.kind === 'structure' ? (subj.format === 'own' ? 'eigenes Bauwerk' : 'Bauwerk') : 'Tier') : editor.editing ? 'eigene Figur' : 'neue Figur');
  const name = $derived(subj?.name ?? t?.name ?? '');
</script>

<svelte:window bind:innerWidth={winW} />

<div class="ed" class:closed={editor.panelClosed}>
  <EditorView {ctx} {env} {error} {buildError} busy={builder?.busy ?? false} {blocksOnly} {pad} />

  <header class="ed-top float">
    <div class="ed-brand">
      <a class="ed-home" href="#/" title="Zurück zum Bauplan">
        <PixelIcon name="bricks" size={22} />
        <b>Würfelwerk</b>
      </a>
      <span class="ed-name" title={name}>{name}</span>
      <span class="ed-kind">{kind}</span>
    </div>
    <div class="ed-actions">
      <button type="button" class="btn icon" title="Rückgängig (Strg+Z)" aria-label="Rückgängig" disabled={!editor.canUndo} onclick={() => undo(ctx)}>↶</button>
      <button type="button" class="btn icon" title="Wiederholen (Strg+Y)" aria-label="Wiederholen" disabled={!editor.canRedo} onclick={() => redo(ctx)}>↷</button>
      {#if blocksOnly}
        <button type="button" class="btn primary" onclick={close} title="Änderungen sind schon gespeichert">Fertig</button>
      {:else}
        <button type="button" class="btn ed-wide" onclick={downloadDraft} title="Vorlage als .json-Datei speichern, zum Teilen oder Weiterbearbeiten">Herunterladen</button>
        <button type="button" class="btn" onclick={close} title="Zurück zum Bauplan; der Entwurf bleibt erhalten">Schließen</button>
        <button type="button" class="btn primary" onclick={save} disabled={!compiled?.ok}
          title={editor.editing ? 'Änderungen in die Bibliothek übernehmen' : 'Figur in deine Bibliothek legen'}>Übernehmen</button>
      {/if}
    </div>
  </header>

  {#if editor.saveErrors.length}
    <div class="ed-banner float" role="alert">
      <b>So lässt sich die Figur noch nicht übernehmen:</b>
      <ul>{#each editor.saveErrors as e (e)}<li>{e}</li>{/each}</ul>
    </div>
  {/if}

  <div class="ed-rail" bind:clientWidth={railW}>
    <ToolRail {blocksOnly} {used} />
  </div>

  {#if editor.panelClosed}
    <button type="button" class="btn ed-open float" onclick={() => (editor.panelClosed = false)} aria-label="Seitenleiste zeigen">
      {TABS.find(x => x[0] === tab)?.[1] ?? 'Teile'} ‹</button>
  {:else}
    <aside class="ed-panel float" aria-label="Eigenschaften" bind:clientWidth={panelW} bind:clientHeight={panelH}>
      <div class="ed-tabs" role="tablist" aria-label="Bereiche">
        {#each TABS as [id, title] (id)}
          <button type="button" role="tab" id="etab-{id}" aria-controls="etp-{id}" aria-selected={tab === id}
            tabindex={tab === id ? 0 : -1} onclick={() => (editor.tab = id)}>{title}</button>
        {/each}
        <button type="button" class="ed-hide" title="Seitenleiste ausblenden" aria-label="Seitenleiste ausblenden" onclick={() => (editor.panelClosed = true)}>›</button>
      </div>
      <div class="ed-body" role="tabpanel" id="etp-{tab}" aria-labelledby="etab-{tab}">
        {#if tab === 'blocks'}<BlocksTab {ctx} {def} />
        {:else if !t}<p class="hint">Keine Vorlage geöffnet.</p>
        {:else if tab === 'parts'}<PartsTab {env} />
        {:else if tab === 'figure'}<FigureTab />
        {:else}<SourceTab />{/if}
      </div>
      {#if !blocksOnly}
        <div class="ed-foot">
          {#if confirmDiscard}
            <span class="hint">Entwurf wirklich verwerfen?</span>
            <button type="button" class="btn small" onclick={discard}>Ja, verwerfen</button>
            <button type="button" class="btn small" onclick={() => (confirmDiscard = false)}>Nein</button>
          {:else}
            <span class="hint">{editor.editing ? 'Gilt erst nach „Übernehmen“.' : 'Bleibt als Entwurf im Browser.'}</span>
            <button type="button" class="linkish" onclick={() => (confirmDiscard = true)}>Entwurf verwerfen</button>
          {/if}
        </div>
      {/if}
    </aside>
  {/if}
</div>

<style>
  .ed-home { display: inline-flex; align-items: center; gap: inherit; color: inherit; text-decoration: none; }
  .ed-home:hover b { color: var(--accent); }
  .ed-home:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 3px; }
</style>
