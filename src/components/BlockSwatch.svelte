<script lang="ts">
  /* Kleiner Würfel in der Farbe eines Blocks, wie im Inventar: oben hell, links Grundfarbe, rechts Schatten */
  import { shade } from '../lib/icons';

  let { hex, size = 22 }: { hex: string; size?: number } = $props();
</script>

<svg class="cube" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
  <path d="M10 1.5 18.5 6 10 10.5 1.5 6Z" fill={shade(hex, 1.22)} />
  <path d="M1.5 6 10 10.5V19L1.5 14.5Z" fill={hex} />
  <path d="M18.5 6 10 10.5V19l8.5-4.5Z" fill={shade(hex, 0.7)} />
  <path d="M10 1.5 18.5 6v8.5L10 19 1.5 14.5V6Z" fill="none" stroke="var(--edge)" stroke-width=".8" stroke-linejoin="round" />
</svg>
