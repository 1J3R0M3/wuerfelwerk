<script lang="ts">
  /* Bereich „Bauen“: Grundfläche und Hohlbau */
  import type { BuildResult } from '../../core/types';
  import { settings } from '../../lib/state.svelte';
  import PedestalFields from '../PedestalFields.svelte';

  let { R }: { R: BuildResult } = $props();
</script>

<PedestalFields ped={R.ped} />

<div class="grp">
  <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
  <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
</div>
