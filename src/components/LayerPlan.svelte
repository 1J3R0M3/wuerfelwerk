<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { blockInfo, fullId } from '../core/blockinfo';
  import { layerCounts } from '../core/materials';
  import { cellKind, fmtCoord, layerDiff, layerProgress, parsePos, rowKeys, worldX, worldY, worldZ } from '../core/plan';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { drawPlan, planGeom, planHit } from '../render/plan';
  import { settings, theme } from '../lib/state.svelte';
  import { clearProgress, markRows, plan, savePlan } from '../lib/plan.svelte';
  import { applyTool, beginStroke, brush, endStroke, type BrushCtx } from '../lib/brush.svelte';

  interface Props { R: BuildResult; ctx: BrushCtx | null; layer: number; animal: string; compass: string }
  let { R, ctx, layer = $bindable(), animal, compass }: Props = $props();

  let canvas: HTMLCanvasElement;
  let boxW = $state(0);
  let hover = $state<{ x: number; z: number } | null>(null);
  let hoverRow = $state<number | null>(null);

  const pos = $derived(plan.pos);
  const g = $derived(planGeom(R, boxW - 12, pos));
  const chips = $derived(layerCounts(R, layer));
  const n = $derived(chips.reduce((a, c) => a + c[1], 0));
  const diff = $derived(layerDiff(R, layer));

  // Abhaken: Schlüssel je Reihe, Stand je Ebene
  const keys = $derived(rowKeys(R));
  const doneSet = $derived(new Set(plan.done[settings.animal] ?? []));
  const progress = $derived(keys.map(k => layerProgress(k, doneSet)));
  const cur = $derived(progress[layer] ?? { rows: 0, checked: 0, complete: true });
  const total = $derived(progress.filter(p => p.rows).length);
  const finished = $derived(progress.filter(p => p.rows && p.complete).length);
  const rowsHas = $derived((keys[layer] ?? []).map(Boolean));
  const rowsDone = $derived((keys[layer] ?? []).map(k => !!k && doneSet.has(k)));

  const KIND = ['', 'wie darunter', 'neu', 'ohne Block darunter'];
  const info = $derived.by(() => {
    if (!hover || hover.x >= R.W || hover.z >= R.D) return null;
    const v = R.grid[(layer * R.D + hover.z) * R.W + hover.x];
    return { ...hover, id: v ? R.pal[v] : null, kind: layer > 0 ? KIND[cellKind(R, layer, hover.x, hover.z)] : '' };
  });

  $effect(() => savePlan());

  $effect(() => {
    void theme.tick;
    if (!boxW || !canvas) return;
    drawPlan(fitCanvas(canvas, g.w, g.h), R, layer, g,
      { hover, hoverRow, pos, changes: plan.changes, rows: rowsHas, done: rowsDone }, readTheme());
  });

  const setLayer = (v: number) => { layer = Math.max(0, Math.min(R.H - 1, v)); };

  function hitAt(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return planHit(R, g, e.clientX - r.left, e.clientY - r.top);
  }
  // Pinsel im Plan: Klicken oder Ziehen über Felder der aktuellen Ebene
  let painting: { tool: 'add' | 'paint' | 'erase' | 'pick'; last: { x: number; z: number } | null } | null = null;
  const PLAN_HINT = { add: 'Setzen füllt leere Felder', paint: 'Malen ersetzt Blöcke', erase: 'Entfernen leert Felder', pick: 'Pipette nimmt einen Block auf' };
  /** Felder zwischen der letzten und der neuen Zeigerposition gehören mit zum Strich, auch bei schneller Maus */
  function paintAt(cell: { x: number; z: number } | null) {
    if (!painting || !ctx || !cell) return;
    const a = painting.last ?? cell;
    if (painting.last && a.x === cell.x && a.z === cell.z) return;
    const n = Math.max(Math.abs(cell.x - a.x), Math.abs(cell.z - a.z), 1);
    for (let t = painting.last ? 1 : 0; t <= n; t++)
      applyTool(ctx, [Math.round(a.x + (cell.x - a.x) * t / n), layer, Math.round(a.z + (cell.z - a.z) * t / n)], painting.tool);
    painting.last = cell;
  }
  function move(e: PointerEvent) {
    const h = hitAt(e), row = h && 'row' in h ? h.row : null, cell = h && 'x' in h ? h : null;
    if (row !== hoverRow) hoverRow = row;
    if (cell?.x !== hover?.x || cell?.z !== hover?.z) hover = cell;
    paintAt(cell);
  }
  function down(e: PointerEvent) {
    const h = hitAt(e);
    if (h && 'row' in h) { if (rowsHas[h.row]) toggleRow(h.row); }
    else {
      hover = h;
      if (h && brush.on && ctx && e.button === 0) {
        const tool = e.altKey ? 'pick' : brush.tool;
        if (tool === 'pick') { applyTool(ctx, [h.x, layer, h.z], 'pick'); return; }
        canvas.setPointerCapture(e.pointerId);
        beginStroke(ctx);
        painting = { tool, last: null };
        paintAt(h);
      }
    }
  }
  function up() {
    if (painting && ctx) endStroke(ctx);
    painting = null;
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); setLayer(layer + 1); }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); setLayer(layer - 1); }
  }

  const toggleRow = (z: number) => markRows(settings.animal, [keys[layer][z]], !rowsDone[z]);
  function toggleLayer() {
    if (cur.complete) { markRows(settings.animal, keys[layer], false); return; }
    markRows(settings.animal, keys[layer], true);
    // nächste Ebene mit Blöcken
    let next = layer + 1;
    while (next < R.H && !progress[next]?.rows) next++;
    if (next < R.H) setLayer(next);
  }
  function resetProgress() {
    if (confirm('Alle Haken für dieses Tier bzw. Bauwerk entfernen?')) clearProgress(settings.animal);
  }

  // Standort im Spiel
  const fmtPos = (p: readonly number[]) => p.map(fmtCoord).join(' ');
  let posText = $state(plan.pos ? plan.pos.join(' ') : '');
  const posBad = $derived(posText.trim() !== '' && !parsePos(posText));
  function typePos(text: string) {
    posText = text;
    const p = parsePos(text);
    if (p) plan.pos = p;
    else if (!text.trim()) plan.pos = null;
  }
  function clearPos() { posText = ''; plan.pos = null; }

  const layerLabel = (i: number, p: { rows: number; checked: number; complete: boolean }) =>
    `Ebene ${i + 1}: ` + (!p.rows ? 'leer' : p.complete ? 'fertig' : p.checked ? `${p.checked} von ${p.rows} Reihen` : 'offen');
