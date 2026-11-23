<script lang="ts">
  import { untrack } from 'svelte';
  import { BUILTIN } from './core/animals';
  import { buildInput, defaultSettings, saveSettings } from './core/settings';
  import { buildStatue } from './core/voxelize';
  import type { BuildResult } from './core/types';
  import { addFile, resetSettings, settings, subject } from './lib/state.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Stats from './components/Stats.svelte';
  import ModelView from './components/ModelView.svelte';
  import LayerPlan from './components/LayerPlan.svelte';
  import MaterialList from './components/MaterialList.svelte';
  import Commands from './components/Commands.svelte';
  import ExportCard from './components/ExportCard.svelte';

  const DIR = { N: 'Norden', E: 'Osten', S: 'Süden', W: 'Westen' } as const;
  const TURN = { N: 'in Originalausrichtung', E: 'um 90° nach rechts gedreht', S: 'um 180° gedreht', W: 'um 90° nach links gedreht' } as const;

  const def = $derived(subject());
  // Das Bauwerk wird nur neu berechnet, wenn sich eine Einstellung ändert, die es betrifft.
  // Scheitert eine fremde Vorlage bei einer Einstellung, zeigen wir die Katze und eine Meldung.
  const built = $derived.by((): { R: BuildResult; error: string | null } => {
    try {
      return { R: buildStatue(def, buildInput(settings)), error: null };
    } catch (e) {
      return { R: buildStatue(BUILTIN.cat, buildInput(defaultSettings(BUILTIN.cat))), error: e instanceof Error ? e.message : String(e) };
    }
  });
  const R = $derived(built.R);
  const compass = $derived(def.kind === 'animal' ? `N ↑ · ${def.name} schaut nach ${DIR[settings.facing]}` : `N ↑ · ${TURN[settings.facing]}`);
  const title = $derived(def.kind === 'animal' ? def.title + 'statue' : def.name);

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

  // Vorlagendatei auf die Seite ziehen
  let dragging = $state(false);
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  function over(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragging = true;
  }
  async function drop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragging = false;
    const f = e.dataTransfer!.files[0];
    if (f) await addFile(f);
  }
</script>

<svelte:window ondragover={over} ondragleave={e => { if (!e.relatedTarget) dragging = false; }} ondrop={drop} />

<div class="wrap" class:dropping={dragging}>
  <header class="top">
    <div class="brand">
      {#if def.kind === 'animal'}
        <h1>{def.title}<span>statue</span></h1>
      {:else}
        <h1>{def.name} <span>Bauplan</span></h1>
      {/if}
      <p>Bauvorlage für Minecraft, Ebene für Ebene von unten nach oben.</p>
    </div>
    <Stats {R} />
  </header>

  {#if built.error}
    <p class="banner" role="alert">„{def.name}“ lässt sich mit diesen Einstellungen nicht bauen: {built.error}</p>
  {/if}

  <div class="app">
    <SettingsPanel {R} {def} onreset={reset} />

    <main>
      <section class="views">
        <ModelView {R} {layer} {resetToken} />
        <LayerPlan {R} bind:layer animal={def.name} {compass} />
      </section>

      <section class="lower">
        <MaterialList {R} {title} />
        <Commands {R} {title} />
        <ExportCard {R} {def} {title} />
      </section>
    </main>
  </div>

  {#if dragging}
    <div class="drop-hint" aria-hidden="true">Datei hier loslassen</div>
  {/if}
</div>
