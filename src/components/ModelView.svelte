<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { DEFAULT_VIEW, FACING_YAW, clampPitch, drawIso } from '../render/iso';
  import type { Scene3D } from '../render/scene3d';
  import { settings, theme } from '../lib/state.svelte';

  /**
   * resetToken: ändert sich bei „Alles zurücksetzen“, dann springt die Ansicht zurück.
   * busy: der Worker rechnet gerade an einer neueren Fassung.
   */
  let { R, layer, resetToken, busy = false }: { R: BuildResult; layer: number; resetToken: number; busy?: boolean } = $props();

  let canvas: HTMLCanvasElement;
  let w = $state(0), h = $state(0);

  // Three.js wird erst nach dem Start nachgeladen. Ohne WebGL bleibt es bei der Canvas-Zeichnung.
  let scene: Scene3D | null = null;
  let ready = $state(false);
  onMount(async () => {
    try {
      const { createScene3D } = await import('../render/scene3d');
      scene = createScene3D(canvas);
    } catch {
      scene = null;
    }
    ready = true;
  });
  onDestroy(() => scene?.dispose());
  const view = $state({ ...DEFAULT_VIEW, yaw: DEFAULT_VIEW.yaw + FACING_YAW[settings.facing] });
  let lastFacing = settings.facing;
  let lastReset = untrack(() => resetToken);

  // Blickrichtung ändern dreht die Kamera mit, damit die Figur in der Vorschau gleich bleibt
  $effect.pre(() => {
    const f = settings.facing, token = resetToken;
    untrack(() => {
      if (token !== lastReset) {
        lastReset = token;
        Object.assign(view, DEFAULT_VIEW, { yaw: DEFAULT_VIEW.yaw + FACING_YAW[f] });
      } else if (f !== lastFacing) view.yaw += FACING_YAW[f] - FACING_YAW[lastFacing];
      lastFacing = f;
    });
  });

  $effect(() => {
    void theme.tick;
    if (!w || !h || !canvas || !ready) return;
    const o = { view, world: settings.world, cutLayer: settings.cut ? layer : null };
    if (scene) scene.draw(R, o, readTheme(), w, h);
    else drawIso(fitCanvas(canvas, w, h), w, h, R, o, readTheme());
  });

  let drag: { x: number; y: number } | null = null;
  function down(e: PointerEvent) {
    drag = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    view.yaw -= (e.clientX - drag.x) * 0.01;
    view.pitch = clampPitch(view.pitch + (e.clientY - drag.y) * 0.006);
    drag = { x: e.clientX, y: e.clientY };
  }
  const endDrag = () => { drag = null; };
  function key(e: KeyboardEvent) {
    const k = ({ ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] } as Record<string, [number, number]>)[e.key];
    if (!k) return;
    e.preventDefault();
    view.yaw += k[0];
    view.pitch = clampPitch(view.pitch + k[1]);
  }
</script>

<article class="card model">
  <div class="card-h">
    <h2><PixelIcon name="grass" />Modell</h2>
    <div class="tools">
      <button type="button" class="btn icon" title="90° nach links drehen" aria-label="90 Grad nach links drehen" onclick={() => (view.yaw += Math.PI / 2)}>⟲</button>
      <button type="button" class="btn icon" title="90° nach rechts drehen" aria-label="90 Grad nach rechts drehen" onclick={() => (view.yaw -= Math.PI / 2)}>⟳</button>
      <button type="button" class="btn icon" title="Verkleinern" aria-label="Verkleinern" onclick={() => (view.zoom = Math.max(0.5, view.zoom / 1.2))}>−</button>
      <button type="button" class="btn icon" title="Vergrößern" aria-label="Vergrößern" onclick={() => (view.zoom = Math.min(3, view.zoom * 1.2))}>+</button>
    </div>
  </div>
  <div class="stage" class:sky={settings.world} bind:clientWidth={w} bind:clientHeight={h}
    onpointerdown={down} onpointermove={move} onpointerup={endDrag} onpointercancel={endDrag} role="presentation">
    <canvas bind:this={canvas} tabindex="0" aria-label="3D-Ansicht der Statue. Ziehen oder Pfeiltasten zum Drehen." onkeydown={key}></canvas>
    {#if busy}<span class="busy" role="status">wird berechnet …</span>{/if}
  </div>
  <div class="card-f">
    <div class="checks">
      <label class="check"><input type="checkbox" bind:checked={settings.world}> Auf Flachland-Welt zeigen</label>
      <label class="check"><input type="checkbox" bind:checked={settings.cut}> Nur bis zur aktuellen Ebene zeigen</label>
    </div>
    <span class="muted">Ziehen zum Drehen</span>
  </div>
</article>
