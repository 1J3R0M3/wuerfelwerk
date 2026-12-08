<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { DEFAULT_VIEW, FACING_YAW, clampPitch, drawIso } from '../render/iso';
  import type { Scene3D } from '../render/scene3d';
  import { settings, subject, theme } from '../lib/state.svelte';
  import { subjectOptions } from '../core/settings';
  import { otherShapes, type BrushCtx } from '../lib/brush.svelte';
  import { openFrom, openSubject } from '../lib/editor.svelte';

  /**
   * resetToken: ändert sich bei „Alles zurücksetzen“, dann springt die Ansicht zurück.
   * busy: der Worker rechnet gerade an einer neueren Fassung.
   * ctx: Änderungen von Hand (Editor) am angezeigten Raster, null ohne gültiges Ergebnis.
   */
  let { R, ctx, layer, resetToken, busy = false }: { R: BuildResult; ctx: BrushCtx | null; layer: number; resetToken: number; busy?: boolean } = $props();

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
    if (scene) scene.draw(R, o, readTheme(), w, h, { frame: ctx?.base });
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

  /** Im Editor öffnen: Tiere mit Formen und Blöcken, Bauwerke und 3D-Modelle zum Nachbessern der Blöcke */
  function edit() {
    const d = subject();
    if (d.kind === 'animal' && !d.builtin) openFrom(d);
    else openSubject(d.id);
  }

  /* Änderungen gibt es nur bei anderen Einstellungen: sagen, bei welchen, und dorthin wechseln lassen */
  const others = $derived(ctx && !Object.keys(ctx.edits).length ? otherShapes(ctx).sort((a, b) => b.n - a.n) : []);
  const otherText = $derived.by(() => {
    const o = others[0]?.at, cur = ctx?.at;
    if (!o || !cur) return '';
    const NAMES = { scale: 'Größe', head: 'Kopf', meshH: 'Höhe', width: 'Breite', length: 'Länge' } as const;
    const diff: string[] = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter(k => o[k] !== undefined && o[k] !== cur[k]).map(k => NAMES[k]);
    for (const opt of subjectOptions(subject())) {
      const v = o.opts?.[opt.key];
      if (v !== undefined && v !== cur.opts?.[opt.key]) diff.push(`${opt.label}: ${opt.choices.find(c => c[0] === v)?.[1] ?? v}`);
    }
    return diff.join(', ');
  });
  function goOther() {
    const at = others[0]?.at;
    if (!at) return;
    const { opts, ...rest } = at;
    Object.assign(settings, rest);
    if (opts) settings.opts = { ...opts };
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
    <h2><PixelIcon name="grass" />Modell</h2>
    <div class="tools">
      <button type="button" class="btn icon" title="90° nach links drehen" aria-label="90 Grad nach links drehen" onclick={() => (view.yaw += Math.PI / 2)}>⟲</button>
      <button type="button" class="btn icon" title="90° nach rechts drehen" aria-label="90 Grad nach rechts drehen" onclick={() => (view.yaw -= Math.PI / 2)}>⟳</button>
      <button type="button" class="btn icon" title="Verkleinern" aria-label="Verkleinern" onclick={() => (view.zoom = Math.max(0.5, view.zoom / 1.2))}>−</button>
      <button type="button" class="btn icon" title="Vergrößern" aria-label="Vergrößern" onclick={() => (view.zoom = Math.min(3, view.zoom * 1.2))}>+</button>
      <button type="button" class="btn small edit-btn" onclick={edit}
        title="Im Editor öffnen: Formen ändern und einzelne Blöcke setzen, übermalen oder entfernen">Bearbeiten</button>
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
  {#if others.length}
    <p class="brush-other">Von Hand geänderte Blöcke gibt es bei anderen Einstellungen{otherText ? ` (${otherText})` : ''}.
      <button type="button" class="linkish" onclick={goOther}>Dorthin wechseln</button></p>
  {/if}
</article>
