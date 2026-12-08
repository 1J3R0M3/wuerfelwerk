<script lang="ts">
  /* Reiter „Figur“: Name und Beschreibung, Farben (Fellvarianten), Varianten und Angaben für Fortgeschrittene */
  import type { ColorName } from '../../core/blocks';
  import { TEMPLATE_ID, freeId, usedZones, zoneName } from '../../core/editor/doc';
  import type { CoatJSON } from '../../core/template/format';
  import { MAX_SCALE } from '../../core/template/validate';
  import { commit, editor } from '../../lib/editor.svelte';
  import ColorSelect from './ColorSelect.svelte';

  const t = $derived(editor.doc!);
  const coat = $derived(t.coats[editor.coat]);
  const zones = $derived(usedZones(t));

  function text(k: 'name' | 'title' | 'author' | 'description' | 'license', v: string, max: number) {
    const s = v.trim().slice(0, max);
    if (k === 'name') { if (!s) return; t.name = s; }
    else t[k] = s || undefined;
    commit();
  }

  function setCoat(fn: (c: CoatJSON) => void) {
    if (!coat) return;
    fn(coat);
    commit();
  }
  function zoneColor(z: string, v: ColorName | undefined) {
    setCoat(c => {
      const m = { ...c.map };
      if (v) m[z] = v; else delete m[z];
      c.map = Object.keys(m).length ? m : undefined;
    });
  }

  type Pattern = 'none' | 'patches' | 'stripe';
  const pattern = $derived<Pattern>(coat?.patches?.length ? 'patches' : coat?.stripe ? 'stripe' : 'none');
  function setPattern(p: Pattern) {
    setCoat(c => {
      if (p !== 'patches') { c.patches = undefined; c.patchScale = undefined; c.patchSkip = undefined; }
      if (p !== 'stripe') c.stripe = undefined;
      if (p === 'patches' && !c.patches?.length) c.patches = [[c.fur === 'black' ? 'white' : 'black', 0, 0.4]];
      if (p === 'stripe' && !c.stripe) c.stripe = c.fur === 'brown' ? 'black' : 'brown';
    });
  }

  function addCoat() {
    const key = freeId('fell', k => Object.hasOwn(t.coats, k)).replace(/-/g, '_');
    t.coats[key] = { ...JSON.parse(JSON.stringify(coat ?? { name: 'Standard', fur: 'white', nose: 'black' })), name: `Variante ${Object.keys(t.coats).length + 1}` };
    editor.coat = key;
    commit();
  }
  function removeCoat() {
    const keys = Object.keys(t.coats);
    if (keys.length <= 1) return;
    delete t.coats[editor.coat];
    const next = Object.keys(t.coats)[0];
    if (t.defaults.coat === editor.coat) t.defaults.coat = next;
    editor.coat = next;
    commit();
  }

  let idText = $state(''), idBad = $state(false);
  $effect(() => { idText = t.id; idBad = false; });
  function setId() {
    const v = idText.trim();
    if (!TEMPLATE_ID.test(v)) { idBad = true; return; }
    idBad = false;
    t.id = v;
    commit();
  }
</script>

<div class="grp">
  <label class="field"><span class="lbl">Name</span>
    <input value={t.name} maxlength="40" onchange={e => text('name', e.currentTarget.value, 40)}></label>
  <label class="field"><span class="lbl">Beschreibung</span>
    <textarea rows="2" maxlength="500" value={t.description ?? ''} onchange={e => text('description', e.currentTarget.value, 500)}></textarea></label>
  <label class="field"><span class="lbl">Von</span>
    <input value={t.author ?? ''} maxlength="80" placeholder="Dein Name" onchange={e => text('author', e.currentTarget.value, 80)}></label>
</div>

