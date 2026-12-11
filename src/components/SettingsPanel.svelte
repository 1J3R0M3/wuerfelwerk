<script lang="ts">
  /*
   * Linke Spalte: Einstellungen des Reiters, der oben in der Kopfzeile gewählt ist (Figuren, Bauwerke, Bauen).
   * Darunter steht die aktuelle Auswahl des Bereichs in einer Zeile.
   */
  import type { BuildResult, FigureDef, StructureDef } from '../core/types';
  import { settings } from '../lib/state.svelte';
  import { preset } from '../lib/figures.svelte';
  import { buildSummary, figureSummary, structureSummary } from '../lib/summary';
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
  const summary = $derived.by(() => {
    switch (tab) {
      case 'figuren': return figureSummary(fig, preset(), figR);
      case 'bauwerke': return bau ? structureSummary(bau, bauR) : '';
      default: return bau ? buildSummary(bau, settings, bauR) : '';
    }
  });

  // Der gewählte Reiter liegt in ui (er bestimmt auch die Hauptansicht) und bleibt nach dem Neuladen erhalten
  $effect(() => { void ui.tab; saveTab(); });

</script>

<aside class="panel" aria-label="Einstellungen">
  <form autocomplete="off" onsubmit={e => e.preventDefault()}>
    <h2 class="panel-h">{TABS.find(x => x.id === tab)?.title}</h2>
    {#if summary}<p class="tab-sum">{summary}</p>{/if}

    <div class="tab-body">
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

<style>
  .panel-h { margin: 0 0 2px; font-family: var(--f-display); font-size: 18px; }
</style>
