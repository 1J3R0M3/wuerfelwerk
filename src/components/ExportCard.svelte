<script lang="ts">
  import { exportFile, fileSlug, STRUCTURE_BLOCK_LIMIT, type ExportFormat } from '../core/export';
  import type { BuildResult, Subject } from '../core/types';
  import { download } from '../lib/download';

  let { R, def, title }: { R: BuildResult; def: Subject; title: string } = $props();

  let busy = $state<ExportFormat | null>(null);
  let toast = $state('');

  const FORMATS: { f: ExportFormat; label: string; ext: string; for: string }[] = [
    { f: 'schem', label: 'WorldEdit', ext: '.schem', for: 'WorldEdit, FAWE, Axiom' },
    { f: 'litematic', label: 'Litematica', ext: '.litematic', for: 'Litematica (Bauhilfe als Geisterblöcke)' },
    { f: 'nbt', label: 'Strukturblock', ext: '.nbt', for: 'Vanilla-Minecraft ohne Mods' },
  ];
  const tooBigForBlock = $derived(Math.max(R.W, R.H, R.D) > STRUCTURE_BLOCK_LIMIT);
  const slug = $derived(fileSlug(title));

  async function save(f: ExportFormat, ext: string) {
    busy = f;
    try {
      const bytes = await exportFile(R, f, {
        name: title,
        author: def.kind === 'structure' && def.author ? def.author : undefined,
        dataVersion: def.kind === 'structure' ? def.dataVersion : undefined,
      });
      download(bytes as Uint8Array<ArrayBuffer>, slug + ext, 'application/octet-stream');
      toast = `${slug}${ext} gespeichert (${(bytes.length / 1024).toFixed(1).replace('.', ',')} KB).`;
    } catch (e) {
      toast = `Speichern ging nicht: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = null;
    }
  }
</script>

<article class="card">
  <div class="card-h">
    <h2>Als Datei</h2>
  </div>
  <p class="note">Der ganze Bauplan mit Sockel und deinen Blöcken als Datei. So fügst du die Statue in einem Rutsch ein, statt Befehle einzeln abzuarbeiten.</p>
  <div class="export-list">
    {#each FORMATS as x (x.f)}
      <div class="export-row">
        <button type="button" class="btn" disabled={busy !== null} onclick={() => save(x.f, x.ext)}>
          {busy === x.f ? 'Wird erstellt …' : `${x.label} (${x.ext})`}
        </button>
        <span class="muted">{x.for}</span>
      </div>
    {/each}
  </div>
  <details class="howto">
    <summary>So fügst du die Datei ein</summary>
    <dl>
      <dt>WorldEdit</dt>
      <dd>Datei nach <code>config/worldedit/schematics/</code> (Server: <code>plugins/WorldEdit/schematics/</code>), dann
        <code>//schem load {slug}</code> und <code>//paste</code>. Die Nordwest-Ecke landet wie bei den Befehlen bei <code>~1 ~ ~1</code>.</dd>
      <dt>Litematica</dt>
      <dd>Datei nach <code>.minecraft/schematics/</code>, im Spiel mit <kbd>M</kbd> das Menü öffnen, „Load Schematics“ und platzieren.</dd>
      <dt>Strukturblock</dt>
      <dd>Datei nach <code>saves/&lt;Welt&gt;/generated/minecraft/structures/</code>. Dann <code>/place template minecraft:{slug}</code>
        oder einen Strukturblock im Lademodus mit dem Namen <code>{slug}</code>.
        {#if tooBigForBlock}<b>Hinweis:</b> Mit {R.W} × {R.H} × {R.D} ist das Bauwerk größer als die {STRUCTURE_BLOCK_LIMIT} Blöcke, die ein Strukturblock lädt; <code>/place template</code> geht trotzdem.{/if}
      </dd>
    </dl>
  </details>
  <p class="toast" aria-live="polite">{toast}</p>
</article>
