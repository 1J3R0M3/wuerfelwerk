<script lang="ts">
  import { ANIMALS, ANIMAL_OPTIONS } from '../core/animals';
  import { RANGES, nextSeed, switchAnimal } from '../core/settings';
  import type { Family } from '../core/blocks';
  import type { BuildResult, Facing } from '../core/types';
  import { settings } from '../lib/state.svelte';
  import Segmented from './Segmented.svelte';
  import RangeField from './RangeField.svelte';
  import CoatPicker from './CoatPicker.svelte';
  import EyePicker from './EyePicker.svelte';
  import SwapPanel from './SwapPanel.svelte';
  import PedestalFields from './PedestalFields.svelte';

  let { R, onreset }: { R: BuildResult; onreset: () => void } = $props();

  const A = $derived(ANIMALS[settings.animal]);
  const FAMILY_OPTIONS: [Family, string][] = [['concrete', 'Beton'], ['wool', 'Wolle'], ['terracotta', 'Keramik']];
  const FACING_OPTIONS: [Facing, string][] = [['N', 'Nord'], ['E', 'Ost'], ['S', 'Süd'], ['W', 'West']];
  const FAMILY_HINT: Record<Family, string> = {
    concrete: 'Beton hat die kräftigsten Farben.',
    wool: 'Wolle ist leicht zu bekommen, brennt aber.',
    terracotta: 'Augen, Nase und Innenohren sind aus Beton, damit sie kräftig wirken.',
  };
  const headText = (h: number) => h < 0.95 ? 'Klein' : h > 1.15 ? 'Groß' : h > 1.02 ? 'Etwas größer' : 'Normal';
</script>

<aside class="panel" aria-label="Einstellungen">
  <form autocomplete="off" onsubmit={e => e.preventDefault()}>
    <div class="grp">
      <div class="lbl">Tier</div>
      <Segmented name="animal" label="Tier" options={ANIMAL_OPTIONS} value={settings.animal} onchange={a => switchAnimal(settings, a)} />
    </div>

    <div class="grp">
      <div class="lbl">Haltung</div>
      <Segmented name="pose" label="Haltung" options={A.poses} bind:value={settings.pose} />
    </div>

    <RangeField id="scale" label="Größe" out="{R.statueH} Blöcke hoch" range={RANGES.scale} bind:value={settings.scale} />

    <div class="grp">
      <div class="lbl">Fell</div>
      <CoatPicker coats={A.coats} bind:value={settings.coat} />
      {#if A.coats[settings.coat]?.patches}
        <button type="button" class="btn small" onclick={() => (settings.seed = nextSeed(settings.seed))}>Flecken neu verteilen</button>
      {/if}
    </div>

    <div class="grp">
      <div class="lbl">Blockart</div>
      <Segmented name="family" label="Blockart" options={FAMILY_OPTIONS} bind:value={settings.family} />
      <p class="hint">{FAMILY_HINT[settings.family]}</p>
    </div>

    <SwapPanel roles={R.roles} />

    <div class="grp">
      <div class="lbl">Augenfarbe</div>
      <EyePicker bind:value={settings.eyes} />
    </div>

    <div class="grp">
      <div class="lbl">Schwanz</div>
      <Segmented name="tail" label="Schwanz" options={A.tails} bind:value={settings.tail} />
    </div>

    {#each A.extras as x (x.key)}
      <div class="grp">
        <div class="lbl">{x.label}</div>
        <Segmented name={x.key} label={x.label} options={x.options} value={settings[x.key]}
          onchange={v => Object.assign(settings, { [x.key]: v })} />
        {#if x.hint}<p class="hint">{x.hint}</p>{/if}
      </div>
    {/each}

    <RangeField id="head" label="Kopfgröße" out={headText(settings.head)} range={RANGES.head} bind:value={settings.head} />

    <div class="grp">
      <div class="lbl">Blickrichtung</div>
      <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
    </div>

    <div class="grp">
      <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
      <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
    </div>

    <PedestalFields ped={R.ped} />

    <button type="button" class="btn" onclick={onreset}>Alles zurücksetzen</button>
  </form>
</aside>
