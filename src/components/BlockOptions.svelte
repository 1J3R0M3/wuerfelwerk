<script lang="ts">
  import { BLOCKS, CATALOG } from '../core/blocks';
</script>

{#each CATALOG as g (g.label)}
  <optgroup label={g.label}>
    {#each g.ids as id (id)}
      <option value={id}>{BLOCKS[id].de}</option>
    {/each}
  </optgroup>
{/each}
