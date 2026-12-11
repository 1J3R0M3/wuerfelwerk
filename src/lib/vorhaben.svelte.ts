/*
 * Bauvorhaben: ein Bauwerk mit den Einstellungen fürs Bauen (Drehung, Grundfläche, Hohlbau, Materialien),
 * dem Standort im Spiel und einem eigenen Baufortschritt. So kann man dasselbe Bauwerk mehrmals bauen
 * (z. B. zwei Katzen an verschiedenen Orten) oder zu einem halb fertigen Bau zurückkehren.
 *
 * Gespeichert in wuerfelwerk-vorhaben-v1 (klein, nur Einstellungen). Die Haken liegen wie bisher in tierstatue-plan-v1,
 * unter der id des Vorhabens statt der des Bauwerks.
 */

import { parsePos, type Pos } from '../core/plan';
import { sanitizeBuild } from '../core/settings';
import type { Settings } from '../core/types';
import { plan } from './plan.svelte';
import { chooseBauwerk, settings } from './state.svelte';
import { library } from './templates.svelte';

const KEY = 'wuerfelwerk-vorhaben-v1';

/** Was ein Vorhaben von den Einstellungen fürs Bauen übernimmt */
const FIELDS = ['facing', 'hollow', 'pedestal', 'pedShape', 'pedSize', 'pedMargin', 'pedW', 'pedD', 'pedX', 'pedZ', 'pedH', 'pedMat',
  'swaps', 'swapBy', 'partSwaps'] as const;
type BuildPart = Pick<Settings, typeof FIELDS[number]>;

export interface Vorhaben { id: string; name: string; bauwerk: string; st: BuildPart; pos: Pos | null; created: number }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function pick(s: Settings): BuildPart {
  const snap = $state.snapshot(s) as Settings;
  return Object.fromEntries(FIELDS.map(k => [k, snap[k]])) as unknown as BuildPart;
}

function load(): { list: Vorhaben[]; active: string | null } {
  const out = { list: [] as Vorhaben[], active: null as string | null };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!isObj(raw) || !Array.isArray(raw.list)) return out;
    for (const v of raw.list) {
      if (!isObj(v) || typeof v.id !== 'string' || typeof v.bauwerk !== 'string' || typeof v.name !== 'string') continue;
      // Einstellungen prüfen wie alle anderen auch
      const st = pick(sanitizeBuild({ ...(isObj(v.st) ? v.st : {}), animal: v.bauwerk }, library.all));
      const pos = Array.isArray(v.pos) ? parsePos(v.pos.join(' ')) : null;
      out.list.push({ id: v.id, name: v.name.slice(0, 60), bauwerk: v.bauwerk, st, pos, created: typeof v.created === 'number' ? v.created : 0 });
    }
    if (typeof raw.active === 'string' && out.list.some(v => v.id === raw.active)) out.active = raw.active;
  } catch { /* nichts gespeichert oder kaputt */ }
  return out;
}

export const vorhaben = $state(load());

export function saveVorhaben() {
  try { localStorage.setItem(KEY, JSON.stringify($state.snapshot(vorhaben))); } catch { /* voll oder privates Fenster */ }
}

export const activeVorhaben = (): Vorhaben | null =>
  vorhaben.list.find(v => v.id === vorhaben.active && v.bauwerk === settings.animal) ?? null;

/** Unter welcher id die Haken gezählt werden: beim offenen Vorhaben seine, sonst die des Bauwerks */
export const progressKey = (): string => activeVorhaben()?.id ?? settings.animal;

/** Aktuellen Stand als neues Vorhaben speichern; der bisherige Fortschritt des Bauwerks zieht mit um */
export function saveAsVorhaben(name: string) {
  const bau = settings.animal;
  if (!bau) return;
  const id = 'vorhaben-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const from = progressKey();
  vorhaben.list.push({ id, name: name.trim().slice(0, 60) || 'Bauvorhaben', bauwerk: bau, st: pick(settings), pos: plan.pos ? [...plan.pos] : null, created: Date.now() });
  if (plan.done[from]?.length) plan.done[id] = [...plan.done[from]];
  if (plan.layers[from] !== undefined) plan.layers[id] = plan.layers[from];
  if (from === bau) { delete plan.done[bau]; delete plan.layers[bau]; }
  vorhaben.active = id;
}

/** Vorhaben öffnen: Bauwerk wählen und seine Einstellungen und seinen Standort übernehmen */
export function openVorhaben(id: string) {
  const v = vorhaben.list.find(x => x.id === id);
  if (!v || library.all[v.bauwerk]?.kind !== 'structure') return;
  chooseBauwerk(v.bauwerk);
  Object.assign(settings, $state.snapshot(v.st));
  plan.pos = v.pos ? [...v.pos] : null;
  vorhaben.active = id;
}

export function closeVorhaben() {
  vorhaben.active = null;
}

export function renameVorhaben(id: string, name: string) {
  const v = vorhaben.list.find(x => x.id === id), clean = name.trim().slice(0, 60);
  if (v && clean) v.name = clean;
}

export function removeVorhaben(id: string) {
  vorhaben.list = vorhaben.list.filter(v => v.id !== id);
  delete plan.done[id];
  delete plan.layers[id];
  if (vorhaben.active === id) vorhaben.active = null;
}

/** Änderungen beim Bauen gehen ins offene Vorhaben; in einem $effect aufrufen */
export function syncActive() {
  // anderes Bauwerk gewählt: das Vorhaben ist zu, sonst bekäme es dessen Einstellungen
  const open = vorhaben.list.find(x => x.id === vorhaben.active);
  if (open && open.bauwerk !== settings.animal) { vorhaben.active = null; return; }
  const v = activeVorhaben();
  const st = pick(settings), pos = plan.pos ? [...plan.pos] as Pos : null;
  if (!v) return;
  if (JSON.stringify(v.st) !== JSON.stringify(st)) v.st = st;
  if (JSON.stringify(v.pos) !== JSON.stringify(pos)) v.pos = pos;
}
