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
  // Lage der Figur auf der Grundfläche: Spielraum aus dem gebauten Ergebnis, die Werte gelten nach Osten bzw. Süden
  const room = $derived(ped?.room ?? { x: [0, 0] as [number, number], z: [0, 0] as [number, number] });
  const side = (v: number, plus: string, minus: string) => v === 0 ? 'mittig' : `${Math.abs(v)} nach ${v > 0 ? plus : minus}`;
  const fixed = $derived(room.x[0] === room.x[1] && room.z[0] === room.z[1]);
  const hint = $derived(!ped ? '' : ped.adjusted
    ? `Auf ${ped.w} × ${ped.d} vergrößert, damit die ganze Figur draufpasst.`
    : `Grundfläche: ${ped.w} × ${ped.d} Blöcke (Ost–West × Nord–Süd).`);
</script>

<div class="grp">
  <label class="check"><input type="checkbox" bind:checked={settings.pedestal}> Grundfläche (Sockel)</label>
  <fieldset class="sub" hidden={!settings.pedestal}>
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
      <div class="grp">
        <div class="lbl">Lage der Figur
          {#if settings.pedX || settings.pedZ}<button type="button" class="linkish" onclick={() => { settings.pedX = 0; settings.pedZ = 0; }}>Mittig</button>{/if}
        </div>
        {#if fixed}
          <p class="hint">Die Grundfläche ist so groß wie die Figur. Mit mehr Breite oder Tiefe lässt sich die Figur darauf verschieben.</p>
        {:else}
          <RangeField id="pedX" label="Ost–West" out={side(ped?.x ?? 0, 'Osten', 'Westen')} range={{ min: room.x[0], max: room.x[1], step: 1 }} bind:value={settings.pedX} />
          <RangeField id="pedZ" label="Nord–Süd" out={side(ped?.z ?? 0, 'Süden', 'Norden')} range={{ min: room.z[0], max: room.z[1], step: 1 }} bind:value={settings.pedZ} />
        {/if}
      </div>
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
