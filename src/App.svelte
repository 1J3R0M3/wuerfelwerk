<script lang="ts">
  import { untrack } from 'svelte';
  import { ANIMALS } from './core/animals';
  import { buildInput, saveSettings } from './core/settings';
  import { buildStatue } from './core/voxelize';
  import { resetSettings, settings } from './lib/state.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Stats from './components/Stats.svelte';
  import ModelView from './components/ModelView.svelte';
  import LayerPlan from './components/LayerPlan.svelte';
  import MaterialList from './components/MaterialList.svelte';
  import Commands from './components/Commands.svelte';

  const DIR = { N: 'Norden', E: 'Osten', S: 'Süden', W: 'Westen' } as const;

  // Das Bauwerk wird nur neu berechnet, wenn sich eine Einstellung ändert, die es betrifft
  const R = $derived(buildStatue(buildInput(settings)));
  const A = $derived(ANIMALS[settings.animal]);
  const compass = $derived(`N ↑ · ${A.de} schaut nach ${DIR[settings.facing]}`);

  // Start auf der ersten Ebene der Figur, direkt über dem Sockel
  let layer = $state(untrack(() => Math.min(R.H - 1, R.pedH)));
  let resetToken = $state(0);

  $effect.pre(() => {
    const H = R.H;
    untrack(() => { if (layer > H - 1) layer = H - 1; });
  });

  $effect(() => saveSettings($state.snapshot(settings)));

  function reset() {
    resetSettings();
    resetToken++;
    layer = Math.min(R.H - 1, R.pedH);
  }
</script>

<div class="wrap">
  <header class="top">
    <div class="brand">
      <h1>{A.h1}<span>statue</span></h1>
      <p>Bauvorlage für Minecraft, Ebene für Ebene von unten nach oben.</p>
    </div>
    <Stats {R} />
  </header>

  <div class="app">
    <SettingsPanel {R} onreset={reset} />

    <main>
      <section class="views">
        <ModelView {R} {layer} {resetToken} />
        <LayerPlan {R} bind:layer animal={A.de} {compass} />
      </section>

      <section class="lower">
        <MaterialList {R} title="{A.h1}statue" />
        <Commands {R} />
      </section>
    </main>
  </div>
</div>
