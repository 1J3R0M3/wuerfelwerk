<script lang="ts">
  import { fmt, materialSummary } from '../core/materials';
  import type { BuildResult } from '../core/types';

  let { R }: { R: BuildResult } = $props();

  const items = $derived([
    ['Breite (O–W)', R.W], ['Tiefe (N–S)', R.D], ['Höhe', R.H],
    ['Blöcke', fmt(R.total)], ['Stapel', fmt(materialSummary(R).slots)],
  ]);
</script>

<dl class="stats">
  {#each items as [a, b] (a)}
    <div><dt>{a}</dt><dd>{b}</dd></div>
  {/each}
</dl>
