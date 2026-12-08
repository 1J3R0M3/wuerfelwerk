<script lang="ts">
  /* Bereich „Figur“: was gebaut wird, Haltung, Größe, Ausrichtung */
  import { RANGES, scaleRange, subjectOptions } from '../../core/settings';
  import type { AnimalDef, BuildResult, Subject } from '../../core/types';
  import { chooseAnimal, fileStatus, settings } from '../../lib/state.svelte';
  import { library } from '../../lib/templates.svelte';
  import { editor, loadFile, newBuild, openFrom, openSubject, resume } from '../../lib/editor.svelte';
  import PixelIcon from '../PixelIcon.svelte';
  import FigureGallery from '../FigureGallery.svelte';
  import { FACING_OPTIONS, TURN_OPTIONS, headText } from '../../lib/summary';
  import Segmented from '../Segmented.svelte';
  import RangeField from '../RangeField.svelte';

  let { R, def }: { R: BuildResult; def: Subject } = $props();

  /** 0.85 → „85 %“ */
  const pct = (f: number) => `${Math.round(f * 100)} %`;

  const animals = $derived(Object.values(library.all).filter((d): d is AnimalDef => d.kind === 'animal'));

  // 3D-Modell laden: eigener, gut sichtbarer Weg. Die Ladeanzeige liegt über der Seite, danach öffnet der Editor.
  let meshInput: HTMLInputElement;
  async function pickedMesh() {
    const f = meshInput.files?.[0];
    meshInput.value = '';
    if (f) await loadFile(f);
  }
</script>

<div class="start-row">
  <button type="button" class="start-card" onclick={newBuild}>
    <PixelIcon name="bricks" size={28} />
    <span><b>Neues Bauwerk</b><small>Block für Block bauen, mit Quader, Kugel und Linie</small></span>
  </button>
  <button type="button" class="start-card" onclick={() => meshInput.click()} disabled={fileStatus.busy}>
    <PixelIcon name="grass" size={28} />
    <span><b>{fileStatus.busy ? 'Wird geladen …' : '3D-Modell laden'}</b><small>.stl, .3mf, .obj oder ZIP, z. B. von MakerWorld</small></span>
  </button>
  <input type="file" accept=".stl,.obj,.3mf,.zip" hidden bind:this={meshInput} onchange={pickedMesh}>
</div>
{#if editor.doc}
  <p class="hint">Tier-Vorlage in Arbeit: <button type="button" class="linkish inline" onclick={resume}>„{editor.doc.name}“ weiterbauen</button></p>
{/if}
{#if fileStatus.message && !fileStatus.alert && def.kind === 'mesh'}
  <div class="tpl-msg" class:bad={fileStatus.errors.length} role="status">
    <p>{fileStatus.message}</p>
    {#if fileStatus.errors.length}<ul>{#each fileStatus.errors as e (e)}<li>{e}</li>{/each}</ul>{/if}
  </div>
{/if}

<div class="grp">
  <div class="lbl">Figur <output>{animals.length} zur Auswahl</output></div>
  <FigureGallery figures={animals} value={settings.animal} onchange={chooseAnimal} />
  <div class="tpl-actions">
    {#if def.kind !== 'animal' || def.builtin}
      <button type="button" class="btn small" onclick={() => openSubject(def.id)} title="Einzelne Blöcke im Editor setzen, übermalen oder entfernen">Im Editor nachbessern</button>
    {/if}
    {#if def.kind === 'animal'}
      <button type="button" class="btn small" onclick={() => openFrom(def)}
        title={def.builtin ? 'Als Kopie im Editor öffnen' : 'Im Editor öffnen'}>„{def.name}“ {def.builtin ? 'als Vorlage nehmen' : 'bearbeiten'}</button>
    {/if}
  </div>
  {#if def.kind === 'structure'}
    <p class="hint">Gerade gewählt: Bauwerk <b>{def.name}</b>. Andere Bauwerke findest du im Reiter „Dateien“.</p>
  {:else if def.kind === 'mesh'}
    <p class="hint">Gerade gewählt: 3D-Modell <b>{def.name}</b>. Andere Modelle findest du im Reiter „Dateien“.</p>
  {/if}
</div>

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

  <RangeField id="scale" label="Größe" out="{R.statueH} Blöcke hoch" range={scaleRange(def)} bind:value={settings.scale} />
  <RangeField id="width" label="Breite" out="{R.statueW} Blöcke · {pct(settings.width)}" range={RANGES.width} bind:value={settings.width} />
  <RangeField id="length" label="Länge" out="{R.statueL} Blöcke · {pct(settings.length)}" range={RANGES.length} bind:value={settings.length} />
  <p class="hint">Breite (quer) und Länge (von vorne nach hinten) strecken oder stauchen die Figur, die Höhe bleibt.
    Die Maße gelten für das Tier ohne Sockel.</p>
  <RangeField id="head" label="Kopfgröße" out={headText(settings.head)} range={RANGES.head} bind:value={settings.head} />

  <div class="grp">
    <div class="lbl">Blickrichtung</div>
    <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
  </div>
{:else if def.kind === 'mesh'}
  <RangeField id="meshH" label="Höhe" out="{R.statueH} Blöcke" range={RANGES.meshH} bind:value={settings.meshH} />
  <RangeField id="width" label="Breite" out="{R.statueW} Blöcke · {pct(settings.width)}" range={RANGES.width} bind:value={settings.width} />
  <RangeField id="length" label="Länge" out="{R.statueL} Blöcke · {pct(settings.length)}" range={RANGES.length} bind:value={settings.length} />
  {#each subjectOptions(def) as o (def.id + o.key)}
    <div class="grp">
      <div class="lbl">{o.label}</div>
      <Segmented name="opt-{o.key}" label={o.label} options={o.choices} value={settings.opts[o.key]}
        onchange={v => (settings.opts[o.key] = v)} />
      {#if o.hint}<p class="hint">{o.hint}</p>{/if}
    </div>
  {/each}
  <div class="grp">
    <div class="lbl">Drehung</div>
    <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
  </div>
{:else}
  <div class="grp">
    <div class="lbl">Drehung</div>
    <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
    <p class="hint">Treppen, Türen, Zäune und Schienen drehen sich mit.</p>
  </div>
{/if}
