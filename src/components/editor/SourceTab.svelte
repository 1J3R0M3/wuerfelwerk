<script lang="ts">
  /* Reiter „Quelltext“: die ganze Vorlage als JSON, für alles, was die Knöpfe nicht abdecken */
  import { EYES } from '../../core/eyes';
  import { clone, pretty, tidy } from '../../core/editor/doc';
  import { validateTemplate } from '../../core/template/validate';
  import { editor, replaceDoc } from '../../lib/editor.svelte';

  const current = $derived(pretty(tidy(clone(editor.doc!))));
  let text = $state(''), dirty = $state(false), errors = $state<string[]>([]);
  $effect(() => {
    const c = current;
    if (!dirty) text = c;
  });

  function apply() {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      errors = [`Kein gültiges JSON: ${e instanceof Error ? e.message : String(e)}`];
      return;
    }
    const v = validateTemplate(raw, EYES.map(e => e[0]));
    if (!v.ok) { errors = v.errors; return; }
    errors = [];
    dirty = false;
    replaceDoc(v.template);
  }
  function revert() {
    dirty = false;
    errors = [];
    text = current;
  }
</script>

<div class="grp src">
  <p class="hint">Die ganze Vorlage im Format aus <span class="mono">docs/VORLAGEN.md</span>: Varianten (<span class="mono">options</span>),
    Rechenwerte (<span class="mono">vars</span>), Unterzonen und Formeln mit <span class="mono">hs</span> und <span class="mono">step</span>.</p>
  <textarea class="mono" spellcheck="false" bind:value={text} oninput={() => (dirty = true)} aria-label="Vorlage als JSON"
    onkeydown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') apply(); }}></textarea>
  {#if errors.length}
    <div class="tpl-msg bad" role="alert"><ul>{#each errors as e (e)}<li>{e}</li>{/each}</ul></div>
  {/if}
  <div class="tpl-actions">
    <button type="button" class="btn small primary" disabled={!dirty} onclick={apply} title="Strg+Eingabe">Übernehmen</button>
    <button type="button" class="btn small" disabled={!dirty} onclick={revert}>Verwerfen</button>
  </div>
</div>
