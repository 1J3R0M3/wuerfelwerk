<script lang="ts">
  import PixelIcon from './PixelIcon.svelte';
  import { blockInfo, fullId } from '../core/blockinfo';
  import { layerCounts } from '../core/materials';
  import { cellKind, fmtCoord, layerDiff, layerProgress, rowKeys, worldX, worldY, worldZ } from '../core/plan';
  import type { BuildResult } from '../core/types';
  import { fitCanvas, readTheme } from '../render/canvas';
  import { drawPlan, planGeom, planHit } from '../render/plan';
  import { theme } from '../lib/state.svelte';
  import { clearProgress, markRows, plan, savePlan } from '../lib/plan.svelte';
  import { progressKey } from '../lib/vorhaben.svelte';

  interface Props { R: BuildResult; layer: number; animal: string; compass: string }
  let { R, layer = $bindable(), animal, compass }: Props = $props();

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
  const doneSet = $derived(new Set(plan.done[progressKey()] ?? []));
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
  function move(e: PointerEvent) {
    const h = hitAt(e), row = h && 'row' in h ? h.row : null, cell = h && 'x' in h ? h : null;
    if (row !== hoverRow) hoverRow = row;
    if (cell?.x !== hover?.x || cell?.z !== hover?.z) hover = cell;
  }
  function down(e: PointerEvent) {
    const h = hitAt(e);
    if (h && 'row' in h) { if (rowsHas[h.row]) toggleRow(h.row); }
    else hover = h;
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); setLayer(layer + 1); }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); setLayer(layer - 1); }
  }

  const toggleRow = (z: number) => markRows(progressKey(), [keys[layer][z]], !rowsDone[z]);
  function toggleLayer() {
    if (cur.complete) { markRows(progressKey(), keys[layer], false); return; }
    markRows(progressKey(), keys[layer], true);
    // nächste Ebene mit Blöcken
    let next = layer + 1;
    while (next < R.H && !progress[next]?.rows) next++;
    if (next < R.H) setLayer(next);
  }
  function resetProgress() {
    if (confirm('Alle Haken für dieses Tier bzw. Bauwerk entfernen?')) clearProgress(progressKey());
  }


  const layerLabel = (i: number, p: { rows: number; checked: number; complete: boolean }) =>
    `Ebene ${i + 1}: ` + (!p.rows ? 'leer' : p.complete ? 'fertig' : p.checked ? `${p.checked} von ${p.rows} Reihen` : 'offen');
</script>

<article class="card">
  <div class="card-h">
    <h2><PixelIcon name="map" size={26} />Ebenenplan</h2>
    <span class="badge">{compass}</span>
  </div>


  {#if pos}<p class="note">Standort im Spiel: <span class="mono">{pos.map(fmtCoord).join(' ')}</span> · ändern unter „Bauen“</p>{/if}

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
      onkeydown={key} onpointermove={move} onpointerdown={down}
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
