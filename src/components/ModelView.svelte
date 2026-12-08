<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { DEFAULT_VIEW, FACING_YAW, clampPitch, drawIso } from '../render/iso';
  import type { Scene3D } from '../render/scene3d';
  import { settings, subject, theme } from '../lib/state.svelte';
  import { blockInfo } from '../core/blockinfo';
  import { blockAt, groundCell, raycast, type V3 } from '../core/brush';
  import { subjectOptions } from '../core/settings';
  import type { BrushCursor } from '../render/scene3d';
  import { applyTool, beginStroke, brush, endStroke, otherShapes, type BrushCtx, type Tool } from '../lib/brush.svelte';
  import BrushBar from './BrushBar.svelte';

  /**
   * resetToken: ändert sich bei „Alles zurücksetzen“, dann springt die Ansicht zurück.
   * busy: der Worker rechnet gerade an einer neueren Fassung.
   * ctx: Block-Pinsel für das angezeigte Raster, null ohne gültiges Ergebnis.
   */
  let { R, ctx, layer, resetToken, busy = false }: { R: BuildResult; ctx: BrushCtx | null; layer: number; resetToken: number; busy?: boolean } = $props();

  let canvas: HTMLCanvasElement;
  let w = $state(0), h = $state(0);

  // Three.js wird erst nach dem Start nachgeladen. Ohne WebGL bleibt es bei der Canvas-Zeichnung.
  let scene: Scene3D | null = null;
  let ready = $state(false);
  let webgl = $state(true);
  onMount(async () => {
    try {
      const { createScene3D } = await import('../render/scene3d');
      scene = createScene3D(canvas);
    } catch {
      scene = null;
    }
    webgl = !!scene;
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
    if (scene) scene.draw(R, o, readTheme(), w, h, { frame: ctx?.base, cursor: brush.on ? cursor : null });
    else drawIso(fitCanvas(canvas, w, h), w, h, R, o, readTheme());
  });

  /* ---------- Block-Pinsel ---------- */
  interface Target { cell: V3; tool: Tool; normal?: V3 }
  let cursor = $state<BrushCursor | null>(null);
  /** laufender Strich; beim Setzen bleibt er in der Ebene, in der er begann */
  let stroke: { plane: [axis: number, at: number] | null; last: string; x: number; y: number } | null = null;

  function targetAt(e: { clientX: number; clientY: number; altKey: boolean }): Target | null {
    if (!scene || !ctx) return null;
    const G = ctx.R, r = canvas.getBoundingClientRect(), { o, d } = scene.ray(e.clientX - r.left, e.clientY - r.top);
    const hit = raycast(G, o, d, settings.cut ? layer : G.H - 1), tool: Tool = e.altKey ? 'pick' : brush.tool;
    if (tool !== 'add') return hit ? { cell: hit.cell, tool } : null;
    if (hit) {
      const c = hit.cell.map((v, a) => v + hit.normal[a]) as V3;
      return c[1] >= 0 && !blockAt(G, c) ? { cell: c, tool, normal: hit.normal } : null;
    }
    // auf den Boden neben der Figur, nicht beliebig weit weg
    const g = groundCell(o, d), pad = 6;
    return g && g[0] >= -pad && g[2] >= -pad && g[0] < G.W + pad && g[2] < G.D + pad ? { cell: g, tool, normal: [0, 1, 0] } : null;
  }
  const showCursor = (t: Target | null) => {
    cursor = t ? { cell: t.cell, kind: t.tool === 'pick' ? 'paint' : t.tool, hex: t.tool === 'pick' ? blockInfo(blockAt(ctx!.R, t.cell) ?? brush.block).hex : blockInfo(brush.block).hex } : null;
  };
  function strokeAt(t: Target | null) {
    if (!t || !ctx || !stroke || t.tool === 'pick') return;
    const k = t.cell.join(',');
    if (k === stroke.last) return;
    if (stroke.plane && (!t.normal || t.normal[stroke.plane[0]] === 0 || t.cell[stroke.plane[0]] !== stroke.plane[1])) return;
    stroke.last = k;
    applyTool(ctx, t.cell, t.tool);
  }

  let drag: { x: number; y: number } | null = null;
  function down(e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (brush.on && ctx && e.button === 0) {
      const t = targetAt(e);
      if (t) {
        if (t.tool === 'pick') { applyTool(ctx, t.cell, 'pick'); showCursor(targetAt(e)); return; }
        beginStroke(ctx);
        const axis = t.normal ? t.normal.findIndex(v => v !== 0) : -1;
        stroke = { plane: axis >= 0 ? [axis, t.cell[axis]] : null, last: '', x: e.clientX, y: e.clientY };
        strokeAt(t);
        return;
      }
    }
    drag = { x: e.clientX, y: e.clientY };
  }
  function move(e: PointerEvent) {
    if (stroke) {
      // Zwischenpunkte, damit eine schnelle Bewegung keine Lücken lässt
      const dx = e.clientX - stroke.x, dy = e.clientY - stroke.y, n = Math.min(64, Math.ceil(Math.hypot(dx, dy) / 3));
      for (let i = 1; i < n; i++) strokeAt(targetAt({ clientX: stroke.x + dx * i / n, clientY: stroke.y + dy * i / n, altKey: false }));
      stroke.x = e.clientX;
      stroke.y = e.clientY;
      const t = targetAt(e);
      strokeAt(t);
      showCursor(t);
      return;
    }
    if (!drag) { if (brush.on && e.pointerType === 'mouse') showCursor(targetAt(e)); return; }
    view.yaw -= (e.clientX - drag.x) * 0.01;
    view.pitch = clampPitch(view.pitch + (e.clientY - drag.y) * 0.006);
    drag = { x: e.clientX, y: e.clientY };
  }
  function endDrag() {
    drag = null;
    if (stroke && ctx) endStroke(ctx);
    stroke = null;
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
      <button type="button" class="btn small brush-toggle" class:on={brush.on} aria-pressed={brush.on}
        title="Block-Pinsel: einzelne Blöcke setzen, übermalen oder entfernen" onclick={() => { brush.on = !brush.on; cursor = null; }}>Pinsel</button>
    </div>
  </div>
  {#if brush.on}<BrushBar {ctx} {webgl} />{/if}
  <div class="stage" class:sky={settings.world} class:painting={brush.on && webgl} bind:clientWidth={w} bind:clientHeight={h}
    onpointerdown={down} onpointermove={move} onpointerup={endDrag} onpointercancel={endDrag}
    onpointerleave={() => { if (!stroke) cursor = null; }} oncontextmenu={e => { if (brush.on) e.preventDefault(); }} role="presentation">
    <canvas bind:this={canvas} tabindex="0" aria-label="3D-Ansicht der Statue. Ziehen oder Pfeiltasten zum Drehen." onkeydown={key}></canvas>
    {#if busy}<span class="busy" role="status">wird berechnet …</span>{/if}
  </div>
  <div class="card-f">
    <div class="checks">
      <label class="check"><input type="checkbox" bind:checked={settings.world}> Auf Flachland-Welt zeigen</label>
      <label class="check"><input type="checkbox" bind:checked={settings.cut}> Nur bis zur aktuellen Ebene zeigen</label>
    </div>
    <span class="muted">{brush.on ? 'Rechte Maustaste dreht' : 'Ziehen zum Drehen'}</span>
  </div>
  {#if others.length}
    <p class="brush-other">Pinsel-Änderungen gibt es bei anderen Einstellungen{otherText ? ` (${otherText})` : ''}.
      <button type="button" class="linkish" onclick={goOther}>Dorthin wechseln</button></p>
  {/if}
</article>
