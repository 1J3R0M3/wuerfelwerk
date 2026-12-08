/*
 * Baut das Raster im Web Worker. Während gerechnet wird, bleibt das alte Ergebnis sichtbar.
 * Kommen beim Ziehen an einem Regler viele Änderungen, rechnet der Worker immer nur die neueste der wartenden.
 * Ohne Worker (alter Browser, Tests) wird direkt auf der Seite gerechnet.
 */

import { BUILTIN } from '../core/animals';
import { buildInput, defaultSettings } from '../core/settings';
import type { BuildResult, BuildSettings, Subject } from '../core/types';
import { buildStatue } from '../core/voxelize';
import type { BuildReply, BuildRequest, SubjectSpec } from '../worker/handler';

/** Ergebnis mit der Figur und den Einstellungen, aus denen es entstand */
export interface Built { R: BuildResult; error: string | null; def: Subject; st: BuildSettings }

const fallbackSettings = () => buildInput(defaultSettings(BUILTIN.cat));
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

/** Direkt bauen. Scheitert eine fremde Vorlage, gibt es die Katze und eine Meldung. */
export function buildNow(def: Subject, st: BuildSettings): Built {
  try {
    return { R: buildStatue(def, st), error: null, def, st };
  } catch (e) {
    return { R: buildStatue(BUILTIN.cat, fallbackSettings()), error: message(e), def, st };
  }
}

/* Jede Fassung einer Vorlage bzw. jedes Bauwerk bekommt einen Schlüssel. Eine neu geladene Fassung ist ein neues Objekt. */
const keys = new WeakMap<Subject, string>();
let nextKey = 0;
function keyOf(def: Subject) {
  let k = keys.get(def);
  if (!k) keys.set(def, k = `${def.id}#${++nextKey}`);
  return k;
}

interface Job { n: number; def: Subject; st: BuildSettings }

export class Builder {
  built = $state.raw<Built>() as Built;
  /** true, solange der Worker an einer neueren Fassung rechnet */
  busy = $state(false);

  #worker: Worker | null = null;
  /** Schlüssel, deren Inhalt der Worker schon bekommen hat */
  #sent = new Set<string>();
  #running: Job | null = null;
  #waiting: Job | null = null;
  #n = 0;
  #last = '';

  /** Das erste Ergebnis wird sofort gerechnet, damit die Seite gleich etwas zeigt */
  constructor(def: Subject, st: BuildSettings) {
    this.built = buildNow(def, st);
    this.#last = keyOf(def) + JSON.stringify(st);
    try {
      this.#worker = new Worker(new URL('../worker/build.worker.ts', import.meta.url), { type: 'module' });
      this.#worker.onmessage = (e: MessageEvent<BuildReply>) => this.#reply(e.data);
      this.#worker.onerror = e => { e.preventDefault(); this.#fail(); };
      this.#worker.onmessageerror = () => this.#fail();
    } catch {
      this.#worker = null;
    }
  }

  get usesWorker() { return !!this.#worker; }

  request(def: Subject, st: BuildSettings) {
    const key = keyOf(def) + JSON.stringify(st);
    if (key === this.#last) return;
    this.#last = key;
    if (!this.#worker) {
      this.built = buildNow(def, st);
      return;
    }
    this.#waiting = { n: ++this.#n, def, st };
    this.busy = true;
    this.#pump();
  }

  #spec(def: Subject): SubjectSpec {
    if (def.kind === 'animal' && def.builtin) return { kind: 'builtin', id: def.id };
    const key = keyOf(def);
    if (this.#sent.has(key)) return { kind: 'cached', key };
    this.#sent.add(key);
    if (def.kind === 'animal') return { kind: 'template', key, source: def.source };
    if (def.kind === 'mesh') {
      const { bytes: _bytes, ...mesh } = def;
      return { kind: 'mesh', key, mesh };
    }
    const { bytes: _bytes, ...structure } = def;
    return { kind: 'structure', key, structure };
  }

  #pump() {
    if (this.#running || !this.#waiting || !this.#worker) return;
    const job = this.#running = this.#waiting;
    this.#waiting = null;
    const req: BuildRequest = { n: job.n, subject: this.#spec(job.def), settings: job.st, fallback: fallbackSettings() };
    this.#worker.postMessage(req);
  }

  #reply(r: BuildReply) {
    const job = this.#running;
    this.#running = null;
    if ('missing' in r) {
      // Der Worker hat das Bauwerk vergessen: mit vollem Inhalt noch einmal
      this.#sent.delete(r.missing);
      if (job && !this.#waiting) this.#waiting = job;
    } else {
      if (job) this.built = { R: r.R, error: r.error, def: job.def, st: job.st };
    }
    this.busy = !!this.#waiting;
    this.#pump();
  }

  /** Worker defekt: ab jetzt direkt auf der Seite rechnen */
  #fail() {
    this.#worker?.terminate();
    this.#worker = null;
    const job = this.#waiting ?? this.#running;
    this.#running = this.#waiting = null;
    this.busy = false;
    if (job) this.built = buildNow(job.def, job.st);
  }

  destroy() {
    this.#worker?.terminate();
    this.#worker = null;
  }
}
