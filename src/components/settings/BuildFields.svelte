<script lang="ts">
  /*
   * Reiter „Bauen“: wie das Gewählte in der Welt steht (Drehung, Grundfläche, hohl oder massiv),
   * aus welchen Blöcken es gebaut wird und wo im Spiel.
   */
  import type { BuildResult, Subject } from '../../core/types';
  import { settings } from '../../lib/state.svelte';
  import { FACING_OPTIONS, TURN_OPTIONS } from '../../lib/summary';
  import PedestalFields from '../PedestalFields.svelte';
  import Segmented from '../Segmented.svelte';
  import SwapPanel from '../SwapPanel.svelte';
  import CoordsField from '../CoordsField.svelte';

  let { R, def }: { R: BuildResult; def: Subject } = $props();
</script>

<p class="hint">Du baust gerade {def.kind === 'structure' ? 'das Bauwerk' : 'die Figur'} <b>{def.name}</b>.
  Was gebaut wird, wählst du in den Reitern „Figuren“ und „Bauwerke“.</p>

<div class="grp">
  {#if def.kind === 'animal'}
    <div class="lbl">Blickrichtung</div>
    <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
  {:else}
    <div class="lbl">Drehung</div>
    <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
    {#if def.kind === 'structure'}<p class="hint">Treppen, Türen, Zäune und Schienen drehen sich mit.</p>{/if}
  {/if}
</div>

<PedestalFields ped={R.ped} />

<div class="grp">
  <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
  <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
</div>

<SwapPanel roles={R.roles} hint={def.kind === 'animal'
  ? 'Für jeden Teil der Figur kannst du einen anderen Block nehmen. „Standard“ nutzt die Farbe aus Fell und Blockart.'
  : def.kind === 'mesh'
    ? def.groups.length > 1 ? 'Jede Farbe bzw. jedes Teil des 3D-Modells lässt sich durch einen anderen Block ersetzen.'
      : 'Die Datei hat keine Farben: die ganze Figur besteht aus einem Block, den du hier wählst.'
    : 'Jede Blockart des Bauwerks lässt sich durch einen anderen Block ersetzen.'} />

<CoordsField />
