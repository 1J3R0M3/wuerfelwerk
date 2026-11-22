<script lang="ts" generics="T extends string">
  import type { Option } from '../core/types';

  interface Props {
    name: string;
    label: string;
    options: Option<T>[];
    value: T;
    onchange?: (v: T) => void;
  }
  let { name, label, options, value = $bindable(), onchange }: Props = $props();

  function choose(v: T) {
    if (onchange) onchange(v);
    else value = v;
  }
</script>

<div class="seg" role="radiogroup" aria-label={label}>
  {#each options as [v, text] (v)}
    <label>
      <input type="radio" {name} value={v} checked={value === v} onchange={() => choose(v)}>
      <span>{text}</span>
    </label>
  {/each}
</div>
