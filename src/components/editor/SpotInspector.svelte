<script lang="ts">
  /* Auge oder Nase: Lage und Größe in der Vorderansicht, auf welche Körperteile gemalt wird */
  import { EYES } from '../../core/eyes';
  import { usedZones, zoneName } from '../../core/editor/doc';
  import type { Env } from '../../core/template/expr';
  import type { Num, SpotJSON } from '../../core/template/format';
  import { commit, editor } from '../../lib/editor.svelte';
  import NumField from './NumField.svelte';

  let { kind, i, env }: { kind: 'eye' | 'nose'; i: number; env: Env } = $props();

  const t = $derived(editor.doc!);
  const f = $derived(kind === 'eye' ? t.eyes : t.nose);
  const s = $derived(f?.spots[i]);

  function set(k: keyof SpotJSON) {
    return (v: Num) => { (f!.spots[i] as unknown as Record<string, unknown>)[k] = v; commit(); };
  }
  function toggleOn(z: string, on: boolean) {
    const list = new Set(f!.on);
    if (on) list.add(z); else list.delete(z);
    if (!list.size) return;
    f!.on = [...list];
    commit();
  }
</script>

{#if f && s}
  <div class="insp">
    <p class="hint">{kind === 'eye' ? 'Augen' : 'Nase'} werden von vorne auf den vordersten Block gemalt. Lage in der Vorderansicht:</p>
    <div class="nf3">
      <NumField label="x" value={s.x} {env} onset={set('x')} />
      <NumField label="y" value={s.y} {env} onset={set('y')} />
      <label class="check" title="Auch auf der anderen Seite (−x)">
        <input type="checkbox" checked={!!s.mirror} onchange={e => { s.mirror = e.currentTarget.checked || undefined; commit(); }}> Paar
      </label>
    </div>
    <div class="nf3">
      <NumField label="Breite" title="halbe Breite" value={s.rx} {env} min={0.05} onset={set('rx')} />
      <NumField label="Höhe" title="halbe Höhe" value={s.ry} {env} min={0.05} onset={set('ry')} />
    </div>
    {#if kind === 'eye'}
      <label class="field">
        <span class="lbl">Augenfarbe (Start)</span>
        <select value={t.defaults.eyes} onchange={e => { t.defaults.eyes = e.currentTarget.value as typeof t.defaults.eyes; commit(); }}>
          {#each EYES as [c, name] (c)}<option value={c}>{name}</option>{/each}
        </select>
      </label>
      <p class="hint">Große Augen (ab drei Blöcken Breite) bekommen automatisch eine Pupille.</p>
    {:else}
      <p class="hint">Die Farbe der Nase legst du im Reiter „Figur“ unter „Farben“ fest.</p>
    {/if}
    <details class="more">
      <summary>Gemalt auf</summary>
      <div class="more-body when">
        {#each usedZones(t) as z (z)}
          <label class="check small"><input type="checkbox" checked={f.on.includes(z)} onchange={e => toggleOn(z, e.currentTarget.checked)}> {zoneName(t, z)}</label>
        {/each}
      </div>
    </details>
  </div>
{/if}
