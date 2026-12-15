<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { BuildResult, Facing, Subject } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { DEFAULT_VIEW, clampPitch, drawIso, viewFrame } from '../render/iso';
  import { DIR_NAME, compassMarks } from '../render/compass';
  import type { Scene3D } from '../render/scene3d';
  import { settings, theme } from '../lib/state.svelte';
  import type { BrushCtx } from '../lib/brush.svelte';
  import { openFrom, openSubject } from '../lib/editor.svelte';

  /**
   * resetToken: ändert sich bei „Alles zurücksetzen“, dann springt die Ansicht zurück.
   * busy: der Worker rechnet gerade an einer neueren Fassung.
   * ctx: Änderungen von Hand (Editor) am angezeigten Raster, null ohne gültiges Ergebnis.
   */
  /** cut: Schnitt an der Ebene layer erzwingen (true) statt der Einstellung „Nur bis zur aktuellen Ebene“ (null) */
  /** facing: Blickrichtung des angezeigten Rasters, dorthin zeigt die Kompassnadel */
  interface Props { R: BuildResult; def: Subject; ctx: BrushCtx | null; layer: number; facing?: Facing; resetToken: number; busy?: boolean; title?: string; cut?: boolean | null }
  let { R, def, ctx, layer, facing = 'N', resetToken, busy = false, title = 'Modell', cut = null }: Props = $props();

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
  /*
   * Die Kamera steht fest in der Welt: ändert man die Blickrichtung, dreht sich die Figur, nicht die Ansicht.
   * Die Buchstaben am Kompass zeigen, wo welche Himmelsrichtung liegt, die Nadel zeigt, wohin die Figur schaut.
   */
  const view = $state({ ...DEFAULT_VIEW });
  let lastReset = untrack(() => resetToken);
  $effect.pre(() => {
    const token = resetToken;
    untrack(() => {
      if (token !== lastReset) { lastReset = token; Object.assign(view, DEFAULT_VIEW); }
    });
  });
  const marks = $derived(compassMarks(view.yaw, view.pitch));
  const ahead = $derived(marks.find(m => m.dir === facing)!);
  // Pfeil flach auf der Scheibe: Spitze nach vorn, hinten eingekerbt; side ist die Richtung rechts daneben
  const arrow = $derived.by(() => {
    const side = marks[(marks.indexOf(ahead) + 1) % 4];
    return [[13, 0], [-9, 8], [-4, 0], [-9, -8]]
      .map(([a, b]) => `${(ahead.x * a + side.x * b).toFixed(2)},${(ahead.y * a + side.y * b).toFixed(2)}`).join(' ');
  });

  $effect(() => {
    void theme.tick;
    if (!w || !h || !canvas || !ready) return;
    const o = { view, world: settings.world, cutLayer: (cut ?? settings.cut) ? layer : null };
    if (scene) scene.draw(R, o, readTheme(), w, h, { frame: viewFrame(ctx?.base, R) });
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

  /** Im Editor öffnen: eigene Figuren mit ihren Formen, mitgelieferte als Kopie, Bauwerke zum Setzen einzelner Blöcke */
  function edit() {
    if (def.kind === 'structure') openSubject(def.id);
    else if (def.kind === 'animal') openFrom(def);
  }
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
    <h2><PixelIcon name="grass" />{title}</h2>
    <div class="tools">
      <button type="button" class="btn icon" title="90° nach links drehen" aria-label="90 Grad nach links drehen" onclick={() => (view.yaw += Math.PI / 2)}>⟲</button>
      <button type="button" class="btn icon" title="90° nach rechts drehen" aria-label="90 Grad nach rechts drehen" onclick={() => (view.yaw -= Math.PI / 2)}>⟳</button>
      <button type="button" class="btn icon" title="Verkleinern" aria-label="Verkleinern" onclick={() => (view.zoom = Math.max(0.5, view.zoom / 1.2))}>−</button>
      <button type="button" class="btn icon" title="Vergrößern" aria-label="Vergrößern" onclick={() => (view.zoom = Math.min(3, view.zoom * 1.2))}>+</button>
      {#if def.kind !== 'mesh'}
        <button type="button" class="btn small edit-btn" onclick={edit}
          title={def.kind === 'structure' ? 'Im Editor einzelne Blöcke setzen, übermalen oder entfernen'
            : def.builtin ? 'Als eigene Kopie im Editor öffnen und die Formen ändern' : 'Formen im Editor ändern'}>Bearbeiten</button>
      {/if}
    </div>
  </div>
  <div class="stage" class:sky={settings.world} bind:clientWidth={w} bind:clientHeight={h}
    onpointerdown={down} onpointermove={move} onpointerup={endDrag} onpointercancel={endDrag} role="presentation">
    <canvas bind:this={canvas} tabindex="0" aria-label="3D-Ansicht der Statue. Ziehen oder Pfeiltasten zum Drehen." onkeydown={key}></canvas>
    {#if busy}<span class="busy" role="status">wird berechnet …</span>{/if}
    <svg class="compass" viewBox="-30 -30 60 60" role="img"
      aria-label="Kompass: Blickrichtung {DIR_NAME[facing]}, im Bild {ahead.y > 0.3 ? 'vorne' : ahead.y < -0.3 ? 'hinten' : ahead.x > 0 ? 'rechts' : 'links'}">
      <ellipse cx="0" cy="0" rx="15" ry={15 * Math.max(0.6, Math.min(1, Math.sin(view.pitch)))} class="ring" />
      <polygon points={arrow} class="needle" />
      {#each marks as m (m.dir)}
        <text x={m.x * 23} y={m.y * 23} class:ahead={m.dir === facing} text-anchor="middle" dominant-baseline="central">{m.label}</text>
      {/each}
    </svg>
  </div>
  <div class="card-f">
    <div class="checks">
      <label class="check"><input type="checkbox" bind:checked={settings.world}> Auf Flachland-Welt zeigen</label>
      <label class="check"><input type="checkbox" bind:checked={settings.cut}> Nur bis zur aktuellen Ebene zeigen</label>
    </div>
    <span class="muted">Ziehen zum Drehen</span>
  </div>

</article>

<style>
  /* Kompass oben rechts in der Ansicht; Klicks gehen durch zur Ansicht */
  .compass {
    position: absolute; top: 8px; right: 8px; width: 64px; height: 64px; pointer-events: none;
    background: color-mix(in srgb, var(--surface) 82%, transparent); border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .ring { fill: none; stroke: var(--grid-strong); stroke-width: 1; }
  .needle { fill: var(--accent); }
  text { font-family: var(--f-display); font-size: 11px; font-weight: 700; fill: var(--muted); }
  text.ahead { fill: var(--accent); font-size: 12px; }
</style>
