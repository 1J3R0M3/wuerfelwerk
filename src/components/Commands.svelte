<script lang="ts">
  import { buildCommands } from '../core/commands';
  import type { BuildResult } from '../core/types';
  import { copyText } from '../lib/clipboard';
  import { settings } from '../lib/state.svelte';

  let { R }: { R: BuildResult } = $props();
  let ta: HTMLTextAreaElement;

  const cmds = $derived(buildCommands(R, settings.slash));
  const text = $derived(cmds.join('\n'));
  let copied = $state<string | null>(null);
  // neue Befehle: Hinweis „kopiert“ zurücksetzen
  $effect(() => { void text; copied = null; });

  async function copy() {
    if (await copyText(text)) copied = `${cmds.length} Befehle kopiert.`;
    else { ta.focus(); ta.select(); copied = 'Markiert. Mit Strg+C kopieren.'; }
  }
</script>

<article class="card">
  <div class="card-h">
    <h2>Befehle</h2>
    <button type="button" class="btn" onclick={copy}>Befehle kopieren</button>
  </div>
  <p class="note">Die Nordwest-Ecke von Ebene 1 liegt bei <code>~1 ~ ~1</code>, also einen Block östlich und südlich von deiner Position. Nutze die Zeilen in Befehlsblöcken oder als <code>.mcfunction</code>-Datei in einem Datapack. Gleiche Blöcke sind zu <code>fill</code>-Rechtecken zusammengefasst.</p>
  <label class="check"><input type="checkbox" bind:checked={settings.slash}> Mit „/“ am Zeilenanfang</label>
  <textarea bind:this={ta} readonly spellcheck="false" aria-label="Minecraft-Befehle" value={text}></textarea>
  <p class="toast" aria-live="polite">{copied ?? `${cmds.length} Befehle`}</p>
</article>
