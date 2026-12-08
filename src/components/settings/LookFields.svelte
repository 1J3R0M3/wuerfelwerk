<script lang="ts">
  /* Bereich „Aussehen“: Fell, Augen, Blockart und eigene Blöcke */
  import { nextSeed } from '../../core/settings';
  import type { BuildResult, Subject } from '../../core/types';
  import { settings } from '../../lib/state.svelte';
  import { FAMILY_HINT, FAMILY_OPTIONS } from '../../lib/summary';
  import Segmented from '../Segmented.svelte';
  import CoatPicker from '../CoatPicker.svelte';
  import EyePicker from '../EyePicker.svelte';
  import SwapPanel from '../SwapPanel.svelte';

  let { R, def }: { R: BuildResult; def: Subject } = $props();
</script>

{#if def.kind === 'animal'}
  <div class="grp">
    <div class="lbl">Fell</div>
    <CoatPicker coats={def.coats} bind:value={settings.coat} />
    {#if def.coats[settings.coat]?.patches}
      <button type="button" class="btn small" onclick={() => (settings.seed = nextSeed(settings.seed))}>Flecken neu verteilen</button>
    {/if}
  </div>

  <div class="grp">
    <div class="lbl">Augenfarbe</div>
    <EyePicker bind:value={settings.eyes} />
  </div>

  <div class="grp">
    <div class="lbl">Blockart</div>
    <Segmented name="family" label="Blockart" options={FAMILY_OPTIONS} bind:value={settings.family} />
    <p class="hint">{FAMILY_HINT[settings.family]}</p>
  </div>
{/if}

<SwapPanel roles={R.roles} hint={def.kind === 'animal'
  ? 'Für jeden Teil der Figur kannst du einen anderen Block nehmen. „Standard“ nutzt die Farbe aus Fell und Blockart.'
  : def.kind === 'mesh'
    ? 'STL- und OBJ-Dateien haben keine Farben. Die ganze Figur besteht aus einem Block, den du hier wählst.'
    : 'Jede Blockart des Bauwerks lässt sich durch einen anderen Block ersetzen.'} />
