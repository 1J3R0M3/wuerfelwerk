<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { buildInput, defaultSettings, figureInput } from './core/settings';
  import { neutralInput } from './core/bauwerk';
  import { BUILTIN } from './core/animals';
  import { Builder } from './lib/builder.svelte';
  import { bauwerkDef, resetSettings, saveBuildSettings, settings } from './lib/state.svelte';
  import { figure, figureDef, preset, resetPreset, saveFigures } from './lib/figures.svelte';
  import { ui } from './lib/ui.svelte';
  import { progressKey, saveVorhaben, syncActive } from './lib/vorhaben.svelte';
  import { noteSeen, readNote } from './lib/migrate';
  import { actions, saveFigureAsBauwerk } from './lib/actions.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Stats from './components/Stats.svelte';
  import ModelView from './components/ModelView.svelte';
  import { DIR_NAME } from './render/compass';
  import LayerPlan from './components/LayerPlan.svelte';
  import MaterialList from './components/MaterialList.svelte';
  import Commands from './components/Commands.svelte';
  import ExportCard from './components/ExportCard.svelte';
  import PixelIcon from './components/PixelIcon.svelte';
  import SiteNav from './components/SiteNav.svelte';
  import BauAnsicht from './components/BauAnsicht.svelte';
  import { editor, loadFile } from './lib/editor.svelte';
  import LoadOverlay from './components/LoadOverlay.svelte';
  import { brushCtx } from './lib/brush.svelte';
  import { library } from './lib/templates.svelte';
  import { currentPage, startRouting, syncUrl } from './lib/route.svelte';
  import { plan, rememberLayer } from './lib/plan.svelte';
  import { startLayer } from './core/plan';

  const TURN = { N: 'in Originalausrichtung', E: 'um 90° nach rechts gedreht', S: 'um 180° gedreht', W: 'um 90° nach links gedreht' } as const;

  /*
   * Zwei Berechnungen, beide im Web Worker: die gewählte Figur allein (Reiter „Figuren“) und das gewählte Bauwerk
   * mit Drehung, Sockel und Tausch (Reiter „Bauwerke“ und „Bauen“). Nur was das Raster ändert, rechnet neu.
   * Scheitert eine fremde Vorlage bei einer Einstellung, zeigen wir die Katze und eine Meldung.
   */
  const fig = $derived(figureDef());
  const figIn = $derived(figureInput(fig, preset()));
  const figBuilder = new Builder(untrack(() => fig), untrack(() => figIn));
  $effect(() => figBuilder.request(fig, figIn));

  const bau = $derived(bauwerkDef());
  const input = $derived(buildInput(settings));
  // ohne Bauwerk rechnet der zweite Worker nichts; sein erstes Ergebnis ist nur ein Platzhalter
  const builder = new Builder(untrack(() => bau ?? BUILTIN.cat), untrack(() => bau ? input : buildInput(defaultSettings(BUILTIN.cat))));
  $effect(() => { if (bau) builder.request(bau, input); });
  // Reiter „Bauwerke“: das Bauwerk, wie es gespeichert ist (nach Norden, ohne Sockel und Tausch); rechnet erst, wenn gezeigt
  const shapeBuilder = new Builder(BUILTIN.cat, neutralInput(BUILTIN.cat));
  $effect(() => { if (bau && ui.tab === 'bauwerke') shapeBuilder.request(bau, neutralInput(bau)); });
  const shapeBuilt = $derived(shapeBuilder.built);
  const shapeCtx = $derived(bau && shapeBuilt.def === bau ? brushCtx(shapeBuilt) : null);
  const shapeR = $derived(shapeCtx?.R ?? shapeBuilt.R);
  onDestroy(() => { builder.destroy(); figBuilder.destroy(); shapeBuilder.destroy(); });
  const built = $derived(builder.built);
  const figBuilt = $derived(figBuilder.built);

  /** Was die Hauptansicht zeigt: im Reiter „Figuren“ die Figur, sonst das Bauwerk (falls eins gewählt ist) */
  const showFigure = $derived(ui.tab === 'figuren');
  const def = $derived(showFigure ? fig : bau);
  // Von Hand im Editor geänderte Blöcke kommen auf das gebaute Raster, alles Weitere (Plan, Liste, Export) sieht das Ergebnis
  const ctx = $derived(brushCtx(built));
  const R = $derived(ctx?.R ?? built.R);
  const compass = $derived(bau?.origin ? `N ↑ · ${bau.name} schaut nach ${DIR_NAME[settings.facing]}` : `N ↑ · ${TURN[settings.facing]}`);
  const title = $derived(!def ? 'Würfelwerk' : def.kind === 'animal' ? def.title + 'statue' : def.name);
  // Kopf im Titel: Katze und Kuh haben ein eigenes Bild, alles andere bekommt Steinziegel
  const headOf = (id: string | undefined) => id === 'cat' ? 'cat' : id === 'cow' ? 'cow' : 'bricks';
  const head = $derived(headOf(def?.kind === 'structure' ? def.origin?.figure : def?.id));

  /*
   * Ebene im Bauplan: die zuletzt angesehene dieser Figur bzw. dieses Bauwerks, sonst die erste direkt über dem Sockel.
   * Maßgeblich ist die Figur, zu der das angezeigte Raster gehört (built.def), nicht die gerade gewählte:
   * so passt die Ebene immer zum Raster, auch während der Worker noch rechnet.
   */
  const planId = $derived(built.def === bau ? progressKey() : built.def.id);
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

  $effect(() => saveBuildSettings($state.snapshot(settings)));
  $effect(() => saveFigures($state.snapshot(figure)));
  $effect(syncActive);
  $effect(saveVorhaben);

  /* Einmaliger Hinweis nach der Übernahme alter Daten */
  const note = readNote();
  let showNote = $state(!!note && !note.seen && note.made.length > 0);
  function closeNote() { showNote = false; noteSeen(); }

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
    if (ui.tab === 'figuren') { resetPreset(); return; }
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
    <p class="banner" role="alert">Der Editor ließ sich nicht laden: {e instanceof Error ? e.message : String(e)}. <a href="#/">Zurück</a></p>
  {/await}
{:else if ui.full && ui.tab === 'bauen' && bau}
  <BauAnsicht {R} def={bau} {ctx} bind:layer facing={built.st.facing} {compass} {title} busy={builder.busy} {resetToken} onclose={() => (ui.full = false)} />
{:else}
<div class="wrap" class:dropping={dragging}>
  <SiteNav />
  <header class="top">
    <div class="brand">
      <PixelIcon name={head} size={48} />
      {#if !def}
        <h1>Würfelwerk <span>Bauen</span></h1>
      {:else if def.kind === 'animal'}
        <h1>{def.title}<span>statue</span></h1>
      {:else if def.kind === 'mesh'}
        <h1>{def.name} <span>Figur</span></h1>
      {:else}
        <h1>{def.name} <span>{ui.tab === 'bauwerke' ? 'Bauwerk' : 'Bauplan'}</span></h1>
      {/if}
      <p>{showFigure ? 'Figur einstellen, dann als Bauwerk speichern und bauen.' : 'Bauvorlage für Minecraft, Ebene für Ebene von unten nach oben.'}</p>
    </div>
    {#if showFigure}<Stats R={figBuilt.R} />{:else if bau && ui.tab === 'bauwerke'}<Stats R={shapeR} />{:else if bau}<Stats {R} />{/if}
  </header>

  {#if showNote && note}
    <div class="banner note" role="status">
      <p><b>Würfelwerk ist jetzt aufgeteilt in Figuren, Bauwerke und Bauen.</b>
        Figuren, die du von Hand geändert oder schon teilweise gebaut hattest, sind jetzt Bauwerke mit deinen Änderungen und Haken:
        {note.made.join(', ')}. Du findest sie im Reiter „Bauwerke“.</p>
      <button type="button" class="btn small" onclick={closeNote}>Verstanden</button>
    </div>
  {/if}
  {#if showFigure && figBuilt.error}
    <p class="banner" role="alert">„{fig.name}“ lässt sich mit diesen Einstellungen nicht bauen: {figBuilt.error}</p>
  {:else if !showFigure && bau && built.error}
    <p class="banner" role="alert">„{bau.name}“ lässt sich mit diesen Einstellungen nicht bauen: {built.error}</p>
  {/if}

  <div class="app">
    <SettingsPanel {fig} figR={figBuilt.R} {bau} bauR={R} onreset={reset} />

    <main>
      {#if showFigure}
        <section class="board single">
          <div class="col">
            <ModelView R={figBuilt.R} def={fig} ctx={null} layer={figBuilt.R.H - 1} {resetToken} busy={figBuilder.busy} title="Figur" />
            <article class="card next">
              <p class="note">Gefällt dir die Figur? Halte sie als Bauwerk fest: dann kannst du Grundfläche, Drehung und Materialien wählen
                und bekommst Ebenenplan, Materialliste und Export.</p>
              <button type="button" class="btn primary" onclick={saveFigureAsBauwerk} disabled={actions.busy}>
                {actions.busy ? 'Wird gespeichert …' : 'Als Bauwerk speichern'}</button>
            </article>
          </div>
        </section>
      {:else if !bau}
        <section class="board single">
          <article class="card empty">
            <h2><PixelIcon name="bricks" />Noch kein Bauwerk gewählt</h2>
            <p class="note">Gebaut wird immer ein Bauwerk. Stell im Reiter „Figuren“ eine Figur ein und speichere sie als Bauwerk,
              oder wähle bzw. lade im Reiter „Bauwerke“ ein fertiges.</p>
            <div class="tpl-actions">
              <button type="button" class="btn primary" onclick={() => (ui.tab = 'figuren')}>Zu den Figuren</button>
              <button type="button" class="btn" onclick={() => (ui.tab = 'bauwerke')}>Zu den Bauwerken</button>
            </div>
          </article>
        </section>
      {:else if ui.tab === 'bauwerke'}
        <section class="board single">
          <div class="col">
            <ModelView R={shapeR} def={bau} ctx={shapeCtx} layer={shapeR.H - 1} {resetToken} busy={shapeBuilder.busy} title="Bauwerk" />
            <article class="card next">
              <p class="note">So ist <b>{bau.name}</b> gespeichert: nach Norden, ohne Grundfläche, mit den Blöcken aus der Datei
                {bau.origin ? 'bzw. der Figur' : ''}. Grundfläche, Drehung und Materialien wählst du beim Bauen.</p>
              <button type="button" class="btn primary" onclick={() => (ui.tab = 'bauen')}>Weiter zum Bauen</button>
            </article>
          </div>
        </section>
      {:else}
        <!--
          Zwei Spalten, die sich unabhängig füllen: links Modell, Materialliste, Export, rechts Ebenenplan und Befehle.
          Ist der Ebenenplan höher als das Modell, rückt die Materialliste trotzdem direkt unter das Modell.
          Schmal stehen alle Karten untereinander: Modell, Ebenenplan, Materialliste, Export, Befehle.
        -->
        <section class="board">
          <div class="col">
            <ModelView {R} def={bau} {ctx} {layer} facing={built.st.facing} {resetToken} busy={builder.busy} />
            <MaterialList {R} {title} />
            <ExportCard {R} def={bau} {title} />
          </div>
          <div class="col">
            <LayerPlan {R} bind:layer animal={bau.name} {compass} />
            <Commands {R} {title} />
          </div>
        </section>
      {/if}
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
  .board.single { grid-template-columns: minmax(0, 1fr); }
  .next, .empty { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
  .empty h2 { margin: 0; }
  .note.banner, .banner.note { display: flex; gap: 12px; align-items: center; justify-content: space-between; }
  .banner.note p { margin: 0; }
</style>
