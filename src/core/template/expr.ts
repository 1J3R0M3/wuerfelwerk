/*
 * Kleine, sichere Formelsprache für Vorlagen: Zahlen, Namen, + - * /, Klammern und ein paar Funktionen.
 * Es wird nie JavaScript aus einer Vorlage ausgeführt.
 *
 *   "1.75*hs"   "headCy + 1.5*hs"   "max(0.4*hs, step*0.55)"
 */

export type Env = Record<string, number>;
export type Compiled = (env: Env) => number;

const FUNCS: Record<string, { n: [number, number]; f: (...a: number[]) => number }> = {
  min: { n: [1, 8], f: Math.min },
  max: { n: [1, 8], f: Math.max },
  abs: { n: [1, 1], f: Math.abs },
  sqrt: { n: [1, 1], f: Math.sqrt },
  floor: { n: [1, 1], f: Math.floor },
  ceil: { n: [1, 1], f: Math.ceil },
  round: { n: [1, 1], f: Math.round },
};

export class ExprError extends Error {}

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [], re = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([-+*/(),]))/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new ExprError(`Unerwartetes Zeichen „${src.slice(pos).trim()[0]}“`);
    if (m[1] !== undefined) out.push({ t: 'num', v: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] });
    else out.push({ t: 'op', v: m[3] });
    pos = re.lastIndex;
  }
  return out;
}

/** Übersetzt eine Formel in eine Funktion. Wirft ExprError bei Syntaxfehlern. */
export function compileExpr(src: string): Compiled {
  if (src.length > 300) throw new ExprError('Formel ist zu lang (höchstens 300 Zeichen)');
  const toks = tokenize(src);
  let i = 0, depth = 0;
  const peek = () => toks[i];
  const isOp = (v: string) => peek()?.t === 'op' && peek().v === v;
  const expect = (v: string) => { if (!isOp(v)) throw new ExprError(`„${v}“ erwartet`); i++; };

  function expr(): Compiled {
    if (++depth > 40) throw new ExprError('Formel ist zu tief verschachtelt');
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[i++].v, l = a, r = term();
      a = op === '+' ? e => l(e) + r(e) : e => l(e) - r(e);
    }
    depth--;
    return a;
  }
  function term(): Compiled {
    let a = unary();
    while (isOp('*') || isOp('/')) {
      const op = toks[i++].v, l = a, r = unary();
      a = op === '*' ? e => l(e) * r(e) : e => l(e) / r(e);
    }
    return a;
  }
  function unary(): Compiled {
    if (isOp('-')) { i++; const a = unary(); return e => -a(e); }
    if (isOp('+')) { i++; return unary(); }
    return primary();
  }
  function primary(): Compiled {
    const t = toks[i++];
    if (!t) throw new ExprError('Formel endet zu früh');
    if (t.t === 'num') { const v = t.v; return () => v; }
    if (t.t === 'id') {
      const name = t.v;
      if (isOp('(')) {
        const fn = FUNCS[name];
        if (!fn) throw new ExprError(`Unbekannte Funktion „${name}“`);
        i++;
        const args: Compiled[] = [];
        if (!isOp(')')) { args.push(expr()); while (isOp(',')) { i++; args.push(expr()); } }
        expect(')');
        if (args.length < fn.n[0] || args.length > fn.n[1]) throw new ExprError(`Falsche Anzahl Werte für ${name}()`);
        return e => fn.f(...args.map(a => a(e)));
      }
      return e => {
        const v = e[name];
        if (v === undefined) throw new ExprError(`Unbekannter Wert „${name}“`);
        return v;
      };
    }
    if (t.v === '(') { const a = expr(); expect(')'); return a; }
    throw new ExprError(`Unerwartetes „${t.v}“`);
  }

  if (!toks.length) throw new ExprError('Leere Formel');
  const f = expr();
  if (i < toks.length) throw new ExprError(`Unerwartetes „${String(toks[i].v)}“`);
  return f;
}

/** Zahl oder Formel → Funktion */
export function compileNum(v: number | string): Compiled {
  if (typeof v === 'number') return () => v;
  return compileExpr(v);
}
