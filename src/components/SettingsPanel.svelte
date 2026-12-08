<script lang="ts">
  /*
   * Einstellungen in Reitern: Figur, Aussehen, Bauen und Dateien (Vorlagen & Import).
   * Unter den Reitern steht die aktuelle Auswahl des Bereichs in einer Zeile.
   */
  import type { BuildResult, Subject } from '../core/types';
  import { fileStatus, settings } from '../lib/state.svelte';
  import { buildSummary, figureSummary, lookSummary } from '../lib/summary';
  import { library } from '../lib/templates.svelte';
  import FigureFields from './settings/FigureFields.svelte';
  import LookFields from './settings/LookFields.svelte';
  import BuildFields from './settings/BuildFields.svelte';
  import TemplatePanel from './TemplatePanel.svelte';

  let { R, def, onreset }: { R: BuildResult; def: Subject; onreset: () => void } = $props();

  type Id = 'figure' | 'look' | 'build' | 'files';
  const TABS: { id: Id; title: string }[] = [
    { id: 'figure', title: 'Figur' }, { id: 'look', title: 'Aussehen' }, { id: 'build', title: 'Bauen' }, { id: 'files', title: 'Dateien' },
  ];
  const files = $derived(library.custom.length + library.structures.length + library.meshes.length);
  const summary = $derived.by(() => {
    switch (tab) {
      case 'figure': return figureSummary(def, settings, R);
      case 'look': return lookSummary(def, settings, R);
      case 'build': return buildSummary(settings, R);
      default: return '';
    }
  });

  /* Der gewählte Reiter bleibt nach dem Neuladen erhalten (nur Bequemlichkeit, darf fehlen) */
  const KEY = 'tierstatue-reiter';
  function load(): Id {
    try {
      const v = localStorage.getItem(KEY);
      return TABS.some(t => t.id === v) ? v as Id : 'figure';
    } catch {
      return 'figure';
    }
  }
  let tab = $state<Id>(load());
  $effect(() => {
    const v = tab;
    try { localStorage.setItem(KEY, v); } catch { /* privater Modus */ }
  });

  // Fehler beim Laden einer Datei: den Reiter mit der Meldung zeigen
  $effect(() => { if (fileStatus.errors.length) tab = 'files'; });

  /* Pfeiltasten, Pos1 und Ende wechseln den Reiter */
  function key(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'Home' ? -i : e.key === 'End' ? TABS.length - 1 - i : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + TABS.length) % TABS.length;
    tab = TABS[n].id;
    document.getElementById(`tab-${TABS[n].id}`)?.focus();
  }
</script>

<aside class="panel" aria-label="Einstellungen">
  <form autocomplete="off" onsubmit={e => e.preventDefault()}>
    <div class="tabs" role="tablist" aria-label="Bereiche der Einstellungen">
      {#each TABS as t, i (t.id)}
        <button type="button" role="tab" id="tab-{t.id}" aria-controls="tp-{t.id}" aria-selected={tab === t.id}
          tabindex={tab === t.id ? 0 : -1} onclick={() => (tab = t.id)} onkeydown={e => key(e, i)}>
          {t.title}{#if t.id === 'files' && files}<span class="count">{files}</span>{/if}
        </button>
      {/each}
    </div>
    {#if summary}<p class="tab-sum">{summary}</p>{/if}

    <div class="tab-body" role="tabpanel" id="tp-{tab}" aria-labelledby="tab-{tab}">
      {#if tab === 'figure'}<FigureFields {R} {def} />
      {:else if tab === 'look'}<LookFields {R} {def} />
      {:else if tab === 'build'}<BuildFields {R} />
      {:else}<TemplatePanel {def} />{/if}
    </div>

    <button type="button" class="btn" onclick={onreset}>Alles zurücksetzen</button>
  </form>
</aside>
