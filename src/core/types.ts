import type { ColorName, Family } from './blocks';
import type { TemplateJSON } from './template/format';
import type { Imported } from './import/common';
import type { MeshFormat, MeshGroup, MeshUp } from './mesh/parse';

/**
 * Körperzone. Bekannte Zonen (body, head, face, leg, tail, …) haben feste deutsche Namen und Sonderregeln
 * für Streifen; Vorlagen dürfen aber auch eigene Zonen erfinden.
 * eye, pupil und nose werden vom Programm gemalt.
 */
export type Zone = string;

export interface Hit { zone: Zone; t?: number }

/** Augen- oder Nasenfleck in der Vorderansicht */
export interface Spot { x: number; y: number; rx: number; ry: number }

/** Ein Modell in Modelleinheiten: Figur schaut nach -z (Norden), y zeigt nach oben */
export interface Model {
  test(x: number, y: number, z: number): Hit | null;
  hs: number;
  headCy: number;
  tailLen: number;
  /** Ausdehnung aller Formen, damit nur dieser Bereich abgetastet wird */
  bounds: { x: number; yMax: number; zMin: number; zMax: number };
  eyes: Spot[];
  eyeZones: Zone[];
  noses: Spot[];
  noseZones: Zone[];
}

/** Fell-Variante: map legt Farben für einzelne Zonen fest, patches verteilt Flecken, stripe zeichnet Tigerstreifen */
export interface Coat {
  name: string;
  fur: ColorName;
  stripe?: ColorName;
  /** [Farbe, Rauschen von, Rauschen bis] */
  patches?: [ColorName, number, number][];
  patchScale?: number;
  patchSkip?: Zone[];
  nose: ColorName;
  earInner?: ColorName;
  map: Record<Zone, ColorName>;
}

export type Option<T extends string = string> = [value: T, label: string];

export type Facing = 'N' | 'E' | 'S' | 'W';

/** Einstellmöglichkeit eines Tiers, z. B. Haltung oder Hörner */
export interface OptionDef { key: string; label: string; choices: Option[]; default: string; hint?: string }

export interface AnimalDefaults { opts: Record<string, string>; coat: string; eyes: ColorName }

/** Ein fertig übersetztes Tier, bereit zum Bauen */
export interface AnimalDef {
  kind: 'animal';
  id: string;
  /** „Katze“ – für Sätze wie „Katze schaut nach Norden“ */
  name: string;
  /** Wortanfang der Überschrift: „Katzen“ + „statue“ */
  title: string;
  author?: string;
  description?: string;
  license?: string;
  /** mitgeliefert (true) oder vom Nutzer geladen */
  builtin: boolean;
  options: OptionDef[];
  /** größter Wert des Reglers „Größe“ */
  maxScale: number;
  coats: Record<string, Coat>;
  defaults: AnimalDefaults;
  /** Abweichende Namen von Körperteilen, z. B. Nase → Nüstern */
  zoneLabels: Record<Zone, string>;
  make(st: BuildSettings, step: number): Model;
  /** die Vorlage, aus der das Tier entstand */
  source: TemplateJSON;
}

/** Teil der Figur je Feld eines Rasters: Index in names plus 1, 0 = keiner */
export interface PartMap { names: string[]; data: Uint8Array }

/** Woraus ein Bauwerk entstand, wenn es aus einer Figur gespeichert wurde */
export interface StructureOrigin { figure: string; name: string }

/** Ein Bauwerk mit festen Blöcken: importiert (.schem, .litematic, .nbt, .vox), selbst gebaut oder aus einer Figur gespeichert */
export interface StructureDef extends Imported {
  kind: 'structure';
  id: string;
  fileName: string;
  /** Originaldatei, damit der Import im Browser gespeichert werden kann */
  bytes: Uint8Array;
  /** aus einer Figur: Teil je Feld (gleiche Lage wie data), für den Tausch „nach Teilen“ */
  parts?: PartMap;
  origin?: StructureOrigin;
}

