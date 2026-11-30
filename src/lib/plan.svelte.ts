/* Zustand des Ebenenplans: Standort im Spiel, Ansicht, abgehakte Reihen. Eigener Speicher, „Alles zurücksetzen“ lässt ihn stehen. */

import { parsePos, type Pos } from '../core/plan';

const KEY = 'tierstatue-plan-v1';
/** Höchstzahl gemerkter Reihen je Tier bzw. Bauwerk; älteste fallen zuerst heraus */
const MAX_ROWS = 4000;

interface PlanState {
  pos: Pos | null;
  /** gleiche Blöcke wie darunter abblenden */
  changes: boolean;
  /** Tier- bzw. Bauwerk-ID → abgehakte Reihenschlüssel, in der Reihenfolge des Abhakens */
  done: Record<string, string[]>;
}

function load(): PlanState {
  const s: PlanState = { pos: null, changes: false, done: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.pos)) s.pos = parsePos(raw.pos.join(' '));
    s.changes = raw.changes === true;
    if (raw.done && typeof raw.done === 'object')
      for (const [id, list] of Object.entries(raw.done))
        if (Array.isArray(list)) s.done[id] = list.filter((k): k is string => typeof k === 'string').slice(-MAX_ROWS);
  } catch { /* nichts gespeichert oder kaputt */ }
  return s;
}

export const plan = $state(load());

export function savePlan() {
  try { localStorage.setItem(KEY, JSON.stringify($state.snapshot(plan))); } catch { /* privates Fenster o. Ä. */ }
}

/** Reihen abhaken (on = true) oder Haken entfernen */
export function markRows(subject: string, keys: string[], on: boolean) {
  const wanted = new Set(keys.filter(Boolean));
  const list = (plan.done[subject] ?? []).filter(k => !wanted.has(k));
  if (on) list.push(...wanted);
  if (list.length) plan.done[subject] = list.slice(-MAX_ROWS);
  else delete plan.done[subject];
}

export function clearProgress(subject: string) {
  delete plan.done[subject];
}
