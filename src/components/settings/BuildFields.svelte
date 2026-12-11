<script lang="ts">
  /*
   * Reiter „Bauen“: wie das gewählte Bauwerk in der Welt steht (Drehung, Grundfläche, hohl oder massiv),
   * aus welchen Blöcken es gebaut wird und wo im Spiel.
   */
  import type { BuildResult, StructureDef } from '../../core/types';
  import { settings } from '../../lib/state.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { FACING_OPTIONS, TURN_OPTIONS } from '../../lib/summary';
  import PedestalFields from '../PedestalFields.svelte';
  import Segmented from '../Segmented.svelte';
  import SwapPanel from '../SwapPanel.svelte';
  import CoordsField from '../CoordsField.svelte';

  let { R, def }: { R: BuildResult; def: StructureDef | null } = $props();
  const byPart = $derived(!!def?.parts && settings.swapBy === 'part');
</script>

{#if !def}
  <p class="hint">Noch kein Bauwerk gewählt. Gebaut wird immer ein Bauwerk:</p>
  <div class="tpl-actions">
    <button type="button" class="btn small primary" onclick={() => (ui.tab = 'figuren')}>Figur als Bauwerk speichern</button>
    <button type="button" class="btn small" onclick={() => (ui.tab = 'bauwerke')}>Bauwerk wählen oder laden</button>
  </div>
{:else}
  <button type="button" class="btn primary" onclick={() => (ui.full = true)}
    title="Ebenenplan und 3D groß, zum Bauen im Spiel; mit Export">Bauansicht öffnen</button>
  <p class="hint">Du baust <b>{def.name}</b>{#if def.origin}{' '}(aus {def.origin.name}){/if}. Ein anderes Bauwerk wählst du im Reiter „Bauwerke“.</p>

  <div class="grp">
    {#if def.origin}
      <div class="lbl">Blickrichtung</div>
      <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
    {:else}
      <div class="lbl">Drehung</div>
      <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
      <p class="hint">Treppen, Türen, Zäune und Schienen drehen sich mit.</p>
    {/if}
  </div>

  <PedestalFields ped={R.ped} />

  <div class="grp">
    <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
    <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
  </div>

  {#if def.parts}
    <div class="grp">
      <div class="lbl">Materialien tauschen</div>
      <Segmented name="swapBy" label="Materialien tauschen" options={[['part', 'Nach Teilen'], ['block', 'Nach Blockart']]} bind:value={settings.swapBy} />
    </div>
  {/if}
  <SwapPanel roles={R.roles} by={byPart ? 'part' : 'block'} hint={byPart
    ? 'Für jeden Teil der Figur (Kopf, Augen, Flecken …) kannst du einen anderen Block nehmen. „Standard“ ist der Block aus der Figur.'
    : 'Jede Blockart lässt sich überall im Bauwerk durch einen anderen Block ersetzen.'} />

  <CoordsField />
{/if}
