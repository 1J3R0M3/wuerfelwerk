<script lang="ts">
  /* Farbwahl aus den 16 Minecraft-Farben, mit Farbfeld; optional „wie Grundfarbe“ */
  import { colorHex, type ColorName } from '../../core/blocks';
  import { COLOR_OPTIONS } from '../../core/editor/doc';

  interface Props {
    label: string;
    value: ColorName | undefined;
    onset: (v: ColorName | undefined) => void;
    /** Text für „keine eigene Farbe“, z. B. „wie Grundfarbe“; fehlt er, muss eine Farbe gewählt sein */
    none?: string;
    /** Farbe, die bei „keine eigene Farbe“ gilt (für das Farbfeld) */
    inherit?: ColorName;
  }
  let { label, value, onset, none, inherit }: Props = $props();
  const shown = $derived(value ?? inherit);
</script>

<label class="csel">
  <i class="sw" style:background={shown ? colorHex(shown) : 'transparent'}></i>
  <span class="csel-l">{label}</span>
  <select value={value ?? ''} onchange={e => onset((e.currentTarget.value || undefined) as ColorName | undefined)}>
    {#if none}<option value="">{none}</option>{/if}
    {#each COLOR_OPTIONS as [c, name] (c)}<option value={c}>{name}</option>{/each}
  </select>
</label>
