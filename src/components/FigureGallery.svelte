<script lang="ts">
  /*
   * Auswahl der Figuren als Raster mit Vorschaubild: mitgelieferte Figuren zuerst, dann eigene Vorlagen.
   * Die Bilder entstehen nacheinander im Leerlauf, damit die Seite sofort bedienbar ist.
   */
  import type { AnimalDef } from '../core/types';
  import { theme } from '../lib/state.svelte';
  import { thumbnail } from '../lib/thumbs';

  let { figures, value, onchange }: { figures: AnimalDef[]; value: string; onchange: (id: string) => void } = $props();

  const SIZE = 64;
  let urls = $state<Record<string, string>>({});

  $effect(() => {
    const list = figures, key = `${theme.tick}`;
    let stop = false, i = 0;
    const next = () => {
      if (stop || i >= list.length) return;
      const d = list[i++];
      urls[d.id] = thumbnail(d, SIZE, key);
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
    return () => { stop = true; };
  });

  /* Pfeiltasten wählen wie bei Optionsfeldern die nächste Figur */
  function key(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + figures.length) % figures.length;
    onchange(figures[n].id);
    (e.currentTarget as HTMLElement).parentElement?.children[n]?.querySelector('button')?.focus();
  }
</script>

<ul class="figs" role="radiogroup" aria-label="Figur">
  {#each figures as d, i (d.id)}
    <li>
      <button type="button" role="radio" aria-checked={value === d.id} tabindex={value === d.id ? 0 : -1}
        title={d.description || d.name} onclick={() => onchange(d.id)} onkeydown={e => key(e, i)}>
        {#if urls[d.id]}<img src={urls[d.id]} alt="" width={SIZE} height={SIZE}>{:else}<span class="ph" aria-hidden="true"></span>{/if}
        <span class="nm">{d.name}</span>
        {#if !d.builtin}<span class="own">eigene</span>{/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  .figs { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
  li { display: contents; }
  button {
    position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; width: 100%;
    padding: 4px 4px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface);
    color: var(--ink); font: inherit; font-size: 12.5px; cursor: pointer;
  }
  button:hover { border-color: var(--muted); }
  button[aria-checked='true'] { border-color: var(--accent); background: var(--accent-soft); font-weight: 600; box-shadow: 0 2px 0 var(--accent); }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  img, .ph { width: 64px; height: 64px; display: block; image-rendering: auto; }
  .ph { border-radius: 4px; background: var(--sunken); opacity: .5; }
  .nm { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.2; }
  .own {
    position: absolute; top: 3px; right: 3px; padding: 0 4px; border-radius: 3px; font-size: 10px; font-weight: 600;
    text-transform: uppercase; letter-spacing: .06em; background: var(--sunken); color: var(--muted);
  }
</style>
