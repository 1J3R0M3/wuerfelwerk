<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { exportFile, fileSlug, STRUCTURE_BLOCK_LIMIT, type ExportFormat } from '../core/export';
  import type { BuildResult, Subject } from '../core/types';
  import { download } from '../lib/download';
  import { fmtCoord, schematicOrigin } from '../core/plan';
  import { plan } from '../lib/plan.svelte';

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
  // Standort aus dem Ebenenplan; daraus der Ursprung, an dem Litematica das Hologramm passend zu Plan und Befehlen zeigt
  const origin = $derived(plan.pos ? schematicOrigin(plan.pos) : null);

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
    <h2><PixelIcon name="book" />Als Datei</h2>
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
  <div class="origin">
    <h3>Ursprung für Litematica</h3>
    {#if origin}
      <p class="origin-xyz">X <b>{fmtCoord(origin[0])}</b> · Y <b>{fmtCoord(origin[1])}</b> · Z <b>{fmtCoord(origin[2])}</b></p>
      <p class="note">Litematica setzt den Ursprung beim Laden auf deinen Standort. Trag diese drei Zahlen unter
        „Schematic Placements“ → „Configure“ bei „Origin“ ein, dann liegt das Hologramm genau dort, wo Ebenenplan und Befehle bauen.</p>
    {:else}
      <p class="note">Trag im Ebenenplan unter „Koordinaten im Spiel“ deinen Standort ein, dann steht hier, wohin die Schematic gehört.
        Ohne Angabe: Ursprung einen Block östlich und südlich von deinem Standort (X + 1, Z + 1), Y bleibt gleich.</p>
    {/if}
  </div>
  <details class="howto">
    <summary>So fügst du die Datei ein</summary>
    <dl>
      <dt>WorldEdit</dt>
      <dd>Datei nach <code>config/worldedit/schematics/</code> (Server: <code>plugins/WorldEdit/schematics/</code>), dann
        <code>//schem load {slug}</code> und <code>//paste</code>. Die Nordwest-Ecke landet wie bei den Befehlen bei <code>~1 ~ ~1</code>.</dd>
      <dt>Litematica</dt>
      <dd>Datei nach <code>.minecraft/schematics/</code>, im Spiel mit <kbd>M</kbd> das Menü öffnen, „Load Schematics“ und platzieren.
        Danach unter „Schematic Placements“ → „Configure“ den Ursprung
        {#if origin}auf <code>{origin.join(' ')}</code>{:else}auf den oben genannten Wert{/if} setzen.</dd>
      <dt>Strukturblock</dt>
      <dd>Datei nach <code>saves/&lt;Welt&gt;/generated/minecraft/structures/</code>. Dann <code>/place template minecraft:{slug}</code>
        oder einen Strukturblock im Lademodus mit dem Namen <code>{slug}</code>.
        {#if tooBigForBlock}<b>Hinweis:</b> Mit {R.W} × {R.H} × {R.D} ist das Bauwerk größer als die {STRUCTURE_BLOCK_LIMIT} Blöcke, die ein Strukturblock lädt; <code>/place template</code> geht trotzdem.{/if}
      </dd>
    </dl>
  </details>
  <p class="toast" aria-live="polite">{toast}</p>
</article>
