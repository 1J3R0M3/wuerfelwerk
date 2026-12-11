<script lang="ts">
  /*
   * 3D-Ansicht des Editors, füllt das ganze Fenster. Unten schwebt die Leiste für Ansicht, Varianten und Größe.
   *   Wählen: Teil ziehen verschiebt (Umschalt: eine Achse, Alt: fein), Quadrate ändern Größe, Punkte, Spitze
   *   Block-Werkzeuge: Klicken oder Ziehen setzt, übermalt oder entfernt Blöcke; Alt+Klick nimmt einen Block auf.
   *   Pinselformen wie in Voxel-Editoren: Quader (Fläche ziehen, dann Höhe mit der Maus), Kugel, Linie
   *   leere Fläche ziehen: drehen (3D) bzw. verschieben; Rad: zoomen
   *   rechte Maustaste: drehen, mit jedem Werkzeug; mittlere Taste oder Umschalt + rechts: verschieben
   */
  import { onDestroy, onMount, untrack } from 'svelte';
  import { blockAt, boxCells, groundCell, lineCells, raycast, sphereCells, type V3 as GV3 } from '../../core/brush';
  import { blockInfo } from '../../core/blockinfo';
  import {
    clone, evalPart, evalSpot, movePart, moveSpot, partActive, zoneColor, type NumPart, type V3,
  } from '../../core/editor/doc';
  import { dragPartHandle, dragSpotHandle, partHandles, spotHandles, type Handle } from '../../core/editor/handles';
  import { viewDrag } from '../../core/editor/mouse';
  import type { Env } from '../../core/template/expr';
  import type { PartJSON, SpotJSON } from '../../core/template/format';
  import {
    applyCells, applyTool, beginStroke, BLOCK_TOOLS, brush, BRUSH_SHAPES, endStroke, isBlockTool, MAX_SHAPE_CELLS, setTool, useBlock, withMirror,
    type BlockTool, type BrushCtx, type BrushShape,
  } from '../../lib/brush.svelte';
  import { commit, duplicate, editor, noteBlocks, redo, remove, reorder, undo, type ViewName } from '../../lib/editor.svelte';
  import { stepPalette } from '../../lib/palette.svelte';
  import { readTheme } from '../../render/canvas';
  import type { Camera, EditorScene, Pick } from '../../render/editor3d';
  import type { BrushCursor } from '../../render/scene3d';
  import { theme } from '../../lib/state.svelte';

  interface Props {
    ctx: BrushCtx | null;
    env: Env;
    error: string | null;
    buildError: string | null;
    busy: boolean;
    /** Bauwerk oder 3D-Modell: nur Blöcke, keine Formen */
    blocksOnly: boolean;
    /** verdeckte Ränder in Pixeln (schwebende Leisten) */
    pad: { l: number; r: number; t: number; b: number };
  }
  let { ctx, env, error, buildError, busy, blocksOnly, pad }: Props = $props();

  const R = $derived(ctx?.R ?? null);
  const t = $derived(blocksOnly ? null : editor.doc);
  const parts = $derived(t?.parts ?? []);
  const nums = $derived(parts.map(p => evalPart(p, env)));
  /** Blockgröße in Modelleinheiten; Bauwerke und Modelle zeigen wir in Blöcken */
  const step = $derived(blocksOnly ? 1 : 1 / editor.scale);
  const showShapes = $derived(!blocksOnly && editor.shapes);

  function frontOf(n: NumPart): number {
    switch (n.shape) {
      case 'ellipsoid': case 'superellipsoid': return n.c[2] - n.r[2];
      case 'tube': return Math.min(...n.pts.map(p => p[2])) - n.r;
      case 'pyramid': return n.b[2] - n.hd;
    }
  }
  /** Ebene für Augen und Nase: vorderste Stelle der Teile, auf die gemalt wird */
  const spotZ = $derived.by(() => {
    if (!t) return 0;
    const on = new Set([...(t.eyes?.on ?? []), ...(t.nose?.on ?? [])]);
    let z = Infinity;
    t.parts.forEach((p, i) => { const n = nums[i]; if (n && partActive(p, editor.opts) && on.has(p.zone)) z = Math.min(z, frontOf(n)); });
    return Number.isFinite(z) ? z : 0;
  });

  function boxOf(n: NumPart, mirror: boolean): [V3, V3] {
    let lo: V3, hi: V3;
    switch (n.shape) {
      case 'ellipsoid': case 'superellipsoid': lo = n.c.map((c, k) => c - n.r[k]) as V3; hi = n.c.map((c, k) => c + n.r[k]) as V3; break;
      case 'tube': lo = [0, 1, 2].map(k => Math.min(...n.pts.map(p => p[k])) - n.r) as V3; hi = [0, 1, 2].map(k => Math.max(...n.pts.map(p => p[k])) + n.r) as V3; break;
      case 'pyramid': lo = [n.b[0] - n.hw - n.pad + Math.min(0, n.tilt), n.b[1], n.b[2] - n.hd]; hi = [n.b[0] + n.hw + n.pad + Math.max(0, n.tilt), n.b[1] + n.h, n.b[2] + n.hd]; break;
    }
    if (mirror) { const m = Math.max(Math.abs(lo[0]), Math.abs(hi[0])); lo[0] = -m; hi[0] = m; }
    lo[1] = Math.max(0, lo[1]);
    return [lo, hi];
  }
  function bounds(): [V3, V3] {
    if (blocksOnly || !t) {
      if (!R) return [[-3, 0, -3], [3, 6, 3]];
      // Blöcke in Modelleinheiten: Gitterkante g → (g − Ursprung − ½ in x) · Blockgröße
      const o = [R.origin[0] + 0.5, R.origin[1], R.origin[2]];
      return [[-o[0] * step, -o[1] * step, -o[2] * step], [(R.W - o[0]) * step, (R.H - o[1]) * step, (R.D - o[2]) * step]];
    }
    const lo: V3 = [Infinity, 0, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
    t.parts.forEach((p, i) => {
      const n = nums[i];
      if (!n || !partActive(p, editor.opts)) return;
      const [a, b] = boxOf(n, !!p.mirror);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], b[k]); }
    });
    return Number.isFinite(hi[0]) ? [lo, hi] : [[-3, 0, -3], [3, 6, 3]];
  }

  /* ---------- Kamera ---------- */
  const PRESETS: Record<ViewName, { yaw: number; pitch: number; top: boolean }> = {
    '3d': { yaw: 0.62, pitch: 0.45, top: false },
    front: { yaw: 0, pitch: 0, top: false },
    side: { yaw: -Math.PI / 2, pitch: 0, top: false },
    top: { yaw: 0, pitch: Math.PI / 2, top: true },
  };
  const cam = $state<Camera>({ yaw: 0.62, pitch: 0.45, zoom: 1, target: [0, 3, 0], top: false });
  let radius = $state(5);
  function fit() {
    const [lo, hi] = bounds();
    cam.target = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    // ein leeres oder kleines Bauwerk: trotzdem eine Baufläche zeigen
    radius = Math.max(blocksOnly ? 8 : 2.5, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
    cam.zoom = 1;
  }
  function setView(v: ViewName) {
    editor.view = v;
    Object.assign(cam, PRESETS[v]);
  }
  // Einpassen beim Öffnen, bei Bauwerken sobald die Blöcke da sind
  let fittedFor = '';
  $effect(() => {
    const key = (editor.subject ?? t?.id ?? '') + (blocksOnly && !R ? '?' : '');
    untrack(() => { if (key !== fittedFor) { fit(); Object.assign(cam, PRESETS[editor.view]); fittedFor = key; } });
  });

  /* ---------- Szene ---------- */
  let canvas: HTMLCanvasElement;
  let w = $state(0), h = $state(0);
  let scene: EditorScene | null = null, ready = $state(false), noGL = $state(false);
  onMount(async () => {
    try {
      const { createEditorScene } = await import('../../render/editor3d');
      scene = createEditorScene(canvas);
    } catch { scene = null; }
    noGL = !scene;
    ready = true;
  });
  onDestroy(() => scene?.dispose());

  /** Anfasser des gewählten Teils bzw. Flecks */
  const handles = $derived.by((): Handle[] => {
    const s = editor.sel;
    if (!s || !t || brush.tool !== 'select') return [];
    if (s.kind === 'part') { const n = nums[s.i]; return n && partActive(t.parts[s.i], editor.opts) ? partHandles(n) : []; }
    const f = s.kind === 'eye' ? t.eyes : t.nose, sp = f?.spots[s.i];
    return sp ? spotHandles(evalSpot(sp, env), spotZ) : [];
  });
  let hover = $state<string | null>(null);
  let cursorBlock = $state<BrushCursor | null>(null);

  $effect(() => {
    void theme.tick;
    if (!ready || !scene || !w || !h) return;
    const pv = t ? t.parts.map((p, i) => ({ n: nums[i], mirror: !!p.mirror, color: zoneColor(t, editor.coat, p.zone), active: partActive(p, editor.opts) })) : [];
    const spots = t ? ([['eye', t.eyes], ['nose', t.nose]] as const).flatMap(([kind, f]) => (f?.spots ?? []).map((s, i) => ({ kind, i, s: evalSpot(s, env) }))) : [];
    scene.draw({
      R, step, parts: pv, spots, spotZ, sel: editor.sel && t && showShapes ? { ...editor.sel } : null, handles, hoverHandle: hover,
      shapes: showShapes, cam: { ...cam, target: [...cam.target] as V3 }, radius, cursor: isBlockTool(brush.tool) ? cursorBlock : null, shape: shapePreview,
      layer: !showShapes ? editor.layer : null, pad: { ...pad },
    }, readTheme(), w, h);
  });

  /* ---------- Block-Pinsel ---------- */
  interface Target { cell: GV3; tool: BlockTool; normal?: GV3 }
  let stroke: { plane: [axis: number, at: number] | null; last: string; x: number; y: number } | null = null;

  function targetAt(px: number, py: number, alt: boolean): Target | null {
    if (!scene || !ctx) return null;
    const G = ctx.R, { o, d } = scene.gridRay(px, py), tool: BlockTool = alt ? 'pick' : brush.tool as BlockTool;
    const hit = raycast(G, o, d, editor.layer ?? G.H - 1);
    if (tool !== 'add') return hit ? { cell: hit.cell, tool, normal: hit.normal } : null;
    if (hit) {
      const c = hit.cell.map((v, a) => v + hit.normal[a]) as GV3;
      return c[1] >= 0 && !blockAt(G, c) ? { cell: c, tool, normal: hit.normal } : null;
    }
    // auf den Boden neben der Figur, nicht beliebig weit weg
    const g = groundCell(o, d), m = 24;
    return g && g[0] >= -m && g[2] >= -m && g[0] < G.W + m && g[2] < G.D + m ? { cell: g, tool, normal: [0, 1, 0] } : null;
  }
  function showCursor(tg: Target | null) {
    cursorBlock = tg ? {
      cell: tg.cell, kind: tg.tool === 'pick' ? 'paint' : tg.tool,
      hex: blockInfo(tg.tool === 'pick' ? blockAt(ctx!.R, tg.cell) ?? brush.block : brush.block).hex,
    } : null;
  }
  function strokeAt(tg: Target | null) {
    if (!tg || !ctx || !stroke || tg.tool === 'pick') return;
    const k = tg.cell.join(',');
    if (k === stroke.last) return;
    if (stroke.plane && (!tg.normal || tg.normal[stroke.plane[0]] === 0 || tg.cell[stroke.plane[0]] !== stroke.plane[1])) return;
    stroke.last = k;
    applyTool(ctx, tg.cell, tg.tool);
  }

  /* ---------- Quader, Kugel, Linie ---------- */
  interface ShapeOp { tool: 'add' | 'paint' | 'erase'; shape: Exclude<BrushShape, 'block'>; s: GV3; n: GV3; e: GV3; phase: 'drag' | 'height'; h: number }
  let shapeOp: ShapeOp | null = null;
  let shapePreview = $state.raw<{ cells: GV3[]; kind: BrushCursor['kind']; hex: string; n: number; h: number | null } | null>(null);

  /** Rasterstelle unter der Maus in der Ebene, in der die Form begann */
  function planeCell(px: number, py: number, op: ShapeOp): GV3 | null {
    const { o, d } = scene!.gridRay(px, py), a = op.n.findIndex(v => v !== 0);
    if (a < 0 || Math.abs(d[a]) < 1e-9) return null;
    const tt = (op.s[a] + 0.5 - o[a]) / d[a];
    if (tt < 0) return null;
    return [0, 1, 2].map(i => i === a ? op.s[a] : Math.floor(o[i] + d[i] * tt)) as GV3;
  }
  /** Setzen baut von der Fläche weg, Malen und Entfernen in die Blöcke hinein */
  const outward = (op: ShapeOp) => (op.tool === 'add' ? op.n : op.n.map(v => -v)) as GV3;
  /** Höhe des Quaders: nächster Punkt zwischen Mausstrahl und der Senkrechten über der Ecke */
  function heightAt(px: number, py: number, op: ShapeOp): number {
    const { o, d } = scene!.gridRay(px, py), u = outward(op), c = op.e.map(v => v + 0.5);
    const w0 = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
    const b = u[0] * d[0] + u[1] * d[1] + u[2] * d[2], cc = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const dd = u[0] * w0[0] + u[1] * w0[1] + u[2] * w0[2], e = d[0] * w0[0] + d[1] * w0[1] + d[2] * w0[2];
    const den = cc - b * b;
    if (Math.abs(den) < 1e-9) return op.h;
    return Math.max(1, Math.min(128, Math.round((b * e - cc * dd) / den) + 1));
  }
  function shapeCells(op: ShapeOp): GV3[] {
    if (op.shape === 'line') return lineCells(op.s, op.e);
    if (op.shape === 'sphere') {
      const r = Math.min(48, Math.round(Math.hypot(op.e[0] - op.s[0], op.e[1] - op.s[1], op.e[2] - op.s[2])));
      // Setzen: die Kugel liegt auf der Fläche auf
      const c = op.tool === 'add' ? op.s.map((v, i) => v + op.n[i] * r) as GV3 : op.s;
      return sphereCells(c, r);
    }
    const u = outward(op);
    return boxCells(op.s, op.e.map((v, i) => v + u[i] * (op.h - 1)) as GV3);
  }
  function previewShape(op: ShapeOp | null) {
    if (!op || !ctx) { shapePreview = null; return; }
    const cells = withMirror(ctx, shapeCells(op));
    shapePreview = { cells: cells.length > 60_000 ? [] : cells, kind: op.tool, hex: blockInfo(brush.block).hex, n: cells.length, h: op.phase === 'height' ? op.h : null };
  }
  function commitShape() {
    const op = shapeOp;
    shapeOp = null;
    shapePreview = null;
    if (!op || !ctx) return;
    beginStroke(ctx);
    applyCells(ctx, shapeCells(op), op.tool);
    if (endStroke(ctx)) noteBlocks();
  }
  function cancelShape() {
    shapeOp = null;
    shapePreview = null;
  }

  /* ---------- Ziehen ---------- */
  type Drag =
    | { type: 'orbit' | 'pan'; x: number; y: number; moved: boolean; picked: boolean }
    | { type: 'part'; i: number; mirrored: boolean; start: PartJSON; p0: V3; moved: boolean }
    | { type: 'spot'; kind: 'eye' | 'nose'; i: number; mirrored: boolean; start: SpotJSON; p0: V3; moved: boolean }
    | { type: 'handle'; id: string; start: PartJSON | SpotJSON; n: NumPart | ReturnType<typeof evalSpot>; p0: V3; moved: boolean };
  let drag: Drag | null = null;
  let cursor = $state('grab');

  const pos = (e: PointerEvent | WheelEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function down(e: PointerEvent) {
    if (!scene) return;
    canvas.focus();
    const [x, y] = pos(e);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    // rechte und mittlere Taste gehören immer der Ansicht, egal welches Werkzeug gewählt ist
    const vd = viewDrag(e.button, e.shiftKey);
    if (vd) { drag = { type: vd, x, y, moved: false, picked: true }; cursor = 'grabbing'; return; }
    if (shapeOp?.phase === 'height') { commitShape(); return; }
    if (isBlockTool(brush.tool) && ctx) {
      const tg = targetAt(x, y, e.altKey);
      if (tg) {
        if (tg.tool === 'pick') { applyTool(ctx, tg.cell, 'pick'); showCursor(targetAt(x, y, e.altKey)); return; }
        if (brush.shape !== 'block') {
          shapeOp = { tool: tg.tool, shape: brush.shape, s: tg.cell, n: tg.normal ?? [0, 1, 0], e: tg.cell, phase: 'drag', h: 1 };
          cursorBlock = null;
          previewShape(shapeOp);
          return;
        }
        beginStroke(ctx);
        const axis = tg.normal ? tg.normal.findIndex(v => v !== 0) : -1;
        stroke = { plane: axis >= 0 ? [axis, tg.cell[axis]] : null, last: '', x, y };
        strokeAt(tg);
        return;
      }
      drag = { type: editor.view === '3d' && !e.shiftKey ? 'orbit' : 'pan', x, y, moved: false, picked: true };
      cursor = 'grabbing';
      return;
    }
    const pk: Pick | null = t ? scene.pick(x, y) : null;
    const s = editor.sel;
    if (t && pk?.type === 'handle' && s) {
      const h0 = handles.find(hd => hd.id === pk.id)!;
      const target = s.kind === 'part' ? t.parts[s.i] : (s.kind === 'eye' ? t.eyes : t.nose)!.spots[s.i];
      const n = s.kind === 'part' ? nums[s.i]! : evalSpot(target as SpotJSON, env);
      drag = { type: 'handle', id: pk.id, start: clone(target), n, p0: scene.onViewPlane(x, y, h0.pos), moved: false };
    } else if (t && pk?.type === 'part') {
      editor.sel = { kind: 'part', i: pk.i };
      drag = { type: 'part', i: pk.i, mirrored: pk.mirrored, start: clone(t.parts[pk.i]), p0: pk.point, moved: false };
    } else if (t && pk?.type === 'spot') {
      editor.sel = { kind: pk.kind, i: pk.i };
      drag = { type: 'spot', kind: pk.kind, i: pk.i, mirrored: pk.mirrored, start: clone((pk.kind === 'eye' ? t.eyes : t.nose)!.spots[pk.i]), p0: pk.point, moved: false };
    } else {
      drag = { type: editor.view === '3d' && !e.shiftKey ? 'orbit' : 'pan', x, y, moved: false, picked: false };
    }
    cursor = drag.type === 'orbit' || drag.type === 'pan' ? 'grabbing' : 'move';
  }

  /** Verschiebung seit Beginn; Umschalt: nur die stärkste Achse */
  function delta(e: PointerEvent, p0: V3, mirrored: boolean): V3 {
    const [x, y] = pos(e), p = scene!.onViewPlane(x, y, p0);
    const d = [p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]] as V3;
    if (e.shiftKey) { const k = [0, 1, 2].reduce((a, b) => Math.abs(d[b]) > Math.abs(d[a]) ? b : a, 0); for (let j = 0; j < 3; j++) if (j !== k) d[j] = 0; }
    if (mirrored) d[0] = -d[0];
    return d;
  }

  /** Ansicht drehen oder verschieben */
  function viewMove(dr: { type: 'orbit' | 'pan'; x: number; y: number; moved: boolean }, px: number, py: number) {
    const dx = px - dr.x, dy = py - dr.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) dr.moved = true;
    if (dr.type === 'orbit') {
      cam.yaw -= dx * 0.01;
      cam.pitch = Math.max(0, Math.min(1.5, cam.pitch + dy * 0.006));
      if (editor.view !== '3d') editor.view = '3d';
      cam.top = false;
    } else {
      const a = scene!.onViewPlane(dr.x, dr.y, cam.target), b = scene!.onViewPlane(px, py, cam.target);
      cam.target = [cam.target[0] - (b[0] - a[0]), cam.target[1] - (b[1] - a[1]), cam.target[2] - (b[2] - a[2])];
    }
    dr.x = px; dr.y = py;
  }

  function move(e: PointerEvent) {
    if (!scene) return;
    const [px, py] = pos(e);
    // Drehen mit rechts geht auch mitten in einer Pinselform (z. B. beim Wählen der Quaderhöhe)
    if (drag && (drag.type === 'orbit' || drag.type === 'pan')) { viewMove(drag, px, py); return; }
    if (shapeOp) {
      const op = shapeOp;
      if (op.phase === 'drag') {
        const c = planeCell(px, py, op);
        if (c && c.join() !== op.e.join()) { op.e = c; previewShape(op); }
      } else {
        const hh = heightAt(px, py, op);
        if (hh !== op.h) { op.h = hh; previewShape(op); }
      }
      return;
    }
    if (stroke) {
      // Zwischenpunkte, damit eine schnelle Bewegung keine Lücken lässt
      const dx = px - stroke.x, dy = py - stroke.y, n = Math.min(64, Math.ceil(Math.hypot(dx, dy) / 3));
      for (let i = 1; i < n; i++) strokeAt(targetAt(stroke.x + dx * i / n, stroke.y + dy * i / n, false));
      stroke.x = px;
      stroke.y = py;
      const tg = targetAt(px, py, false);
      strokeAt(tg);
      showCursor(tg);
      return;
    }
    const dr = drag;
    if (!dr) {
      if (isBlockTool(brush.tool)) {
        const tg = e.pointerType === 'mouse' ? targetAt(px, py, e.altKey) : null;
        showCursor(tg);
        cursor = tg ? 'crosshair' : 'grab';
        return;
      }
      const pk = t ? scene.pick(px, py) : null;
      hover = pk?.type === 'handle' ? pk.id : null;
      cursor = pk?.type === 'handle' ? 'pointer' : pk ? 'move' : 'grab';
      return;
    }
    const snapStep = e.altKey ? 0.01 : 0.05;
    if (dr.type === 'orbit' || dr.type === 'pan') return;
    if (!t) return;
    dr.moved = true;
    if (dr.type === 'part') {
      const p = clone(dr.start);
      movePart(p, delta(e, dr.p0, dr.mirrored), snapStep);
      t.parts[dr.i] = p;
    } else if (dr.type === 'spot') {
      const s = clone(dr.start), d = delta(e, dr.p0, dr.mirrored);
      moveSpot(s, d[0], d[1], snapStep);
      (dr.kind === 'eye' ? t.eyes : t.nose)!.spots[dr.i] = s;
    } else if (dr.type === 'handle') {
      const sel = editor.sel!, d = delta(e, dr.p0, false);
      if (sel.kind === 'part') {
        const p = clone(dr.start as PartJSON);
        dragPartHandle(p, dr.n as NumPart, dr.id, d, env, snapStep);
        t.parts[sel.i] = p;
      } else {
        const s = clone(dr.start as SpotJSON);
        dragSpotHandle(s, dr.n as ReturnType<typeof evalSpot>, dr.id, d, env, snapStep);
        (sel.kind === 'eye' ? t.eyes : t.nose)!.spots[sel.i] = s;
      }
    }
  }

  function up() {
    // Ende eines Drehens mit rechts: eine angefangene Pinselform bleibt, wie sie ist
    if (shapeOp && drag && (drag.type === 'orbit' || drag.type === 'pan')) { drag = null; cursor = 'grab'; return; }
    if (shapeOp?.phase === 'drag') {
      // Quader: erst die Grundfläche, dann die Höhe mit der Maus; Kugel und Linie sind fertig
      if (shapeOp.shape === 'box') { shapeOp.phase = 'height'; previewShape(shapeOp); }
      else commitShape();
      return;
    }
    if (stroke && ctx) { if (endStroke(ctx)) noteBlocks(); }
    stroke = null;
    if (!drag) return;
    const d = drag;
    drag = null;
    cursor = 'grab';
    if ((d.type === 'orbit' || d.type === 'pan') && !d.moved && !d.picked) editor.sel = null;
    else if (d.type !== 'orbit' && d.type !== 'pan' && d.moved) commit();
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    cam.zoom = Math.max(0.3, Math.min(12, cam.zoom * Math.exp(-e.deltaY * 0.0012)));
  }

  /* ---------- Tastatur ---------- */
  function nudge(dx: number, dy: number, big: boolean) {
    const s = editor.sel;
    if (!s || !scene || !t) return;
    const amount = big ? 1 : 0.1, c = [w / 2, h / 2], px = scene.scale * amount;
    const a = scene.onViewPlane(c[0], c[1], cam.target), b = scene.onViewPlane(c[0] + dx * px, c[1] + dy * px, cam.target);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map(v => Math.round(v * 100) / 100) as V3;
    if (s.kind === 'part') movePart(t.parts[s.i], d, 0.05);
    else { const f = s.kind === 'eye' ? t.eyes : t.nose; if (f) moveSpot(f.spots[s.i], d[0], d[1], 0.05); }
    commit();
  }

  function chooseShape(sh: BrushShape) {
    cancelShape();
    if (!blocksOnly) return;
    brush.shape = sh;
    if (!isBlockTool(brush.tool) || brush.tool === 'pick') chooseTool('add');
  }

  function chooseTool(tool: typeof brush.tool) {
    cancelShape();
    if (tool === 'select' && blocksOnly) return;
    // Figuren ändert man über ihre Formen; Blöcke setzen geht nur an Bauwerken
    if (isBlockTool(tool) && !blocksOnly) return;
    setTool(tool);
    if (isBlockTool(tool)) { editor.shapes = false; if (!blocksOnly) editor.tab = 'blocks'; }
    else if (editor.tab === 'blocks') editor.tab = 'parts';
  }

  function key(e: KeyboardEvent) {
    if (!editor.open) return;
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, select, [contenteditable]')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key, lk = k.toLowerCase();
    let done = true;
    if (ctrl && lk === 'z') { if (e.shiftKey) redo(ctx); else undo(ctx); }
    else if (ctrl && lk === 'y') redo(ctx);
    else if (ctrl && lk === 'd' && t) duplicate();
    else if ((k === 'Delete' || k === 'Backspace') && t) remove();
    else if (k === 'Escape') { if (shapeOp) cancelShape(); else if (isBlockTool(brush.tool) && !blocksOnly) chooseTool('select'); else editor.sel = null; }
    else if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown') && t) reorder(k === 'ArrowUp' ? -1 : 1);
    else if (k.startsWith('Arrow') && editor.sel && t) nudge(k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0, e.shiftKey);
    else if (!ctrl && !e.altKey && ['1', '2', '3', '4'].includes(k)) setView((['3d', 'front', 'side', 'top'] as const)[Number(k) - 1]);
    else if (!ctrl && lk === 'f') fit();
    else if (!ctrl && lk === 'b' && !blocksOnly) editor.shapes = !editor.shapes;
    else if (!ctrl && lk === 'v') chooseTool('select');
    else if (!ctrl && lk === 's') chooseTool('add');
    else if (!ctrl && lk === 'm') chooseTool('paint');
    else if (!ctrl && lk === 'e') chooseTool('erase');
    else if (!ctrl && lk === 'i') chooseTool('pick');
    else if (!ctrl && !e.altKey && BRUSH_SHAPES.some(b => b[3].toLowerCase() === lk)) chooseShape(BRUSH_SHAPES.find(b => b[3].toLowerCase() === lk)![0]);
    else if (!ctrl && lk === 'x') brush.mirror = !brush.mirror;
    else if (!ctrl && !e.altKey && (k === ',' || k === '.')) { const id = stepPalette(brush.block, k === '.' ? 1 : -1); if (id) useBlock(id); }
    else if (!ctrl && (k === 'PageUp' || k === 'PageDown') && R && !showShapes) stepLayer(k === 'PageUp' ? 1 : -1);
    else done = false;
    if (done) e.preventDefault();
  }

  /* ---------- Ebenen ---------- */
  const top = $derived(R ? R.H - 1 : 0);
  function setLayer(v: number) { editor.layer = v >= top ? null : Math.max(0, v); }
  function stepLayer(d: number) { setLayer((editor.layer ?? top) + d); }
  $effect(() => { if (editor.layer !== null && R && editor.layer > R.H - 1) untrack(() => { editor.layer = null; }); });

  const VIEWS: [ViewName, string, string][] = [['3d', '3D', '1'], ['front', 'Vorne', '2'], ['side', 'Seite', '3'], ['top', 'Oben', '4']];
  let help = $state(false);
  const toolInfo = $derived(BLOCK_TOOLS.find(x => x[0] === brush.tool));
  const shapeInfo = $derived(BRUSH_SHAPES.find(x => x[0] === brush.shape)!);
  const hint = $derived(
    shapePreview ? `${shapePreview.n.toLocaleString('de-DE')} Blöcke${shapePreview.n > MAX_SHAPE_CELLS ? ' – zu viele, nur ein Teil wird gesetzt' : ''}${shapePreview.h !== null ? ` · Höhe ${shapePreview.h} · Klicken setzt, Esc bricht ab` : ''}`
      : toolInfo && toolInfo[0] !== 'pick' && brush.shape !== 'block' ? `${toolInfo[1]} · ${shapeInfo[1]}: ${shapeInfo[2]}${brush.mirror ? ' · gespiegelt' : ''}`
      : toolInfo ? `${toolInfo[1]}: ${toolInfo[2]}${brush.mirror ? ' · gespiegelt' : ''} · Alt+Klick nimmt einen Block auf · Rechte Maustaste dreht`
      : editor.sel ? 'Ziehen verschiebt · Quadrate ändern die Größe · Umschalt: eine Achse · Alt: fein · Rechte Maustaste dreht'
      : editor.view === '3d' ? 'Teil anklicken zum Bearbeiten · Ziehen oder rechte Maustaste dreht · Rad zoomt' : 'Teil anklicken zum Bearbeiten · Ziehen verschiebt, rechte Maustaste dreht · Rad zoomt');
