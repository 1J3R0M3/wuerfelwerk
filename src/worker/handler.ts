/*
 * Rechenkern des Web Workers: baut das Raster aus Vorlage bzw. Bauwerk und Einstellungen.
 * Ohne Bezug auf den Worker selbst, damit er sich in Node testen lässt.
 */

import { BUILTIN, EYES } from '../core/animals';
import { compileTemplate } from '../core/template/compile';
import type { TemplateJSON } from '../core/template/format';
import { validateTemplate } from '../core/template/validate';
import type { AnimalDef, BuildResult, BuildSettings, MeshDef, StructureDef, Subject } from '../core/types';
import { buildStatue } from '../core/voxelize';

/**
 * Was gebaut wird. Funktionen lassen sich nicht an den Worker schicken, deshalb geht bei Vorlagen das JSON hinüber
 * bei Bauwerken das Raster und bei 3D-Modellen die Dreiecke. Jede Fassung hat einen eigenen Schlüssel; der Worker merkt sich die letzten,
 * danach reicht der Schlüssel allein.
 */
export type SubjectSpec =
  | { kind: 'builtin'; id: string }
  | { kind: 'template'; key: string; source: TemplateJSON }
  | { kind: 'structure'; key: string; structure: Omit<StructureDef, 'bytes'> }
  | { kind: 'mesh'; key: string; mesh: Omit<MeshDef, 'bytes'> }
  | { kind: 'cached'; key: string };

export interface BuildRequest {
  n: number;
  subject: SubjectSpec;
  settings: BuildSettings;
  /** Einstellungen für die Katze, falls das Bauwerk scheitert */
  fallback: BuildSettings;
}

export type BuildReply =
  | { n: number; R: BuildResult; error: string | null }
  /** Der Worker kennt den Schlüssel nicht (mehr): bitte mit vollem Inhalt erneut senden */
  | { n: number; missing: string };

const EYE_COLORS = EYES.map(e => e[0]);
/** So viele Vorlagen und Bauwerke hält der Worker vor */
const KEEP = 6;

export function createHandler() {
  const cache = new Map<string, Subject>();

  function remember(key: string, def: Subject) {
    cache.delete(key);
    cache.set(key, def);
    while (cache.size > KEEP) cache.delete(cache.keys().next().value!);
    return def;
  }

  function resolve(spec: SubjectSpec): Subject | null {
    switch (spec.kind) {
      case 'builtin': return BUILTIN[spec.id] ?? null;
      case 'cached': {
        const def = cache.get(spec.key);
        return def ? remember(spec.key, def) : null;
      }
      case 'template': {
        // Die Seite hat die Vorlage schon geprüft und probeweise gebaut; hier nur noch übersetzen
        const v = validateTemplate(spec.source, EYE_COLORS);
        if (!v.ok) throw new Error(v.errors.join('\n'));
        const def: AnimalDef = compileTemplate(v.template, false);
        return remember(spec.key, def);
      }
      case 'structure':
        return remember(spec.key, { ...spec.structure, bytes: new Uint8Array(0) });
      case 'mesh':
        return remember(spec.key, { ...spec.mesh, bytes: new Uint8Array(0) });
    }
  }

  return function handle(req: BuildRequest): BuildReply {
    let def: Subject | null;
    try {
      def = resolve(req.subject);
    } catch (e) {
      return { n: req.n, R: buildStatue(BUILTIN.cat, req.fallback), error: e instanceof Error ? e.message : String(e) };
    }
    if (!def) {
      if (req.subject.kind === 'cached') return { n: req.n, missing: req.subject.key };
      return { n: req.n, R: buildStatue(BUILTIN.cat, req.fallback), error: 'Unbekanntes Tier' };
    }
    try {
      return { n: req.n, R: buildStatue(def, req.settings), error: null };
    } catch (e) {
      return { n: req.n, R: buildStatue(BUILTIN.cat, req.fallback), error: e instanceof Error ? e.message : String(e) };
    }
  };
}
