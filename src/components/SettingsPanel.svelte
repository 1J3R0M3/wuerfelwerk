<script lang="ts">
  /*
   * Einstellungen in drei Reitern, in der Reihenfolge des Ablaufs: Figuren (einstellen), Bauwerke (Blöcke) und Bauen.
   * Unter den Reitern steht die aktuelle Auswahl des Bereichs in einer Zeile.
   */
  import type { BuildResult, Subject } from '../core/types';
  import { fileStatus, settings, type FileKind } from '../lib/state.svelte';
  import { buildSummary, figureSummary, structureSummary } from '../lib/summary';
  import { library } from '../lib/templates.svelte';
  import { TABS, tabFromStore, type TabId } from '../lib/tabs';
  import FigureFields from './settings/FigureFields.svelte';
  import StructureFields from './settings/StructureFields.svelte';
  import BuildFields from './settings/BuildFields.svelte';

  let { R, def, onreset }: { R: BuildResult; def: Subject; onreset: () => void } = $props();

  type Id = TabId;
  const count = $derived(library.structures.length);
  const summary = $derived.by(() => {
    switch (tab) {
      case 'figuren': return figureSummary(def, settings, R);
      case 'bauwerke': return structureSummary(def, R);
      default: return buildSummary(def, settings, R);
    }
  });

  /*
   * Der gewählte Reiter bleibt nach dem Neuladen erhalten (nur Bequemlichkeit, darf fehlen).
   * Ältere Seiten speicherten andere Reiter, tabFromStore übersetzt sie.
   */
  const KEY = 'tierstatue-reiter';
  function load(): Id {
    try {
      return tabFromStore(localStorage.getItem(KEY));
    } catch {
      return 'figuren';
    }
  }
  let tab = $state<Id>(load());
  $effect(() => {
    const v = tab;
    try { localStorage.setItem(KEY, v); } catch { /* privater Modus */ }
  });

  // Datei geladen (oder gescheitert): zum Reiter, in den sie gehört, dort steht auch die Meldung
  const TAB_OF: Record<FileKind, Id> = { figure: 'figuren', structure: 'bauwerke' };
  let seenSeq = fileStatus.seq;
  $effect(() => {
    const n = fileStatus.seq, k = fileStatus.kind;
    if (n === seenSeq) return;
    seenSeq = n;
    if (k) tab = TAB_OF[k];
  });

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
          {t.title}{#if t.id === 'bauwerke' && count}<span class="count">{count}</span>{/if}
        </button>
      {/each}
    </div>
    {#if summary}<p class="tab-sum">{summary}</p>{/if}

    <div class="tab-body" role="tabpanel" id="tp-{tab}" aria-labelledby="tab-{tab}">
      {#if tab === 'figuren'}<FigureFields {R} {def} />
      {:else if tab === 'bauwerke'}<StructureFields {def} />
      {:else}<BuildFields {R} {def} />{/if}
    </div>

    <button type="button" class="btn" onclick={onreset}>Alles zurücksetzen</button>
  </form>
</aside>
