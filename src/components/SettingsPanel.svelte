<script lang="ts">
  /*
   * Einstellungen in drei Reitern, in der Reihenfolge des Ablaufs: Figuren (einstellen), Bauwerke (Blöcke) und Bauen.
   * Unter den Reitern steht die aktuelle Auswahl des Bereichs in einer Zeile.
   */
  import type { BuildResult, FigureDef, StructureDef } from '../core/types';
  import { settings } from '../lib/state.svelte';
  import { preset } from '../lib/figures.svelte';
  import { buildSummary, figureSummary, structureSummary } from '../lib/summary';
  import { library } from '../lib/templates.svelte';
  import { TABS } from '../lib/tabs';
  import { saveTab, ui } from '../lib/ui.svelte';
  import FigureFields from './settings/FigureFields.svelte';
  import StructureFields from './settings/StructureFields.svelte';
  import BuildFields from './settings/BuildFields.svelte';

  interface Props {
    /** gewählte Figur und ihr Raster */
    fig: FigureDef; figR: BuildResult;
    /** gewähltes Bauwerk (oder keins) und sein Raster mit Sockel */
    bau: StructureDef | null; bauR: BuildResult;
    onreset: () => void;
  }
  let { fig, figR, bau, bauR, onreset }: Props = $props();

  const tab = $derived(ui.tab);
  const count = $derived(library.structures.length);
  const summary = $derived.by(() => {
    switch (tab) {
      case 'figuren': return figureSummary(fig, preset(), figR);
      case 'bauwerke': return bau ? structureSummary(bau, bauR) : '';
      default: return bau ? buildSummary(bau, settings, bauR) : '';
    }
  });

  // Der gewählte Reiter liegt in ui (er bestimmt auch die Hauptansicht) und bleibt nach dem Neuladen erhalten
  $effect(() => { void ui.tab; saveTab(); });

  /* Pfeiltasten, Pos1 und Ende wechseln den Reiter */
  function key(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'Home' ? -i : e.key === 'End' ? TABS.length - 1 - i : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + TABS.length) % TABS.length;
    ui.tab = TABS[n].id;
    document.getElementById(`tab-${TABS[n].id}`)?.focus();
  }
</script>

<aside class="panel" aria-label="Einstellungen">
  <form autocomplete="off" onsubmit={e => e.preventDefault()}>
    <div class="tabs" role="tablist" aria-label="Bereiche der Einstellungen">
      {#each TABS as t, i (t.id)}
        <button type="button" role="tab" id="tab-{t.id}" aria-controls="tp-{t.id}" aria-selected={tab === t.id}
          tabindex={tab === t.id ? 0 : -1} onclick={() => (ui.tab = t.id)} onkeydown={e => key(e, i)}>
          {t.title}{#if t.id === 'bauwerke' && count}<span class="count">{count}</span>{/if}
        </button>
      {/each}
    </div>
    {#if summary}<p class="tab-sum">{summary}</p>{/if}

    <div class="tab-body" role="tabpanel" id="tp-{tab}" aria-labelledby="tab-{tab}">
      {#if tab === 'figuren'}<FigureFields R={figR} def={fig} />
      {:else if tab === 'bauwerke'}<StructureFields def={bau} />
      {:else}<BuildFields R={bauR} def={bau} />{/if}
    </div>

    {#if tab !== 'bauwerke'}
      <button type="button" class="btn" onclick={onreset}
        title={tab === 'figuren' ? 'Form und Muster dieser Figur auf Standard' : 'Drehung, Grundfläche und Materialien auf Standard'}>
        {tab === 'figuren' ? 'Figur zurücksetzen' : 'Einstellungen zurücksetzen'}</button>
    {/if}
  </form>
</aside>
