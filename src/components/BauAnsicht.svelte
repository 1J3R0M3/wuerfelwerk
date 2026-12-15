<script lang="ts">
  /*
   * Bauansicht im Vollbild: alles, was man beim Bauen im Spiel braucht, und sonst nichts.
   * Links groß der Ebenenplan zum Abhaken, rechts das 3D-Modell bis zur aktuellen Ebene, oben Fortschritt und Export.
   */
  import type { BuildResult, Facing, StructureDef } from '../core/types';
  import type { BrushCtx } from '../lib/brush.svelte';
  import { layerProgress, rowKeys } from '../core/plan';
  import { plan } from '../lib/plan.svelte';
  import { activeVorhaben, progressKey } from '../lib/vorhaben.svelte';
  import LayerPlan from './LayerPlan.svelte';
  import ModelView from './ModelView.svelte';
  import MaterialList from './MaterialList.svelte';
  import ExportDialog from './ExportDialog.svelte';
  import PixelIcon from './PixelIcon.svelte';

  interface Props {
    R: BuildResult; def: StructureDef; ctx: BrushCtx | null; layer: number; facing: Facing; compass: string; title: string;
    busy: boolean; resetToken: number; onclose: () => void;
  }
  let { R, def, ctx, layer = $bindable(), facing, compass, title, busy, resetToken, onclose }: Props = $props();

  let exporting = $state(false);
  let showMaterials = $state(false);

  // Fortschritt über alle Ebenen, wie im Ebenenplan; top: oberste Ebene, bis zu der von unten alles fertig ist
  const progress = $derived.by(() => {
    const done = new Set(plan.done[progressKey()] ?? []);
    const all = rowKeys(R).map(k => layerProgress(k, done)), p = all.filter(x => x.rows);
    let top = -1;
    while (top + 1 < all.length && all[top + 1].complete) top++;
    return { total: p.length, finished: p.filter(x => x.complete).length, top };
  });
  /** 3D zeigt nur, was schon gebaut ist */
  let builtOnly = $state(false);

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape' && !exporting) onclose();
  }
</script>

<svelte:window onkeydown={key} />

<div class="ba">
  <header class="ba-top">
    <span class="ba-brand"><PixelIcon name="bricks" size={22} /><b>{activeVorhaben()?.name ?? def.name}</b></span>
    <span class="ba-prog" title="Fertige Ebenen">
      <span class="bar" aria-hidden="true"><i style:width="{progress.total ? (progress.finished / progress.total) * 100 : 0}%"></i></span>
      {progress.finished} von {progress.total} Ebenen fertig
    </span>
    <span class="ba-actions">
      <button type="button" class="btn" aria-pressed={showMaterials} onclick={() => (showMaterials = !showMaterials)}>Materialliste</button>
      <button type="button" class="btn primary" onclick={() => (exporting = true)}>Exportieren …</button>
      <button type="button" class="btn" onclick={onclose} title="Zurück zum Reiter „Bauen“ (Esc)">Schließen</button>
    </span>
  </header>
  <div class="ba-body">
    <div class="ba-plan"><LayerPlan {R} bind:layer animal={def.name} {compass} /></div>
    <div class="ba-side">
      <ModelView {R} {def} {ctx} layer={builtOnly ? progress.top : layer} cut={builtOnly ? true : null} {facing} {resetToken} {busy}
        title={builtOnly ? 'Schon gebaut' : '3D'} />
      <label class="check"><input type="checkbox" bind:checked={builtOnly}> Im 3D nur zeigen, was schon fertig ist</label>
      {#if showMaterials}<MaterialList {R} {title} />{/if}
    </div>
  </div>
</div>

<ExportDialog {R} {def} {title} bind:open={exporting} />

<style>
  .ba { min-height: 100vh; display: flex; flex-direction: column; gap: 12px; padding: 12px 16px 24px; }
  .ba-top { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .ba-brand { display: inline-flex; align-items: center; gap: 8px; font-family: var(--f-display); font-size: 20px; }
  .ba-prog { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13.5px; }
  .bar { display: inline-block; width: 120px; height: 8px; border-radius: 4px; background: var(--sunken); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .ba-actions { display: flex; gap: 8px; margin-left: auto; flex-wrap: wrap; }
  .ba-body { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; align-items: start; }
  .ba-side { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 12px; }
  @media (max-width: 900px) {
    .ba-body { grid-template-columns: minmax(0, 1fr); }
    .ba-side { position: static; }
  }
</style>
