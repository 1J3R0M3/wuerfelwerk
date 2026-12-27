<script lang="ts">
  /*
   * Kleines Fenster zur Namenseingabe (Speichern oder Umbenennen).
   * Ein echtes <dialog>: Enter bestätigt, Esc, „Abbrechen“ und ein Klick auf den Hintergrund schließen es.
   */
  import { untrack } from 'svelte';

  let {
    open = $bindable(false),
    title,
    label,
    value,
    action = 'Umbenennen',
    onsave,
  }: {
    open?: boolean;
    title: string;
    label: string;
    value: string;
    action?: string;
    onsave: (name: string) => void;
  } = $props();

  const uid = $props.id();
  let dlg: HTMLDialogElement;
  let input: HTMLInputElement;
  let text = $state('');
  // Nur ein Klick, der auf dem Hintergrund selbst begann, darf schließen (kein Ziehen aus dem Eingabefeld).
  let backdropDown = false;
  const trimmed = $derived(text.trim());

  $effect(() => {
    if (open && !dlg.open) {
      const start = untrack(() => value);
      text = start;
      input.value = start;
      backdropDown = false;
      dlg.showModal();
      input.focus();
      input.select();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  });

  function submit() {
    if (!trimmed) return;
    onsave(trimmed);
    open = false;
  }

  // Kein eigenes <form>: der Dialog steht im Formular der Einstellungen, verschachtelte Formulare sind ungültig.
  function key(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    submit();
  }
</script>

<!-- close kommt verzögert: ist der Dialog inzwischen wieder offen, gilt es nicht mehr -->
<dialog bind:this={dlg} class="nd" aria-labelledby="{uid}-t" onclose={() => { if (!dlg.open) open = false; }}
  onpointerdown={e => (backdropDown = e.target === dlg)}
  onclick={e => { if (backdropDown && e.target === dlg) open = false; backdropDown = false; }}>
  <div class="nd-in">
    <h2 id="{uid}-t">{title}</h2>
    <div class="nd-field">
      <label for="{uid}-i">{label}</label>
      <input id="{uid}-i" bind:this={input} type="text" maxlength={60} autocomplete="off" bind:value={text} onkeydown={key}>
    </div>
    <div class="nd-actions">
      <button type="button" class="btn" onclick={() => (open = false)}>Abbrechen</button>
      <button type="button" class="btn primary" disabled={!trimmed} onclick={submit}>{action}</button>
    </div>
  </div>
</dialog>

<style>
  .nd { width: min(420px, calc(100vw - 24px)); padding: 0; border: 1px solid var(--line);
    border-radius: var(--r); background: var(--canvas); color: var(--ink); }
  .nd::backdrop { background: rgba(0, 0, 0, .55); }
  .nd-in { display: flex; flex-direction: column; gap: 12px; padding: 14px; margin: 0; }
  .nd-in h2 { margin: 0; font-family: var(--f-display); font-size: 18px; }
  .nd-field { display: flex; flex-direction: column; gap: 6px; }
  .nd-field label { font-size: 13px; color: var(--muted); }
  .nd-field input { width: 100%; min-width: 0; font: inherit; font-size: 14px; padding: 6px 9px;
    border: 1px solid var(--line); border-radius: 4px; background: var(--canvas); color: var(--ink); }
  .nd-field input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .nd-actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
