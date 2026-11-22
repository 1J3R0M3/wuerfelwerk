<script lang="ts">
  interface Props {
    id: string;
    label: string;
    /** Text rechts neben der Beschriftung */
    out: string;
    range: { min: number; max: number; step: number };
    value: number;
  }
  let { id, label, out, range, value = $bindable() }: Props = $props();
</script>

<div class="grp">
  <div class="lbl"><label for={id}>{label}</label><output for={id}>{out}</output></div>
  <input type="range" {id} min={range.min} max={range.max} step={range.step} bind:value>
</div>
