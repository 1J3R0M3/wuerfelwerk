<script lang="ts">
  /* Kopfzeile der ganzen Seite: Name Würfelwerk und die Unterseiten Bauplan und Editor */
  import { EDITOR_HREF, PLAN_HREF } from '../lib/route.svelte';
  import { editor } from '../lib/editor.svelte';
  import PixelIcon from './PixelIcon.svelte';

  let { page }: { page: 'plan' | 'editor' } = $props();
</script>

<nav class="site" aria-label="Würfelwerk">
  <a class="site-home" href={PLAN_HREF} aria-label="Würfelwerk, zum Bauplan">
    <PixelIcon name="bricks" size={24} />
    <span>Würfelwerk</span>
  </a>
  <ul>
    <li><a href={PLAN_HREF} aria-current={page === 'plan' ? 'page' : undefined}>Bauplan</a></li>
    <li><a href={EDITOR_HREF} aria-current={page === 'editor' ? 'page' : undefined}
      title={editor.doc ? `„${editor.doc.name}“ weiterbauen` : 'Eigene Figur aus Formen und Blöcken bauen'}>Editor</a></li>
  </ul>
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
  ul { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
  ul a {
    display: block; padding: 6px 12px; border-radius: 4px; color: var(--muted); text-decoration: none;
    font-size: 14px; font-weight: 500; border: 1px solid transparent;
  }
  ul a:hover { color: var(--ink); background: var(--sunken); }
  ul a[aria-current='page'] { color: var(--ink); font-weight: 600; border-color: var(--line); background: var(--surface); box-shadow: 0 2px 0 var(--line); }
  a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
</style>
