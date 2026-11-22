<script lang="ts">
  import { colorHex, type ColorName } from '../core/blocks';
  import { EYES } from '../core/animals';

  let { value = $bindable() }: { value: ColorName } = $props();
</script>

<div class="dots" role="radiogroup" aria-label="Augenfarbe">
  {#each EYES as [k, label] (k)}
    <label>
      <input type="radio" name="eyes" value={k} checked={value === k} onchange={() => (value = k)}>
      <span><i class="sw" style:background={colorHex(k)}></i>{label}</span>
    </label>
  {/each}
</div>
