<script lang="ts">
  /*
   * Export als Fenster über der Seite: Datei für WorldEdit, Litematica oder Strukturblock, oder Befehle.
   * Ein echtes <dialog>: Esc und Klick auf den Hintergrund schließen es, der Fokus bleibt darin.
   */
  import type { BuildResult, Subject } from '../core/types';
  import ExportCard from './ExportCard.svelte';
  import Commands from './Commands.svelte';

  let { R, def, title, open = $bindable(false) }: { R: BuildResult; def: Subject; title: string; open?: boolean } = $props();
  let dlg: HTMLDialogElement;
  let what = $state<'file' | 'cmds'>('file');

  $effect(() => {
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  });
</script>

<dialog bind:this={dlg} class="exp" aria-label="Exportieren" onclose={() => (open = false)}
  onclick={e => { if (e.target === dlg) open = false; }}>
  <div class="exp-in">
    <header class="exp-h">
      <h2>Exportieren</h2>
      <div class="seg" role="tablist" aria-label="Art des Exports">
        <button type="button" role="tab" aria-selected={what === 'file'} onclick={() => (what = 'file')}>Als Datei</button>
        <button type="button" role="tab" aria-selected={what === 'cmds'} onclick={() => (what = 'cmds')}>Befehle</button>
      </div>
      <button type="button" class="btn icon" aria-label="Schließen" title="Schließen (Esc)" onclick={() => (open = false)}>✕</button>
    </header>
    {#if open}
      {#if what === 'file'}<ExportCard {R} {def} {title} />{:else}<Commands {R} {title} />{/if}
    {/if}
  </div>
</dialog>

<style>
  .exp { width: min(720px, calc(100vw - 24px)); max-height: calc(100vh - 48px); padding: 0; border: 1px solid var(--line);
    border-radius: var(--r); background: var(--canvas); color: var(--ink); }
  .exp::backdrop { background: rgba(0, 0, 0, .55); }
  .exp-in { display: flex; flex-direction: column; gap: 12px; padding: 14px; }
  .exp-h { display: flex; align-items: center; gap: 12px; }
  .exp-h h2 { margin: 0; font-family: var(--f-display); font-size: 18px; margin-right: auto; }
  .seg { display: flex; border: 1px solid var(--line); border-radius: 4px; overflow: hidden; }
  .seg button { font: inherit; font-size: 13px; padding: 5px 12px; border: 0; background: var(--surface); color: var(--muted); cursor: pointer; }
  .seg button[aria-selected='true'] { background: var(--accent); color: var(--surface); font-weight: 600; }
</style>
