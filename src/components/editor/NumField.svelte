<script lang="ts">
  /*
   * Zahlenfeld der Werkstatt. Nimmt Zahlen (auch mit Komma) oder Formeln wie „1.5*hs“.
   * Pfeiltasten ändern um 0,1 (mit Umschalt 1, mit Alt 0,01). Bei Formeln steht der ausgerechnete Wert daneben.
   */
  import { num, shiftNum } from '../../core/editor/doc';
  import { compileExpr, type Env } from '../../core/template/expr';
  import type { Num } from '../../core/template/format';

  interface Props {
    label: string;
    value: Num;
    env: Env;
    onset: (v: Num) => void;
    title?: string;
    /** kleinster erlaubter Wert, z. B. für Radien */
    min?: number;
  }
  let { label, value, env, onset, title, min }: Props = $props();

  let text = $state(''), focused = $state(false), bad = $state(false);
  $effect(() => {
    const v = value;
    if (!focused) { text = String(v); bad = false; }
  });

  const shown = $derived(typeof value === 'string' ? num(value, env) : null);

  function parse(s: string): Num | null {
    const t = s.trim().replace(/^(-?\d*),(\d+)$/, '$1.$2');
    if (!t) return null;
    if (/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) return Number(t);
    try { compileExpr(t); return t; } catch { return null; }
  }

  function apply() {
    const v = parse(text);
    if (v === null || (typeof v === 'number' && min !== undefined && v < min)) { bad = true; return; }
    bad = false;
    if (v !== value) onset(v);
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'Enter') { apply(); (e.currentTarget as HTMLInputElement).select(); }
    else if (e.key === 'Escape') { text = String(value); bad = false; (e.currentTarget as HTMLInputElement).blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const step = e.shiftKey ? 1 : e.altKey ? 0.01 : 0.1, d = e.key === 'ArrowUp' ? step : -step;
      let v = shiftNum(value, d, e.altKey ? 0.01 : 0.05);
      if (min !== undefined && num(v, env) < min) return;
      onset(v);
      text = String(v);
    }
  }
  const fmt = (v: number | null) => v === null || !Number.isFinite(v) ? 'Fehler' : String(Math.round(v * 100) / 100).replace('.', ',');
</script>

<label class="nf" class:formula={typeof value === 'string'} {title}>
  <span class="nf-l">{label}</span>
  <input class="mono" spellcheck="false" autocomplete="off" bind:value={text} aria-invalid={bad}
    onfocus={() => (focused = true)} onblur={() => { focused = false; apply(); }} onkeydown={key}>
  {#if shown !== null}<span class="nf-v" title="ausgerechneter Wert">= {fmt(shown)}</span>{/if}
</label>
