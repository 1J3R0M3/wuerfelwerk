<script lang="ts">
  /*
   * Reiter „Figuren“: Figuren bestehen aus Formen (Tiere, eigene Vorlagen) oder Dreiecken (3D-Modelle)
   * und lassen sich in jeder Größe in Blöcke umrechnen. Oben die Auswahl samt „+“ zum Laden,
   * darunter Maße und Optionen der gewählten Figur und ihr Muster (Fell, Augen, Blockart).
   */
  import { nextSeed, RANGES, scaleRange, subjectOptions } from '../../core/settings';
  import type { AnimalDef, BuildResult, FigureDef, MeshDef } from '../../core/types';
  import { fileStatus, removeEntry } from '../../lib/state.svelte';
  import { chooseFigure, figure, preset } from '../../lib/figures.svelte';
  import { actions, saveFigureAsBauwerk } from '../../lib/actions.svelte';
  import { downloadTemplate, library } from '../../lib/templates.svelte';
  import { cloneFigure, editor, loadFile, openFrom, openNew, resume } from '../../lib/editor.svelte';
  import { EYES } from '../../core/eyes';
  import FigureGallery from '../FigureGallery.svelte';
  import { FAMILY_HINT, FAMILY_OPTIONS, headText } from '../../lib/summary';
  import Segmented from '../Segmented.svelte';
  import RangeField from '../RangeField.svelte';
  import CoatPicker from '../CoatPicker.svelte';
  import EyePicker from '../EyePicker.svelte';

  let { R, def }: { R: BuildResult; def: FigureDef } = $props();
  // Preset der gewählten Figur: Form und Muster, je Figur gemerkt
  const p = $derived(preset());

  /** 0.85 → „85 %“ */
  const pct = (f: number) => `${Math.round(f * 100)} %`;
  const label = <T extends string>(list: readonly (readonly [T, string])[], v: T) => list.find(o => o[0] === v)?.[1] ?? v;

  // Tiere und eigene Vorlagen in der Reihenfolge der Bibliothek, danach die 3D-Modelle
  const figures = $derived(Object.values(library.all).filter((d): d is AnimalDef | MeshDef => d.kind !== 'structure'));

  // Laden über „+“: 3D-Modell oder Vorlage. Die Ladeanzeige liegt über der Seite, 3D-Modelle öffnen danach im Editor.
  let input: HTMLInputElement;
  async function picked() {
    const f = input.files?.[0];
    input.value = '';
    if (f) await loadFile(f);
  }

  function remove(d: AnimalDef | MeshDef) {
    if (confirm(`„${d.name}“ aus deinen Figuren entfernen?`)) removeEntry(d.id);
  }
</script>

