<script lang="ts">
  import type { BuildResult } from '../core/types';

  let { R }: { R: BuildResult } = $props();

  const items = $derived([
    ['Breite (O–W)', R.W], ['Tiefe (N–S)', R.D], ['Höhe', R.H],
    ['Blöcke', R.total.toLocaleString('de-DE')], ['Stapel', '≈ ' + Math.ceil(R.total / 64)],
  ]);
</script>

<dl class="stats">
  {#each items as [a, b] (a)}
    <div><dt>{a}</dt><dd>{b}</dd></div>
  {/each}
</dl>
