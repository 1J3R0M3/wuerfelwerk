<script lang="ts">
  /* Ein Block als kleines Pixelbild in seiner Farbe; ohne Canvas ein Farbfeld */
  import { blockInfo } from '../../core/blockinfo';
  import { tileURL } from '../../lib/tiles';

  let { id, size = 20 }: { id: string; size?: number } = $props();
  const url = $derived(tileURL(id));
</script>

<i class="tile" style:width="{size}px" style:height="{size}px" style:background-color={blockInfo(id).hex}
  style:background-image={url ? `url(${url})` : undefined} aria-hidden="true"></i>