<div class="grp">
  <div class="lbl">Farben</div>
  {#if Object.keys(t.coats).length > 1}
    <select aria-label="Fellvariante" value={editor.coat} onchange={e => (editor.coat = e.currentTarget.value)}>
      {#each Object.entries(t.coats) as [k, c] (k)}<option value={k}>{c.name}{k === t.defaults.coat ? ' (Start)' : ''}</option>{/each}
    </select>
  {/if}
  {#if coat}
    <div class="colors">
      <ColorSelect label="Grundfarbe" value={coat.fur} onset={v => v && setCoat(c => { c.fur = v; })} />
      <ColorSelect label="Nase" value={coat.nose} onset={v => v && setCoat(c => { c.nose = v; })} />
      {#if zones.includes('ear')}
        <ColorSelect label="Innenohren" none="keine" value={coat.earInner} onset={v => setCoat(c => { c.earInner = v; })} />
      {/if}
    </div>
    <div class="seg" role="radiogroup" aria-label="Muster">
      {#each [['none', 'Einfarbig'], ['patches', 'Flecken'], ['stripe', 'Streifen']] as const as [v, name] (v)}
        <label><input type="radio" name="pattern" checked={pattern === v} onchange={() => setPattern(v)}><span>{name}</span></label>
      {/each}
    </div>
    {#if pattern === 'patches' && coat.patches}
      <div class="colors">
        <ColorSelect label="Flecken" value={coat.patches[0][0]} onset={v => v && setCoat(c => { c.patches![0][0] = v; })} />
        <label class="csel"><span class="csel-l">Menge</span>
          <input type="range" min="0.1" max="0.8" step="0.05" value={coat.patches[0][2] - coat.patches[0][1]}
            onchange={e => setCoat(c => { c.patches![0] = [c.patches![0][0], 0, Number(e.currentTarget.value)]; })}></label>
      </div>
    {:else if pattern === 'stripe' && coat.stripe}
      <div class="colors"><ColorSelect label="Streifen" value={coat.stripe} onset={v => v && setCoat(c => { c.stripe = v; })} /></div>
      <p class="hint">Streifen gibt es auf Rumpf, Hüfte, Beinen, Kopf und Schwanz.</p>
    {/if}

    <details class="more">
      <summary>Farbe je Körperteil</summary>
      <div class="more-body colors">
        {#each zones as z (z)}
          <ColorSelect label={zoneName(t, z)} none="wie Grundfarbe" inherit={coat.fur} value={coat.map?.[z]} onset={v => zoneColor(z, v)} />
        {/each}
      </div>
    </details>

    <details class="more">
      <summary>Fellvarianten</summary>
      <div class="more-body">
        <label class="field"><span class="lbl">Name dieser Variante</span>
          <input value={coat.name} maxlength="40" onchange={e => { const v = e.currentTarget.value.trim(); if (v) setCoat(c => { c.name = v.slice(0, 40); }); }}></label>
        <label class="check small"><input type="checkbox" checked={t.defaults.coat === editor.coat} disabled={t.defaults.coat === editor.coat}
          onchange={() => { t.defaults.coat = editor.coat; commit(); }}> Beim Öffnen gewählt</label>
        <div class="tpl-actions">
          <button type="button" class="btn small" onclick={addCoat} disabled={Object.keys(t.coats).length >= 16}>Variante hinzufügen</button>
          <button type="button" class="btn small" onclick={removeCoat} disabled={Object.keys(t.coats).length <= 1}>Diese entfernen</button>
        </div>
      </div>
    </details>
  {/if}
</div>

{#if t.options.length}
  <div class="grp">
    <div class="lbl">Varianten</div>
    <p class="hint">
      {t.options.map(o => `${o.label} (${o.choices.map(c => c[1]).join(', ')})`).join(' · ')}.
      Welche Variante die Ansicht zeigt, wählst du über der Ansicht. Welche Teile wo gelten, steht bei jedem Teil unter „Details“.
      Neue Varianten legst du im Quelltext an.
    </p>
  </div>
{/if}

<details class="more">
  <summary>Für Fortgeschrittene</summary>
  <div class="more-body">
    <label class="field"><span class="lbl">id</span>
      <input class="mono" bind:value={idText} aria-invalid={idBad} onchange={setId}>
      <span class="hint">Kleinbuchstaben, Ziffern, _ und -. Gleiche id ersetzt beim Übernehmen die alte Fassung.</span></label>
    <label class="field"><span class="lbl">Überschrift</span>
      <input value={t.title ?? ''} maxlength="40" placeholder={t.name} onchange={e => text('title', e.currentTarget.value, 40)}>
      <span class="hint">Wortanfang vor „statue“, z. B. „Drachen“ für „Drachenstatue“.</span></label>
    <label class="field"><span class="lbl">Größter Wert für „Größe“</span>
      <input type="number" min={MAX_SCALE.min} max={MAX_SCALE.max} step="0.1" value={t.maxScale ?? 2.8}
        onchange={e => { const v = Number(e.currentTarget.value); if (v >= MAX_SCALE.min && v <= MAX_SCALE.max) { t.maxScale = v === 2.8 ? undefined : v; commit(); } }}></label>
    <label class="field"><span class="lbl">Lizenz</span>
      <input value={t.license ?? ''} maxlength="80" placeholder="z. B. CC0" onchange={e => text('license', e.currentTarget.value, 80)}></label>
  </div>
</details>
