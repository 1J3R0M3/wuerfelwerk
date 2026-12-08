<script lang="ts">
  /* Reiter „Teile“: neue Form hinzufügen, Liste aller Teile, darunter die Eigenschaften des gewählten */
  import { SHAPES, SHAPE_LABEL, partActive, zoneColor, zoneName } from '../../core/editor/doc';
  import type { Env } from '../../core/template/expr';
  import { addPart, addSpot, duplicate, editor, remove, reorder } from '../../lib/editor.svelte';
  import PartInspector from './PartInspector.svelte';
  import SpotInspector from './SpotInspector.svelte';

  let { env }: { env: Env } = $props();
  const t = $derived(editor.doc!);

  /* Listenname: Körperteil, bei gleichen Namen mit Nummer */
  const names = $derived.by(() => {
    const total: Record<string, number> = {}, seen: Record<string, number> = {};
    for (const p of t.parts) total[p.zone] = (total[p.zone] ?? 0) + 1;
    return t.parts.map(p => {
      const base = zoneName(t, p.zone);
      return total[p.zone] > 1 ? `${base} ${seen[p.zone] = (seen[p.zone] ?? 0) + 1}` : base;
    });
  });

  /* Ein Teil wählen. Gilt es in der gezeigten Variante nicht, wird die Vorschau umgestellt. */
  function pick(i: number) {
    editor.sel = { kind: 'part', i };
    const p = t.parts[i];
    if (!partActive(p, editor.opts) && p.when) {
      const o = { ...editor.opts };
      for (const [k, v] of Object.entries(p.when)) if (!(Array.isArray(v) ? v.includes(o[k]) : o[k] === v)) o[k] = Array.isArray(v) ? v[0] : v;
      editor.opts = o;
    }
  }
  const whenText = (i: number) => {
    const w = t.parts[i].when;
    if (!w) return '';
    return Object.entries(w).map(([k, v]) => {
      const o = t.options.find(o => o.key === k);
      const vals = (Array.isArray(v) ? v : [v]).map(x => o?.choices.find(c => c[0] === x)?.[1] ?? x);
      return vals.join(' / ');
    }).join(', ');
  };
  const isSel = (kind: string, i: number) => editor.sel?.kind === kind && editor.sel.i === i;
</script>

<div class="grp">
  <div class="lbl">Neue Form</div>
  <div class="add-shapes">
    {#each SHAPES as s (s.kind)}
      <button type="button" class="btn add" title={s.hint} onclick={() => addPart(s.kind)}><i class="sh sh-{s.kind}"></i>{s.label}</button>
    {/each}
  </div>
</div>

<div class="grp">
  <div class="lbl">Teile <span class="muted" title="Wo sich Teile überschneiden, gewinnt das obere. Kleine Teile wie Ohren und Schnauze gehören deshalb nach oben.">oben gewinnt ⓘ</span></div>
  <ul class="parts" aria-label="Teile der Figur">
    {#each t.parts as p, i (i)}
      {@const active = partActive(p, editor.opts)}
      <li class:sel={isSel('part', i)} class:off={!active}>
        <button type="button" class="part-pick" aria-pressed={isSel('part', i)} onclick={() => pick(i)}>
          <i class="sh sh-{p.shape}" style:--c={zoneColor(t, editor.coat, p.zone)} title={SHAPE_LABEL[p.shape]}></i>
          <span class="part-name">{names[i]}</span>
          {#if p.mirror}<span class="tag" title="gespiegelt: links und rechts">×2</span>{/if}
          {#if p.when}<span class="tag when-tag" title="nur bei {whenText(i)}">{whenText(i)}</span>{/if}
        </button>
        {#if isSel('part', i)}
          <span class="part-tools">
            <button type="button" class="btn icon tiny" title="Nach oben (Alt+↑)" aria-label="Nach oben" disabled={i === 0} onclick={() => reorder(-1)}>↑</button>
            <button type="button" class="btn icon tiny" title="Nach unten (Alt+↓)" aria-label="Nach unten" disabled={i === t.parts.length - 1} onclick={() => reorder(1)}>↓</button>
            <button type="button" class="btn icon tiny" title="Duplizieren, gegenüber einsetzen (Strg+D)" aria-label="Duplizieren" onclick={duplicate}>⧉</button>
            <button type="button" class="btn icon tiny" title="Löschen (Entf)" aria-label="Löschen" disabled={t.parts.length <= 1} onclick={remove}>×</button>
          </span>
        {/if}
      </li>
      {#if isSel('part', i)}<li class="insp-li"><PartInspector {i} {env} /></li>{/if}
    {/each}
  </ul>
</div>

<div class="grp">
  <div class="lbl">Augen &amp; Nase</div>
  <ul class="parts" aria-label="Augen und Nase">
    {#each [['eye', t.eyes], ['nose', t.nose]] as const as [kind, f] (kind)}
      {#each f?.spots ?? [] as s, i (i)}
        <li class:sel={isSel(kind, i)}>
          <button type="button" class="part-pick" aria-pressed={isSel(kind, i)} onclick={() => (editor.sel = { kind, i })}>
            <i class="sh sh-spot" style:--c={kind === 'eye' ? '#111' : '#7a4a4a'}></i>
            <span class="part-name">{kind === 'eye' ? 'Auge' : 'Nase'}{(f?.spots.length ?? 0) > 1 ? ` ${i + 1}` : ''}</span>
            {#if s.mirror}<span class="tag">×2</span>{/if}
          </button>
          {#if isSel(kind, i)}
            <span class="part-tools">
              <button type="button" class="btn icon tiny" title="Duplizieren (Strg+D)" aria-label="Duplizieren" onclick={duplicate}>⧉</button>
              <button type="button" class="btn icon tiny" title="Löschen (Entf)" aria-label="Löschen" onclick={remove}>×</button>
            </span>
          {/if}
        </li>
        {#if isSel(kind, i)}<li class="insp-li"><SpotInspector {kind} {i} {env} /></li>{/if}
      {/each}
    {/each}
  </ul>
  <div class="tpl-actions">
    {#if !t.eyes?.spots.length}<button type="button" class="btn small" onclick={() => addSpot('eye')}>+ Augen</button>{/if}
    <button type="button" class="btn small" onclick={() => addSpot('nose')}>+ Nase</button>
    {#if t.eyes?.spots.length}<button type="button" class="btn small" onclick={() => addSpot('eye')}>+ weiterer Fleck</button>{/if}
  </div>
</div>
