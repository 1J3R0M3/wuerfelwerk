<script lang="ts">
  /*
   * Eigenschaften des gewählten Teils. Oben das Wichtigste (Körperteil, Form, Lage, Größe),
   * unter „Details“ alles für Fortgeschrittene: Abflachung, Bedingungen, Ausnahmen.
   */
  import {
    SHAPES, ZONES, changeShape, evalPart, freeId, partCenter, usedZones, zoneName, type ShapeKind,
  } from '../../core/editor/doc';
  import type { Env } from '../../core/template/expr';
  import type { Num, PartJSON, Vec } from '../../core/template/format';
  import { commit, editor } from '../../lib/editor.svelte';
  import NumField from './NumField.svelte';

  let { i, env }: { i: number; env: Env } = $props();

  const t = $derived(editor.doc!);
  const p = $derived(t.parts[i]);
  const n = $derived(p ? evalPart(p, env) : null);
  const AX = ['x', 'y', 'z'] as const;

  function set(fn: (p: PartJSON) => void) {
    fn(t.parts[i]);
    commit();
  }
  const setVec = (v: Vec, k: number) => (x: Num) => set(() => { v[k] = x; });

  /* Körperteil (Zone): bekannte, schon benutzte eigene, oder eine neue */
  const zoneOptions = $derived.by(() => {
    const known = new Set(ZONES.map(z => z[0]));
    return [...ZONES, ...usedZones(t).filter(z => !known.has(z)).map(z => [z, zoneName(t, z)] as [string, string])];
  });
  let newZone = $state(false), zoneText = $state('');
  function pickZone(v: string) {
    if (v === '+') { newZone = true; zoneText = ''; return; }
    set(q => { q.zone = v; });
  }
  function addZone() {
    const label = zoneText.trim().slice(0, 30);
    if (!label) { newZone = false; return; }
    const id = freeId(label, z => zoneOptions.some(o => o[0] === z)).replace(/-/g, '_');
    set(q => {
      q.zone = id;
      t.zoneLabels = { ...t.zoneLabels, [id]: label };
    });
    newZone = false;
  }

  function shape(k: ShapeKind) {
    if (k === p.shape) return;
    t.parts[i] = changeShape(p, k, n);
    commit();
  }

  /* Röhren: Punkte anhängen und entfernen */
  function addPoint() {
    if (p.shape !== 'tube' || n?.shape !== 'tube') return;
    const a = n.pts[n.pts.length - 2] ?? n.pts[0], b = n.pts[n.pts.length - 1];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, s = Math.min(1.2, L) / L;
    set(q => { if (q.shape === 'tube') q.points.push(b.map((v, k) => Math.round((v + d[k] * s) * 100) / 100) as Vec); });
  }

  /* Bedingungen: bei welchen Werten jeder Option das Teil gilt */
  const allows = (key: string, v: string) => {
    const w = p.when?.[key];
    return w === undefined || (Array.isArray(w) ? w.includes(v) : w === v);
  };
  function toggleWhen(key: string, v: string, on: boolean) {
    const o = t.options.find(o => o.key === key)!;
    const cur = o.choices.map(c => c[0]).filter(c => c === v ? on : allows(key, c));
    if (!cur.length) return; // mindestens ein Wert muss bleiben
    set(q => {
      const w = { ...q.when };
      if (cur.length === o.choices.length) delete w[key];
      else w[key] = cur.length === 1 ? cur[0] : cur;
      q.when = Object.keys(w).length ? w : undefined;
    });
  }

  const otherIds = $derived([...new Set(t.parts.filter((q, j) => j !== i && q.id).map(q => q.id!))]);
  function toggleUnless(id: string, on: boolean) {
    set(q => {
      const u = new Set(q.unless ?? []);
      if (on) u.add(id); else u.delete(id);
      q.unless = u.size ? [...u] : undefined;
    });
  }
  function setId(v: string) {
    const id = v.trim();
    if (id && !/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(id)) return;
    set(q => { q.id = id || undefined; });
  }

  const c = $derived(n ? partCenter(n) : null);
</script>

