<script lang="ts">
  /*
   * Kopfzeile der ganzen Seite: Name Würfelwerk und die drei Schritte Figuren, Bauwerke, Bauen.
   * Sie bestimmen die linke Spalte und die Hauptansicht. Jeder Schritt hat eine eigene Adresse (#/figuren …).
   */
  import { library } from '../lib/templates.svelte';
  import { tabHref } from '../lib/route.svelte';
  import { TABS } from '../lib/tabs';
  import { ui } from '../lib/ui.svelte';
  import PixelIcon from './PixelIcon.svelte';

  const HINT = {
    figuren: 'Figur wählen, laden und einstellen',
    bauwerke: 'Bauwerke wählen, laden, klonen und Block für Block bearbeiten',
    bauen: 'Grundfläche, Drehung und Materialien wählen, Ebenenplan und Export',
  } as const;
  const count = $derived(library.structures.length);
</script>

<nav class="site" aria-label="Würfelwerk">
  <a class="site-home" href={tabHref('figuren')} aria-label="Würfelwerk, zu den Figuren">
    <PixelIcon name="bricks" size={24} />
    <span>Würfelwerk</span>
  </a>
  <ol>
    {#each TABS as t, i (t.id)}
      <li>
        <a href={tabHref(t.id)} aria-current={ui.tab === t.id ? 'page' : undefined} title={HINT[t.id]}>
          <span class="step" aria-hidden="true">{i + 1}</span>{t.title}{#if t.id === 'bauwerke' && count}<span class="count">{count}</span>{/if}
        </a>
      </li>
    {/each}
  </ol>
</nav>

<style>
  .site {
    display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap;
    padding-bottom: 12px; border-bottom: 1px solid var(--line);
  }
  .site-home {
    display: inline-flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none;
    font-family: var(--f-display); font-weight: 700; font-size: 22px; letter-spacing: .01em;
  }
  .site-home :global(.px) { filter: drop-shadow(1px 1px 0 var(--edge, rgba(0, 0, 0, .25))); }
  .site-home:hover span { color: var(--accent); }
  ol { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; counter-reset: none; }
  ol a {
    display: flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 4px; color: var(--muted); text-decoration: none;
    font-size: 14px; font-weight: 500; border: 1px solid transparent;
  }
  ol a:hover { color: var(--ink); background: var(--sunken); }
  ol a[aria-current='page'] { color: var(--ink); font-weight: 600; border-color: var(--line); background: var(--surface); box-shadow: 0 2px 0 var(--line); }
  .step {
    display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; font-size: 11px; font-weight: 700;
    background: var(--sunken); color: var(--muted);
  }
  ol a[aria-current='page'] .step { background: var(--accent); color: var(--surface); }
  .count { font-size: 11px; color: var(--accent); font-weight: 600; }
  a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
</style>
