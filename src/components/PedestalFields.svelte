<script lang="ts">
  import type { BuildResult } from '../core/types';
  import { RANGES } from '../core/settings';
  import { settings } from '../lib/state.svelte';
  import Segmented from './Segmented.svelte';
  import RangeField from './RangeField.svelte';
  import BlockOptions from './BlockOptions.svelte';

  let { ped }: { ped: BuildResult['ped'] } = $props();

  const bl = (n: number) => n === 1 ? '1 Block' : `${n} Blöcke`;
  const custom = $derived(settings.pedSize === 'custom');
  const hint = $derived(!ped ? '' : ped.adjusted
    ? `Auf ${ped.w} × ${ped.d} vergrößert, damit die ganze Figur draufpasst.`
    : `Grundfläche: ${ped.w} × ${ped.d} Blöcke (Ost–West × Nord–Süd).`);
</script>

<div class="grp">
  <label class="check"><input type="checkbox" bind:checked={settings.pedestal}> Grundfläche (Sockel)</label>
  <fieldset class="sub" disabled={!settings.pedestal}>
    <div class="grp">
      <div class="lbl">Form</div>
      <Segmented name="pedShape" label="Form der Grundfläche" options={[['rect', 'Eckig'], ['round', 'Rund']]} bind:value={settings.pedShape} />
    </div>
    <div class="grp">
      <div class="lbl">Größe der Grundfläche</div>
      <Segmented name="pedSize" label="Größe der Grundfläche" options={[['auto', 'Automatisch'], ['custom', 'Eigene Maße']]} bind:value={settings.pedSize} />
    </div>
    {#if custom}
      <RangeField id="pedW" label="Breite (Ost–West)" out={bl(settings.pedW)} range={RANGES.pedW} bind:value={settings.pedW} />
      <RangeField id="pedD" label="Tiefe (Nord–Süd)" out={bl(settings.pedD)} range={RANGES.pedD} bind:value={settings.pedD} />
    {:else}
      <RangeField id="pedMargin" label="Rand um die Figur" out={settings.pedMargin === 0 ? 'kein Rand' : bl(settings.pedMargin)}
        range={RANGES.pedMargin} bind:value={settings.pedMargin} />
    {/if}
    <p class="hint">{hint}</p>
    <RangeField id="pedH" label="Höhe" out={bl(settings.pedH)} range={RANGES.pedH} bind:value={settings.pedH} />
    <div class="grp">
      <div class="lbl"><label for="pedMat">Material</label></div>
      <select id="pedMat" bind:value={settings.pedMat}><BlockOptions /></select>
    </div>
  </fieldset>
</div>