</script>

<article class="card">
  <div class="card-h">
    <h2><PixelIcon name="map" size={26} />Ebenenplan</h2>
    <span class="badge">{compass}</span>
  </div>

  <details class="coords">
    <summary>Koordinaten im Spiel <span class="muted">{pos ? `· Standort ${fmtPos(pos)}` : '· aus'}</span></summary>
    <p class="note">Stell dich dorthin, wo du auch die Befehle eingeben oder die Schematic einfügen würdest, drück F3 und trag die drei
      Zahlen aus der Zeile „Block:“ ein. Der Plan zeigt dann am Rand X und Z wie im Spiel und zu jeder Ebene ihr Y.</p>
    <div class="coords-row">
      <input type="text" spellcheck="false" autocomplete="off" placeholder="z. B. 120 64 -38" aria-label="Standort X Y Z"
        aria-invalid={posBad} value={posText} oninput={e => typePos(e.currentTarget.value)}>
      <button type="button" class="btn" onclick={clearPos} disabled={!pos && !posText}>Löschen</button>
    </div>
    <p class="coords-msg" aria-live="polite">
      {#if posBad}Bitte genau drei ganze Zahlen eingeben: X Y Z.
      {:else if pos}Nordwest-Ecke von Ebene 1: X <b>{fmtCoord(worldX(pos, 0))}</b> · Y <b>{fmtCoord(worldY(pos, 0))}</b> · Z <b>{fmtCoord(worldZ(pos, 0))}</b>, also ein Block östlich und südlich von dir.
      {/if}
    </p>
  </details>

  <div class="layer-title">
    <strong>Ebene {layer + 1} von {R.H}{#if cur.rows && cur.complete}<span class="tick" aria-label="fertig"> ✓</span>{/if}</strong>
    {#if pos}<span class="ycoord">Y {fmtCoord(worldY(pos, layer))}</span>{/if}
    <span class="muted">{n} Blöcke · {layer < R.pedH ? 'Sockel' : animal}{#if !pos} · Höhe ~{layer}{/if}</span>
  </div>
  <div class="layer-nav">
    <button type="button" class="btn icon" aria-label="Eine Ebene tiefer" onclick={() => setLayer(layer - 1)}>▼</button>
    <input type="range" min="0" max={R.H - 1} step="1" aria-label="Ebene wählen" value={layer} oninput={e => setLayer(+e.currentTarget.value)}>
    <button type="button" class="btn icon" aria-label="Eine Ebene höher" onclick={() => setLayer(layer + 1)}>▲</button>
  </div>
  <div class="layer-strip" role="group" aria-label="Fortschritt je Ebene, von unten nach oben">
    {#each progress as p, i (i)}
      <button type="button" class:cur={i === layer} class:done={p.rows && p.complete} class:empty={!p.rows}
        style:--part={p.rows && !p.complete ? p.checked / p.rows : 0} title={layerLabel(i, p)} aria-label={layerLabel(i, p)}
        aria-current={i === layer ? 'step' : undefined} onclick={() => setLayer(i)}></button>
    {/each}
  </div>
  <div class="progress-row">
    <button type="button" class="btn" class:primary={!cur.complete} onclick={toggleLayer} disabled={!cur.rows}>
      {cur.rows && cur.complete ? 'Haken entfernen' : 'Ebene fertig ▲'}
    </button>
    <span class="muted">{finished} von {total} Ebenen fertig{cur.rows && !cur.complete ? ` · hier ${cur.checked} von ${cur.rows} Reihen` : ''}</span>
    {#if progress.some(p => p.checked)}<button type="button" class="linkish" onclick={resetProgress}>Haken löschen</button>{/if}
  </div>

  <div class="planbox" bind:clientWidth={boxW}>
    <canvas bind:this={canvas} tabindex="0" class:rowhot={hoverRow != null && rowsHas[hoverRow]}
      aria-label="Draufsicht der aktuellen Ebene, Norden oben. Pfeiltasten hoch und runter wechseln die Ebene."
      class:brushing={brush.on && !!ctx}
      onkeydown={key} onpointermove={move} onpointerdown={down} onpointerup={up} onpointercancel={up}
      onpointerleave={e => { hoverRow = null; if (e.pointerType === 'mouse') hover = null; }}></canvas>
  </div>
  <div class="legend">
    {#if layer > 0}<span><i class="lg lg-out"></i>Umriss der Ebene darunter</span>{/if}
    {#if diff.floating && layer > 0}<span><i class="lg lg-float"></i>{diff.floating} ohne Block darunter</span>{/if}
    <label class="check"><input type="checkbox" bind:checked={plan.changes} disabled={layer === 0}>
      Gleiche Blöcke wie darunter abblenden{#if layer > 0}&nbsp;({diff.same}){/if}</label>
  </div>
  <p class="info">
    {#if info}
      {#if pos}
        X <b>{fmtCoord(worldX(pos, info.x))}</b> · Y <b>{fmtCoord(worldY(pos, layer))}</b> · Z <b>{fmtCoord(worldZ(pos, info.z))}</b> ·
      {:else}
        Spalte <b>{info.x + 1}</b> · Reihe <b>{info.z + 1}</b> ·
      {/if}
      {#if info.id}<b>{blockInfo(info.id).de}</b> <span class="mono">{fullId(info.id)}</span>{#if info.kind} · {info.kind}{/if}{:else}leer{/if}
    {:else if brush.on && ctx}
      Pinsel: {PLAN_HINT[brush.tool]}. Klicken oder Ziehen über die Felder dieser Ebene, Alt+Klick nimmt einen Block auf.
    {:else if pos}
      Schau im Spiel auf einen Block: F3 zeigt rechts unter „Targeted Block“ seine Koordinaten. Tippe hier auf ein Feld zum Vergleichen.
    {:else}
      Tippe auf ein Feld, um den Block zu sehen, oder auf ein Kästchen links, um die Reihe abzuhaken.
    {/if}
  </p>
  <ul class="chips" aria-label="Blöcke in dieser Ebene">
    {#each chips as [id, c] (id)}
      <li><i class="sw" style:background={blockInfo(id).hex}></i>{blockInfo(id).de} <b>{c}</b></li>
    {/each}
  </ul>
</article>