{#if p}
  <div class="insp">
    <div class="insp-row">
      <label class="field grow">
        <span class="lbl">Körperteil</span>
        {#if newZone}
          <span class="inline">
            <!-- svelte-ignore a11y_autofocus -->
            <input autofocus placeholder="z. B. Flügel" bind:value={zoneText} onkeydown={e => { if (e.key === 'Enter') addZone(); if (e.key === 'Escape') newZone = false; }}>
            <button type="button" class="btn small" onclick={addZone}>OK</button>
          </span>
        {:else}
          <select value={p.zone} onchange={e => pickZone(e.currentTarget.value)}>
            {#each zoneOptions as [z, name] (z)}<option value={z}>{name}</option>{/each}
            <option value="+">Eigener Körperteil …</option>
          </select>
        {/if}
      </label>
      <label class="check" title="Links und rechts gleich, z. B. Beine und Ohren. Beschrieben wird die rechte Seite (x größer 0).">
        <input type="checkbox" checked={!!p.mirror} onchange={e => set(q => { q.mirror = e.currentTarget.checked || undefined; })}> Gespiegelt
      </label>
    </div>

    <div class="seg shape-seg" role="radiogroup" aria-label="Form">
      {#each SHAPES as s (s.kind)}
        <label title={s.hint}>
          <input type="radio" name="shape-{i}" checked={p.shape === s.kind} onchange={() => shape(s.kind)}>
          <span><i class="sh sh-{s.kind}"></i>{s.label}</span>
        </label>
      {/each}
    </div>

    {#if p.shape === 'ellipsoid' || p.shape === 'superellipsoid'}
      <div class="lbl">Mitte</div>
      <div class="nf3">{#each AX as a, k (a)}<NumField label={a} value={p.center[k]} {env} onset={setVec(p.center, k)} />{/each}</div>
      <div class="lbl">Radius</div>
      <div class="nf3">{#each AX as a, k (a)}<NumField label={a} value={p.radius[k]} {env} min={0.05} onset={setVec(p.radius, k)} />{/each}</div>
      {#if p.shape === 'superellipsoid'}
        <div class="nf1"><NumField label="Kantigkeit" title="2 = rund wie eine Kugel, 3 bis 4 = Klotz mit runden Ecken, 8 = fast ein Quader"
          value={p.power} {env} min={1} onset={v => set(q => { if (q.shape === 'superellipsoid') q.power = v; })} /></div>
      {/if}
    {:else if p.shape === 'tube'}
      <div class="lbl">Punkte <span class="muted">von Anfang bis Ende</span></div>
      <div class="pts">
        {#each p.points as q, j (j)}
          <div class="pt">
            <span class="pt-n mono">{j + 1}</span>
            <div class="nf3">{#each AX as a, k (a)}<NumField label={a} value={q[k]} {env} onset={setVec(q, k)} />{/each}</div>
            <button type="button" class="btn icon tiny" aria-label="Punkt {j + 1} entfernen" title="Punkt entfernen"
              disabled={p.points.length <= 2} onclick={() => set(r => { if (r.shape === 'tube') r.points.splice(j, 1); })}>×</button>
          </div>
        {/each}
      </div>
      <div class="insp-row">
        <button type="button" class="btn small" onclick={addPoint} disabled={p.points.length >= 32}>Punkt anhängen</button>
        <div class="nf1 grow"><NumField label="Dicke (Radius)" value={p.radius} {env} min={0.05} onset={v => set(q => { if (q.shape === 'tube') q.radius = v; })} /></div>
      </div>
    {:else if p.shape === 'pyramid'}
      <div class="lbl">Grundfläche (Mitte)</div>
      <div class="nf3">{#each AX as a, k (a)}<NumField label={a} value={p.base[k]} {env} onset={setVec(p.base, k)} />{/each}</div>
      <div class="nf3">
        <NumField label="Höhe" value={p.height} {env} min={0.05} onset={v => set(q => { if (q.shape === 'pyramid') q.height = v; })} />
        <NumField label="½ Breite" value={p.halfWidth} {env} min={0.05} onset={v => set(q => { if (q.shape === 'pyramid') q.halfWidth = v; })} />
        <NumField label="½ Tiefe" value={p.halfDepth} {env} min={0.05} onset={v => set(q => { if (q.shape === 'pyramid') q.halfDepth = v; })} />
      </div>
    {/if}

    <details class="more">
      <summary>Details</summary>
      <div class="more-body">
        {#if p.shape === 'ellipsoid'}
          <div class="nf1"><NumField label="Unterseite" title="1 = rund, kleiner = breiter und flacher am Boden, damit die Figur gut steht"
            value={p.flatBottom ?? 1} {env} min={0.05} onset={v => set(q => { if (q.shape === 'ellipsoid') q.flatBottom = v === 1 ? undefined : v; })} /></div>
        {:else if p.shape === 'pyramid'}
          <div class="nf3">
            <NumField label="Neigung" title="Spitze nach außen (x) kippen" value={p.tilt ?? 0} {env} onset={v => set(q => { if (q.shape === 'pyramid') q.tilt = v || undefined; })} />
            <NumField label="Spitze" title="Zusätzliche Breite, damit die Spitze nicht verschwindet" value={p.pad ?? 0} {env} min={0} onset={v => set(q => { if (q.shape === 'pyramid') q.pad = v || undefined; })} />
          </div>
        {/if}

        {#if t.options.length}
          <div class="lbl">Nur bei</div>
          {#each t.options as o (o.key)}
            <div class="when">
              <span class="when-l">{o.label}</span>
              {#each o.choices as [v, name] (v)}
                <label class="check small"><input type="checkbox" checked={allows(o.key, v)} onchange={e => toggleWhen(o.key, v, e.currentTarget.checked)}> {name}</label>
              {/each}
            </div>
          {/each}
        {/if}

        <label class="field">
          <span class="lbl">Name für Ausnahmen</span>
          <input class="mono" placeholder="z. B. rumpf" value={p.id ?? ''} onchange={e => setId(e.currentTarget.value)}>
        </label>
        {#if otherIds.length}
          <div class="lbl">Nicht dort, wo diese Teile sind</div>
          <div class="when">
            {#each otherIds as id (id)}
              <label class="check small"><input type="checkbox" checked={p.unless?.includes(id) ?? false} onchange={e => toggleUnless(id, e.currentTarget.checked)}> <span class="mono">{id}</span></label>
            {/each}
          </div>
        {/if}
        {#if p.subzones?.length}
          <p class="hint">{p.subzones.length} Unterzone{p.subzones.length > 1 ? 'n' : ''} (z. B. Hufe unten am Bein), änderbar im Quelltext.</p>
        {/if}
        {#if c}<p class="hint mono">Mitte bei {c.map(v => Math.round(v * 100) / 100).join(' · ')}</p>{/if}
      </div>
    </details>
  </div>
{/if}
