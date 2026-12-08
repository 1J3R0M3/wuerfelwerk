<script lang="ts">
  /* Bereich „Figur“: was gebaut wird, Haltung, Größe, Ausrichtung */
  import { RANGES, scaleRange, subjectOptions } from '../../core/settings';
  import type { BuildResult, Option, Subject } from '../../core/types';
  import { chooseAnimal, settings } from '../../lib/state.svelte';
  import { library } from '../../lib/templates.svelte';
  import { editor, openFrom, openNew, resume } from '../../lib/editor.svelte';
  import { FACING_OPTIONS, TURN_OPTIONS, headText } from '../../lib/summary';
  import Segmented from '../Segmented.svelte';
  import RangeField from '../RangeField.svelte';

  let { R, def }: { R: BuildResult; def: Subject } = $props();

  /** 0.85 → „85 %“ */
  const pct = (f: number) => `${Math.round(f * 100)} %`;

  const animals = $derived(Object.values(library.all).filter(d => d.kind === 'animal').map(d => [d.id, d.name] as Option));
</script>

<div class="grp">
  <div class="lbl">Tier</div>
  <Segmented name="animal" label="Tier" options={animals} value={settings.animal} onchange={chooseAnimal} />
  <div class="tpl-actions">
    {#if editor.doc}
      <button type="button" class="btn small" onclick={resume} title="Werkstatt mit dem gespeicherten Entwurf öffnen">Werkstatt: „{editor.doc.name}“</button>
    {:else}
      <button type="button" class="btn small" onclick={openNew}>Eigene Figur bauen</button>
    {/if}
    {#if def.kind === 'animal'}
      <button type="button" class="btn small" onclick={() => openFrom(def)}>{def.builtin ? 'Als Vorlage nehmen' : 'Bearbeiten'}</button>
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
