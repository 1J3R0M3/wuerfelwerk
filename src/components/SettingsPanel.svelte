<script lang="ts">
  import { RANGES, nextSeed } from '../core/settings';
  import type { Family } from '../core/blocks';
  import type { BuildResult, Facing, Option, Subject } from '../core/types';
  import { chooseAnimal, settings } from '../lib/state.svelte';
  import { library } from '../lib/templates.svelte';
  import Segmented from './Segmented.svelte';
  import RangeField from './RangeField.svelte';
  import CoatPicker from './CoatPicker.svelte';
  import EyePicker from './EyePicker.svelte';
  import SwapPanel from './SwapPanel.svelte';
  import PedestalFields from './PedestalFields.svelte';
  import TemplatePanel from './TemplatePanel.svelte';

  let { R, def, onreset }: { R: BuildResult; def: Subject; onreset: () => void } = $props();

  const animals = $derived(Object.values(library.all).filter(d => d.kind === 'animal').map(d => [d.id, d.name] as Option));
  const FAMILY_OPTIONS: [Family, string][] = [['concrete', 'Beton'], ['wool', 'Wolle'], ['terracotta', 'Keramik']];
  const FACING_OPTIONS: [Facing, string][] = [['N', 'Nord'], ['E', 'Ost'], ['S', 'Süd'], ['W', 'West']];
  const TURN_OPTIONS: [Facing, string][] = [['N', 'Original'], ['E', '90° ⟳'], ['S', '180°'], ['W', '90° ⟲']];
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
      <Segmented name="animal" label="Tier" options={animals} value={settings.animal} onchange={chooseAnimal} />
    </div>

    <TemplatePanel {def} />

    {#if def.kind === 'animal'}
    <!-- Einstellmöglichkeiten der Vorlage, z. B. Haltung, Schwanz, Hörner -->
    {#each def.options as o (def.id + o.key)}
      <div class="grp">
        <div class="lbl">{o.label}</div>
        <Segmented name="opt-{o.key}" label={o.label} options={o.choices} value={settings.opts[o.key]}
          onchange={v => (settings.opts[o.key] = v)} />
        {#if o.hint}<p class="hint">{o.hint}</p>{/if}
      </div>
    {/each}

    <RangeField id="scale" label="Größe" out="{R.statueH} Blöcke hoch" range={RANGES.scale} bind:value={settings.scale} />

    <div class="grp">
      <div class="lbl">Fell</div>
      <CoatPicker coats={def.coats} bind:value={settings.coat} />
      {#if def.coats[settings.coat]?.patches}
        <button type="button" class="btn small" onclick={() => (settings.seed = nextSeed(settings.seed))}>Flecken neu verteilen</button>
      {/if}
    </div>

    <div class="grp">
      <div class="lbl">Blockart</div>
      <Segmented name="family" label="Blockart" options={FAMILY_OPTIONS} bind:value={settings.family} />
      <p class="hint">{FAMILY_HINT[settings.family]}</p>
    </div>
    {/if}

    <SwapPanel roles={R.roles} hint={def.kind === 'animal'
      ? 'Für jeden Teil der Figur kannst du einen anderen Block nehmen. „Standard“ nutzt die Farbe aus Fell und Blockart.'
      : 'Jede Blockart des Bauwerks lässt sich durch einen anderen Block ersetzen.'} />

    {#if def.kind === 'animal'}
    <div class="grp">
      <div class="lbl">Augenfarbe</div>
      <EyePicker bind:value={settings.eyes} />
    </div>

    <RangeField id="head" label="Kopfgröße" out={headText(settings.head)} range={RANGES.head} bind:value={settings.head} />

    <div class="grp">
      <div class="lbl">Blickrichtung</div>
      <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
    </div>
    {:else}
    <div class="grp">
      <div class="lbl">Drehung</div>
      <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
      <p class="hint">Treppen, Türen, Zäune und Schienen drehen sich mit.</p>
    </div>
    {/if}

    <div class="grp">
      <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
      <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
    </div>

    <PedestalFields ped={R.ped} />

    <button type="button" class="btn" onclick={onreset}>Alles zurücksetzen</button>
  </form>
</aside>
