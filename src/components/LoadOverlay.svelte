<script lang="ts">
  /*
   * Ladeanzeige über der ganzen Seite: welche Datei, wie groß, was gerade passiert.
   * Scheitert das Laden, steht der Grund groß da, mit Hinweisen, bis man ihn wegklickt.
   */
  import { fileStatus } from '../lib/state.svelte';
  import PixelIcon from './PixelIcon.svelte';

  const mb = (n: number) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  const close = () => { fileStatus.alert = false; };
  let ok = $state<HTMLButtonElement>();
  $effect(() => { if (fileStatus.alert) ok?.focus(); });
</script>

<svelte:window onkeydown={e => { if (fileStatus.alert && e.key === 'Escape') close(); }} />

{#if fileStatus.busy || fileStatus.alert}
  <div class="load" role="presentation">
    <div class="load-card float" role={fileStatus.alert ? 'alertdialog' : 'status'} aria-live="polite" aria-label="Datei laden">
      <PixelIcon name={fileStatus.alert ? 'chest' : 'grass'} size={40} />
      <div class="load-body">
        <p class="load-name"><b>{fileStatus.name}</b> <span class="muted">{mb(fileStatus.size)}</span></p>
        {#if fileStatus.busy}
          <p class="muted">{fileStatus.stage ? fileStatus.stage[0].toUpperCase() + fileStatus.stage.slice(1) : 'Wird gelesen'} …</p>
          <div class="load-bar" aria-hidden="true"><i></i></div>
        {:else}
          <p class="load-bad">Konnte nicht geladen werden.</p>
          <ul>{#each fileStatus.errors as e (e)}<li>{e}</li>{/each}</ul>
          <p class="muted small">Würfelwerk liest 3D-Modelle als <code>.stl</code>, <code>.obj</code>, <code>.3mf</code> und ZIP
            (z. B. von MakerWorld oder Printables), Bauwerke als <code>.schem</code>, <code>.litematic</code>, <code>.nbt</code>
            und <code>.vox</code>.</p>
          <div class="load-actions"><button type="button" class="btn primary" bind:this={ok} onclick={close}>OK</button></div>
        {/if}
      </div>
    </div>
  </div>
{/if}
