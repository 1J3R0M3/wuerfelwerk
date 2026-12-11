<script lang="ts">
  /* Standort im Spiel: daraus zeigen Ebenenplan, Befehle und Export echte Koordinaten */
  import { fmtCoord, parsePos, worldX, worldY, worldZ } from '../core/plan';
  import { plan, savePlan } from '../lib/plan.svelte';

  const pos = $derived(plan.pos);
  const fmtPos = (p: readonly number[]) => p.map(fmtCoord).join(' ');
  let posText = $state(plan.pos ? plan.pos.join(' ') : '');
  const posBad = $derived(posText.trim() !== '' && !parsePos(posText));
  function typePos(text: string) {
    posText = text;
    const p = parsePos(text);
    if (p) plan.pos = p;
    else if (!text.trim()) plan.pos = null;
    savePlan();
  }
  function clearPos() {
    posText = '';
    plan.pos = null;
    savePlan();
  }
</script>

<details class="coords">
  <summary>Koordinaten im Spiel <span class="muted">{pos ? `· Standort ${fmtPos(pos)}` : '· aus'}</span></summary>
  <p class="note">Stell dich dorthin, wo du auch die Befehle eingeben oder die Schematic einfügen würdest, drück F3 und trag die drei
    Zahlen aus der Zeile „Block:“ ein. Der Ebenenplan zeigt dann am Rand X und Z wie im Spiel und zu jeder Ebene ihr Y.</p>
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