</script>

<svelte:window onkeydown={key} />

<div class="ed-stage" bind:clientWidth={w} bind:clientHeight={h} style:cursor={cursor}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel}
  onpointerleave={() => { if (!stroke) cursorBlock = null; }} oncontextmenu={e => e.preventDefault()} role="presentation">
  <canvas bind:this={canvas} tabindex="0" aria-label="3D-Ansicht des Editors. Teil oder Block anklicken, Pfeiltasten verschieben das gewählte Teil."></canvas>
  {#if noGL}<p class="ws-nogl">Dieser Browser kann kein WebGL. Die Teile lassen sich rechts über die Felder bearbeiten.</p>{/if}
</div>

<div class="ed-bottom float" style:left="{pad.l}px" style:right="{pad.r}px">
  <div class="ed-row">
    <div class="seg compact" role="radiogroup" aria-label="Ansicht">
      {#each VIEWS as [v, name, kbd] (v)}
        <label title="{name} (Taste {kbd})"><input type="radio" name="ed-view" checked={editor.view === v} onchange={() => setView(v)}><span>{name}</span></label>
      {/each}
    </div>
    {#if !blocksOnly}
      <div class="seg compact" role="radiogroup" aria-label="Darstellung">
        <label title="Glatte Grundformen (Taste B)"><input type="radio" name="ed-show" checked={editor.shapes} onchange={() => (editor.shapes = true)}><span>Formen</span></label>
        <label title="Was gebaut wird (Taste B)"><input type="radio" name="ed-show" checked={!editor.shapes} onchange={() => (editor.shapes = false)}><span>Blöcke</span></label>
      </div>
      {#each t?.options ?? [] as o (o.key)}
        <label class="mini-sel" title={o.label}>
          <span>{o.label}</span>
          <select value={editor.opts[o.key]} onchange={e => (editor.opts = { ...editor.opts, [o.key]: e.currentTarget.value })}>
            {#each o.choices as [v, name] (v)}<option value={v}>{name}</option>{/each}
          </select>
        </label>
      {/each}
      <label class="mini-range" title="Größe der Vorschau: so viele Blöcke je Einheit">
        <span>Größe</span>
        <input type="range" min="0.8" max={t?.maxScale ?? 2.8} step="0.1" bind:value={editor.scale}>
        <output class="mono">{R ? `${R.statueH} hoch` : ''}</output>
      </label>
    {/if}
    {#if R && !showShapes}
      <label class="mini-range" title="Nur bis zu dieser Ebene zeigen und bearbeiten (Bild↑ / Bild↓)">
        <span>Ebenen</span>
        <input type="range" min="0" max={top} step="1" value={editor.layer ?? top} oninput={e => setLayer(+e.currentTarget.value)}>
        <output class="mono">{editor.layer === null ? 'alle' : `bis ${editor.layer + 1}`}</output>
      </label>
    {/if}
    <div class="tools">
      <button type="button" class="btn icon" title="Einpassen (F)" aria-label="Ansicht einpassen" onclick={fit}>⤢</button>
      <button type="button" class="btn icon" title="Tastenkürzel" aria-label="Tastenkürzel" aria-expanded={help} onclick={() => (help = !help)}>?</button>
    </div>
  </div>
  <div class="ed-status">
    {#if error}<span class="bad" role="alert">{error}</span>
    {:else if buildError}<span class="bad" role="alert">{buildError}</span>
    {:else}<span class="muted">{hint}</span>{/if}
    {#if busy}<span class="muted">wird berechnet …</span>{/if}
    {#if R}<span class="mono ws-count">{R.total ? `${R.total.toLocaleString('de-DE')} Blöcke · ${R.W} × ${R.D} × ${R.H}` : '0 Blöcke'}</span>{/if}
  </div>
  {#if help}
    <div class="ws-help float" role="dialog" aria-label="Tastenkürzel">
      <dl>
        {#if !blocksOnly}
          <dt>V</dt><dd>Wählen: Teile ziehen, Quadrate ändern die Größe</dd>
          <dt>Umschalt / Alt + Ziehen</dt><dd>nur eine Achse / fein</dd>
          <dt>Pfeiltasten</dt><dd>gewähltes Teil schubsen (Umschalt: weiter)</dd>
          <dt>Strg + D · Entf</dt><dd>duplizieren · löschen</dd>
          <dt>Alt + ↑ / ↓</dt><dd>Teil in der Liste nach oben / unten</dd>
        {/if}
        <dt>S · M · E · I</dt><dd>Setzen, Malen, Entfernen, Pipette</dd>
        <dt>P · Q · K · L</dt><dd>Einzeln, Quader, Kugel, Linie (Esc bricht ab)</dd>
        <dt>X</dt><dd>Spiegeln ein / aus</dd>
        <dt>Alt + Klick</dt><dd>Block aufnehmen</dd>
        <dt>, · .</dt><dd>voriger / nächster Block der Palette</dd>
        <dt>Bild↑ / Bild↓</dt><dd>Ebenen zeigen (Blöcke)</dd>
        <dt>Strg + Z / Y</dt><dd>rückgängig / wiederholen</dd>
        <dt>1 – 4 · F{blocksOnly ? '' : ' · B'}</dt><dd>Ansichten · einpassen{blocksOnly ? '' : ' · Formen/Blöcke'}</dd>
        <dt>Rechte Maustaste</dt><dd>Ansicht drehen, mit jedem Werkzeug</dd>
        <dt>Mittlere Taste · Umschalt + rechts</dt><dd>Ansicht verschieben</dd>
      </dl>
    </div>
  {/if}
</div>
