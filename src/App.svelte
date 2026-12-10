<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { buildInput, saveSettings } from './core/settings';
  import { Builder } from './lib/builder.svelte';
  import { resetSettings, settings, subject } from './lib/state.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Stats from './components/Stats.svelte';
  import ModelView from './components/ModelView.svelte';
  import LayerPlan from './components/LayerPlan.svelte';
  import MaterialList from './components/MaterialList.svelte';
  import Commands from './components/Commands.svelte';
  import ExportCard from './components/ExportCard.svelte';
  import PixelIcon from './components/PixelIcon.svelte';
  import SiteNav from './components/SiteNav.svelte';
  import { editor, loadFile } from './lib/editor.svelte';
  import LoadOverlay from './components/LoadOverlay.svelte';
  import { brushCtx } from './lib/brush.svelte';
  import { library } from './lib/templates.svelte';
  import { currentPage, startRouting, syncUrl } from './lib/route.svelte';
  import { plan, rememberLayer } from './lib/plan.svelte';
  import { startLayer } from './core/plan';

  const DIR = { N: 'Norden', E: 'Osten', S: 'Süden', W: 'Westen' } as const;
  const TURN = { N: 'in Originalausrichtung', E: 'um 90° nach rechts gedreht', S: 'um 180° gedreht', W: 'um 90° nach links gedreht' } as const;

  const def = $derived(subject());
  // Nur Einstellungen, die das Bauwerk betreffen, lösen eine neue Berechnung aus. Sie läuft im Web Worker.
  // Scheitert eine fremde Vorlage bei einer Einstellung, zeigen wir die Katze und eine Meldung.
  const input = $derived(buildInput(settings));
  const builder = new Builder(untrack(() => def), untrack(() => input));
  $effect(() => builder.request(def, input));
  onDestroy(() => builder.destroy());
  const built = $derived(builder.built);
  // Von Hand im Editor geänderte Blöcke kommen auf das gebaute Raster, alles Weitere (Plan, Liste, Export) sieht das Ergebnis
  const ctx = $derived(brushCtx(built));
  const R = $derived(ctx?.R ?? built.R);
  const compass = $derived(def.kind === 'animal' ? `N ↑ · ${def.name} schaut nach ${DIR[settings.facing]}` : `N ↑ · ${TURN[settings.facing]}`);
  const title = $derived(def.kind === 'animal' ? def.title + 'statue' : def.name);
  // Kopf im Titel: Katze und Kuh haben ein eigenes Bild, alles andere bekommt Steinziegel
  const head = $derived(def.id === 'cat' ? 'cat' : def.id === 'cow' ? 'cow' : 'bricks');

  /*
   * Ebene im Bauplan: die zuletzt angesehene dieser Figur bzw. dieses Bauwerks, sonst die erste direkt über dem Sockel.
   * Maßgeblich ist die Figur, zu der das angezeigte Raster gehört (built.def), nicht die gerade gewählte:
   * so passt die Ebene immer zum Raster, auch während der Worker noch rechnet.
   */
  const planId = $derived(built.def.id);
  let layerOf = untrack(() => planId);
  let layer = $state(untrack(() => startLayer(plan.layers[planId], R.H, R.pedH)));
  let resetToken = $state(0);

  $effect.pre(() => {
    const id = planId, H = R.H, pedH = R.pedH;
    untrack(() => {
      if (id !== layerOf) { layerOf = id; layer = startLayer(plan.layers[id], H, pedH); }
      else if (layer > H - 1) layer = H - 1;
    });
  });
  $effect(() => {
    const id = planId, v = layer;
    untrack(() => rememberLayer(id, v));
  });

  $effect(() => saveSettings($state.snapshot(settings)));

  /* Unterseiten: Bauplan (#/) und Editor (#/editor). Der Editor wird erst beim ersten Öffnen geladen. */
  onMount(startRouting);
  $effect(syncUrl);
  const page = $derived(currentPage());
  let editorModule: Promise<typeof import('./components/editor/Editor.svelte')> | null = null;
  const loadEditor = () => (editorModule ??= import('./components/editor/Editor.svelte'));
  $effect(() => {
    const name = page.name === 'editor' ? (editor.subject ? library.all[editor.subject]?.name : editor.doc?.name) : title;
    document.title = page.name === 'editor' ? `${name ?? 'Editor'} – Editor · Würfelwerk` : `${name} – Würfelwerk · Bauvorlagen für Minecraft`;
  });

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
    if (f) await loadFile(f);
  }
</script>

<svelte:window ondragover={e => { if (!editor.open) over(e); }} ondragleave={e => { if (!e.relatedTarget) dragging = false; }} ondrop={e => { if (!editor.open) drop(e); }} />

{#if page.name === 'editor'}
  {#await loadEditor()}
    <p class="editor-loading" role="status">Editor wird geladen …</p>
  {:then { default: Editor }}
    <Editor />
  {:catch e}
    <p class="banner" role="alert">Der Editor ließ sich nicht laden: {e instanceof Error ? e.message : String(e)}. <a href="#/">Zurück zum Bauplan</a></p>
  {/await}
{:else}
<div class="wrap" class:dropping={dragging}>
  <SiteNav page="plan" />
  <header class="top">
    <div class="brand">
      <PixelIcon name={head} size={48} />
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
      <!--
        Zwei Spalten, die sich unabhängig füllen: links Modell, Materialliste, Export, rechts Ebenenplan und Befehle.
        Ist der Ebenenplan höher als das Modell, rückt die Materialliste trotzdem direkt unter das Modell.
        Schmal stehen alle Karten untereinander: Modell, Ebenenplan, Materialliste, Export, Befehle.
      -->
      <section class="board">
        <div class="col">
          <ModelView {R} {ctx} {layer} {resetToken} busy={builder.busy} />
          <MaterialList {R} {title} />
          <ExportCard {R} {def} {title} />
        </div>
        <div class="col">
          <LayerPlan {R} bind:layer animal={def.name} {compass} />
          <Commands {R} {title} />
        </div>
      </section>
    </main>
  </div>

  {#if dragging}
    <div class="drop-hint" aria-hidden="true">Datei hier loslassen</div>
  {/if}
</div>
{/if}

<LoadOverlay />

<style>
  .editor-loading { position: fixed; inset: 0; display: grid; place-items: center; margin: 0; color: var(--muted); }
</style>