/** Ein 3D-Modell aus Dreiecken (.stl, .obj, .3mf, ZIP), das in jeder Größe in Blöcke umgerechnet wird */
export interface MeshDef {
  kind: 'mesh';
  id: string;
  name: string;
  fileName: string;
  format: MeshFormat;
  /** je Dreieck neun Zahlen: x, y, z der drei Ecken, in Einheiten der Datei */
  positions: Float32Array;
  triCount: number;
  /** Teile oder Farben, jedes mit eigenem Block */
  groups: MeshGroup[];
  /** Gruppe je Dreieck, fehlt bei nur einer */
  tri?: Uint16Array;
  /** übliche Achse nach oben für das Format; Startwert der Option „Oben ist“ */
  up: MeshUp;
  warnings: string[];
  /** Originaldatei, damit das Modell im Browser gespeichert werden kann */
  bytes: Uint8Array;
}

/** Was gebaut wird: ein Tier aus einer Vorlage, ein importiertes Bauwerk oder ein 3D-Modell */
export type Subject = AnimalDef | StructureDef | MeshDef;

/** Figur: besteht aus Formen bzw. Dreiecken und lässt sich in jeder Größe in Blöcke umrechnen */
export type FigureDef = AnimalDef | MeshDef;

/** Was das Tier sich merkt, wenn man zu einem anderen wechselt */
export interface AnimalMemory {
  opts: Record<string, string>; coat: string; eyes: ColorName; swaps: Record<string, string>;
  swapBy?: SwapBy; partSwaps?: Record<string, string>;
}

/** Materialien tauschen je Blockart oder, bei Bauwerken aus Figuren, je Teil */
export type SwapBy = 'block' | 'part';

export interface Settings {
  animal: string;
  /** Optionen der Vorlage, z. B. {pose: 'sit', tail: 'wrap'} */
  opts: Record<string, string>;
  coat: string;
  eyes: ColorName;
  scale: number;
  /** Höhe von 3D-Modellen in Blöcken */
  meshH: number;
  /** Breite und Länge der Figur als Faktor zur Größe (1 = wie in der Vorlage) */
  width: number;
  length: number;
  family: Family;
  head: number;
  facing: Facing;
  hollow: boolean;
  pedestal: boolean;
  pedShape: 'rect' | 'round';
  pedSize: 'auto' | 'custom';
  pedMargin: number;
  pedW: number;
  pedD: number;
  /** Lage der Figur auf einer Grundfläche in eigenen Maßen: Blöcke nach Osten bzw. Süden, 0 = mittig */
  pedX: number;
  pedZ: number;
  pedH: number;
  pedMat: string;
  seed: number;
  slash: boolean;
  cut: boolean;
  world: boolean;
  per: Record<string, AnimalMemory>;
  /** Körperteil-Name → Block-ID */
  swaps: Record<string, string>;
  /** Bauwerke aus Figuren: Tausch je Blockart oder je Teil */
  swapBy: SwapBy;
  /** Teil → Block-ID, gilt bei swapBy = 'part' */
  partSwaps: Record<string, string>;
}

/** Nur die Einstellungen, die das Bauwerk selbst verändern */
export type BuildSettings = Omit<Settings, 'slash' | 'cut' | 'world' | 'per'>;

export interface BuildResult {
  /** Breite (Ost–West), Höhe, Tiefe (Nord–Süd) */
  W: number;
  H: number;
  D: number;
  /** Palettenindex je Feld, Index = (y * D + z) * W + x, 0 = leer */
  grid: Uint16Array;
  pal: (string | null)[];
  counts: Record<string, number>;
  total: number;
  statueH: number;
  /** Breite (quer) und Länge (vorne–hinten) der Figur ohne Sockel, vor der Drehung */
  statueW: number;
  statueL: number;
  pedH: number;
  /**
   * Grundfläche in Blöcken (Ost–West, Nord–Süd). Bei eigenen Maßen außerdem die tatsächliche Lage der Figur darauf (x, z)
   * und wie weit sie sich verschieben lässt (room), beides in Blöcken nach Osten bzw. Süden.
   */
  ped: { w: number; d: number; adjusted: boolean; x?: number; z?: number; room?: { x: [number, number]; z: [number, number] } } | null;
  /** Gitterposition der Modellzelle (0, 0, 0), damit die Werkstatt Formen über die Blöcke legen kann */
  origin: [x: number, y: number, z: number];
  /** Körperteile: [Name, häufigster Standard-Block], nach Größe sortiert */
  roles: [label: string, defaultId: string][];
  /** Teil je Feld, nur wenn beim Bauen verlangt (BuildOptions.parts) */
  parts?: PartMap;
}
