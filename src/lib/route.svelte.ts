/*
 * Unterseiten über die Adresse: #/figuren, #/bauwerke und #/bauen sind die drei Reiter (#/ öffnet den zuletzt
 * gewählten), #/bauen/ansicht die Bauansicht im Vollbild, #/editor der Editor für die Figur im Entwurf, #/editor/<id> der Block-Editor für ein Bauwerk.
 * So schließt „Zurück“ im Browser den Editor, ein Neuladen bleibt auf der Seite, und Links lassen sich teilen.
 * Hash statt echter Pfade: läuft ohne Server-Einstellung in jedem Unterordner des Webspace.
 */

import { untrack } from 'svelte';
import { close, editor, openNew, openSubject, resume } from './editor.svelte';
import { chooseBauwerk, settings } from './state.svelte';
import { chooseFigure } from './figures.svelte';
import { library } from './templates.svelte';
import { TABS, type TabId } from './tabs';
import { ui } from './ui.svelte';

/** tab fehlt bei #/: dann bleibt der zuletzt gewählte Reiter */
export type Page = { name: 'plan'; tab?: TabId; full?: boolean } | { name: 'editor'; subject: string | null };

export const PLAN_HREF = '#/';
export const EDITOR_HREF = '#/editor';

export function parse(hash: string): Page {
  const m = /^#\/editor(?:\/(.+))?$/.exec(hash);
  if (m) return { name: 'editor', subject: m[1] ? decodeURIComponent(m[1]) : null };
  if (hash === FULL_HREF) return { name: 'plan', tab: 'bauen', full: true };
  const t = /^#\/([a-z]+)$/.exec(hash)?.[1];
  return TABS.some(x => x.id === t) ? { name: 'plan', tab: t as TabId } : { name: 'plan' };
}

export const tabHref = (t: TabId) => `#/${t}`;
export const FULL_HREF = '#/bauen/ansicht';

export function href(p: Page): string {
  if (p.name === 'plan') return p.full ? FULL_HREF : p.tab ? tabHref(p.tab) : PLAN_HREF;
  return p.subject ? `${EDITOR_HREF}/${encodeURIComponent(p.subject)}` : EDITOR_HREF;
}

/** Was gerade zu sehen ist: der Editor nur, wenn es auch etwas zu bearbeiten gibt */
export function currentPage(): Page {
  if (!editor.open) return ui.full && ui.tab === 'bauen' ? { name: 'plan', tab: 'bauen', full: true } : { name: 'plan', tab: ui.tab };
  if (editor.subject) return Object.hasOwn(library.all, editor.subject) ? { name: 'editor', subject: editor.subject } : { name: 'plan' };
  return editor.doc ? { name: 'editor', subject: null } : { name: 'plan' };
}

/** Adresse auf den Zustand anwenden (Link angeklickt, Zurück/Vor, Neuladen) */
function apply(p: Page) {
  if (p.name === 'plan') {
    if (editor.open) close();
    if (p.tab) ui.tab = p.tab;
    ui.full = !!p.full;
  } else if (p.subject) {
    const d = Object.hasOwn(library.all, p.subject) ? library.all[p.subject] : null;
    if (d?.kind !== 'structure') {
      // Bauwerk gibt es hier nicht (gelöscht, Link von einem anderen Rechner) oder es ist eine Figur (frühere Links
      // auf den Block-Editor von Tieren und 3D-Modellen): dann die Figur wählen
      if (d) chooseFigure(d.id);
      if (editor.open) close();
      history.replaceState(null, '', PLAN_HREF);
    } else if (!editor.open || editor.subject !== p.subject) {
      // Der Block-Editor baut mit den Einstellungen fürs Bauen: dort muss dasselbe Bauwerk gewählt sein
      if (settings.animal !== p.subject) chooseBauwerk(p.subject);
      openSubject(p.subject);
    }
  } else if (!editor.open || editor.subject) {
    if (editor.doc) resume();
    else openNew();
  }
}

/** Zeigen zwei Adressen dasselbe? #/ ist der gerade gewählte Reiter. */
function same(a: string, b: string) {
  const pa = parse(a), pb = parse(b);
  if (pa.name === 'editor' || pb.name === 'editor') return pa.name === pb.name && href(pa) === href(pb);
  return (pa.tab ?? ui.tab) === (pb.tab ?? ui.tab) && !!pa.full === !!pb.full;
}

/* Die Bauansicht bekommt einen eigenen Eintrag in der Chronik: „Zurück“ schließt sie */
let fullPushed = false;

/*
 * Wurde der Editor aus dem Bauplan heraus geöffnet, liegt der Bauplan in der Browser-Chronik direkt davor.
 * Schließen geht dann einen Schritt zurück, statt einen neuen Eintrag anzulegen: Zurück führt so nicht wieder in den Editor.
 */
let cameFromPlan = false;

/** Zustand in die Adresse schreiben; in einem $effect aufrufen */
export function syncUrl() {
  const p = currentPage();
  const want = href(p);
  untrack(() => {
    const now = location.hash;
    if (same(now, want)) return;
    const wasEditor = parse(now).name === 'editor';
    // Reiterwechsel ersetzen die Adresse nur, damit „Zurück“ nicht durch jeden Reiter einzeln führt
    if (p.name === 'plan' && !wasEditor) {
      const before = parse(now), wasFull = before.name === 'plan' && !!before.full;
      if (p.full && !wasFull) { history.pushState(null, '', want); fullPushed = true; }
      else if (!p.full && wasFull && fullPushed) { fullPushed = false; history.back(); }
      else history.replaceState(null, '', want);
      return;
    }
    if (p.name === 'editor' && !wasEditor) {
      history.pushState(null, '', want);
      cameFromPlan = true;
    } else if (p.name === 'editor') history.replaceState(null, '', want);
    else if (cameFromPlan) {
      cameFromPlan = false;
      history.back();
    } else history.pushState(null, '', want);
  });
}

/** Beim Start die Adresse anwenden und danach auf Zurück/Vor und Links hören. Gibt eine Aufräumfunktion zurück. */
export function startRouting(): () => void {
  apply(parse(location.hash));
  const onHash = () => {
    cameFromPlan = false;
    fullPushed = false;
    apply(parse(location.hash));
  };
  addEventListener('hashchange', onHash);
  addEventListener('popstate', onHash);
  return () => {
    removeEventListener('hashchange', onHash);
    removeEventListener('popstate', onHash);
  };
}