<div class="grp">
  <div class="lbl">Figur <output>{figures.length} zur Auswahl</output></div>
  <FigureGallery {figures} value={figure.id} onchange={chooseFigure} onadd={() => input.click()} busy={fileStatus.busy} />
  <input type="file" accept=".stl,.obj,.3mf,.zip,.json,application/json" hidden bind:this={input} onchange={picked}>
  {#if fileStatus.message && fileStatus.kind === 'figure' && !fileStatus.alert}
    <div class="tpl-msg" class:bad={fileStatus.errors.length} role="status">
      <p>{fileStatus.message}</p>
      {#if fileStatus.errors.length || fileStatus.notes.length}
        <ul>{#each [...fileStatus.errors, ...fileStatus.notes] as e (e)}<li>{e}</li>{/each}</ul>
      {/if}
    </div>
  {/if}
  <p class="hint">„+“ lädt ein 3D-Modell (<code>.stl</code>, <code>.obj</code>, <code>.3mf</code> oder ZIP, z. B. von MakerWorld)
    oder eine Würfelwerk-Vorlage (<code>.json</code>). Du kannst die Datei auch auf die Seite ziehen.</p>
</div>

<div class="tpl-actions" aria-label="Aktionen für {def.name}">
  {#if def.kind === 'animal'}
    {#if def.builtin}
      <button type="button" class="btn small" onclick={() => openFrom(def)} title="Mitgelieferte Figuren werden als Kopie geöffnet">Klonen und bearbeiten</button>
    {:else}
      <button type="button" class="btn small" onclick={() => openFrom(def)} title="Formen im Editor ändern">Bearbeiten</button>
      <button type="button" class="btn small" onclick={() => cloneFigure(def)} title="Als Kopie im Editor öffnen">Klonen</button>
    {/if}
    <button type="button" class="btn small" onclick={() => downloadTemplate(def)} title="Als .wuerfelwerk.json speichern, zum Teilen oder als Sicherung">Herunterladen</button>
  {/if}
  {#if def.kind === 'mesh' || !def.builtin}
    <button type="button" class="btn small" onclick={() => remove(def)}>Entfernen</button>
  {/if}
  <button type="button" class="btn small" onclick={openNew} title="Leere Figur aus Kugeln, Klötzen, Röhren und Spitzen">Neue Figur</button>
</div>
{#if editor.doc}
  <p class="hint">Figur in Arbeit: <button type="button" class="linkish inline" onclick={resume}>„{editor.doc.name}“ weiterbauen</button></p>
{/if}
{#if def.kind === 'animal' && (def.description || def.author || def.license)}
  <p class="hint">
    {def.description ?? ''}
    {#if def.author}Von {def.author}.{/if}
    {#if def.license}Lizenz: {def.license}.{/if}
  </p>
{/if}

{#if def.kind === 'animal'}
  <!-- Einstellmöglichkeiten der Vorlage, z. B. Haltung, Schwanz, Hörner -->
  {#each def.options as o (def.id + o.key)}
    <div class="grp">
      <div class="lbl">{o.label}</div>
      <Segmented name="opt-{o.key}" label={o.label} options={o.choices} value={p.opts[o.key]}
        onchange={v => (p.opts[o.key] = v)} />
      {#if o.hint}<p class="hint">{o.hint}</p>{/if}
    </div>
  {/each}

  <RangeField id="scale" label="Größe" out="{R.statueH} Blöcke hoch" range={scaleRange(def)} bind:value={p.scale} />
  <RangeField id="width" label="Breite" out="{R.statueW} Blöcke · {pct(p.width)}" range={RANGES.width} bind:value={p.width} />
  <RangeField id="length" label="Länge" out="{R.statueL} Blöcke · {pct(p.length)}" range={RANGES.length} bind:value={p.length} />
  <p class="hint">Breite (quer) und Länge (von vorne nach hinten) strecken oder stauchen die Figur, die Höhe bleibt.
    Die Maße gelten für die Figur ohne Sockel.</p>
  <RangeField id="head" label="Kopfgröße" out={headText(p.head)} range={RANGES.head} bind:value={p.head} />
{:else}
  <RangeField id="meshH" label="Höhe" out="{R.statueH} Blöcke" range={RANGES.meshH} bind:value={p.meshH} />
  <RangeField id="width" label="Breite" out="{R.statueW} Blöcke · {pct(p.width)}" range={RANGES.width} bind:value={p.width} />
  <RangeField id="length" label="Länge" out="{R.statueL} Blöcke · {pct(p.length)}" range={RANGES.length} bind:value={p.length} />
  {#if subjectOptions(def).length}
    <details class="grp fold">
      <summary><span class="lbl">Erweitert</span></summary>
      {#each subjectOptions(def) as o (def.id + o.key)}
        <div class="grp">
          <div class="lbl">{o.label}</div>
          <Segmented name="opt-{o.key}" label={o.label} options={o.choices} value={p.opts[o.key]}
            onchange={v => (p.opts[o.key] = v)} />
          {#if o.hint}<p class="hint">{o.hint}</p>{/if}
        </div>
      {/each}
    </details>
  {/if}
{/if}

<!-- Muster: bestimmt, welche Blöcke die Figur mitbringt. Einzelne Materialien tauscht man unter „Bauen“. -->
<div class="grp">
  <div class="lbl">Muster</div>
  {#if def.kind === 'animal'}
    <details class="grp fold">
      <summary><span class="lbl">Fell</span><span class="count">{def.coats[p.coat]?.name ?? ''}</span></summary>
      <CoatPicker coats={def.coats} bind:value={p.coat} />
      {#if def.coats[p.coat]?.patches}
        <button type="button" class="btn small" onclick={() => (p.seed = nextSeed(p.seed))}>Flecken neu verteilen</button>
      {/if}
    </details>
    <details class="grp fold">
      <summary><span class="lbl">Augenfarbe</span><span class="count">{label(EYES, p.eyes)}</span></summary>
      <EyePicker bind:value={p.eyes} />
    </details>
  {/if}
  {#if def.kind === 'animal' || def.groups.some(g => g.rgb)}
    <details class="grp fold">
      <summary><span class="lbl">Blockart</span><span class="count">{label(FAMILY_OPTIONS, p.family)}</span></summary>
      <Segmented name="family" label="Blockart" options={FAMILY_OPTIONS} bind:value={p.family} />
      <p class="hint">{def.kind === 'animal' ? FAMILY_HINT[p.family] : 'Die Farben aus der Datei werden mit Blöcken dieser Art nachgebaut.'}</p>
    </details>
    <p class="hint">Einzelne Materialien tauschst du im Reiter „Bauen“.</p>
  {:else}
    <p class="hint">Die Datei hat keine Farben. Die Figur besteht aus einem Block, den du im Reiter „Bauen“ unter „Materialien“ wählst.</p>
  {/if}
</div>

<div class="grp save">
  <button type="button" class="btn primary" onclick={saveFigureAsBauwerk} disabled={actions.busy || !R.total}
    title="Die Figur in diesen Einstellungen als festes Bauwerk speichern und zum Bauen wechseln">
    {actions.busy ? 'Wird gespeichert …' : 'Als Bauwerk speichern'}</button>
  <p class="hint">Hält die Figur so fest, wie du sie gerade siehst. Grundfläche, Drehung und Materialien wählst du danach im Reiter „Bauen“.</p>
  {#if actions.message && actions.bad}<p class="tpl-msg bad" role="alert">{actions.message}</p>{/if}
</div>
