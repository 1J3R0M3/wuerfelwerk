<script lang="ts">
  import { colorHex } from '../core/blocks';
  import type { Coat } from '../core/types';

  interface Props { coats: Record<string, Coat>; value: string }
  let { coats, value = $bindable() }: Props = $props();

  /* Vorschaufeld: Grundfarbe, dazu Streifen, Flecken oder die erste Sonderfarbe */
  function swatch(c: Coat) {
    const firstMap = Object.values(c.map)[0];
    const a = colorHex(c.fur), b = colorHex(c.stripe || c.patches?.[0][0] || firstMap || c.fur);
    const third = c.patches?.[1] ? colorHex(c.patches[1][0]) : b;
    return `linear-gradient(135deg,${a} 0 50%,${b} 50% 75%,${third} 75%)`;
  }
</script>

<div class="coats" role="radiogroup" aria-label="Fell">
  {#each Object.entries(coats) as [k, c] (k)}
    <label>
      <input type="radio" name="coat" value={k} checked={value === k} onchange={() => (value = k)}>
      <span><i class="sw" style:background={swatch(c)}></i>{c.name}</span>
    </label>
  {/each}
</div>
