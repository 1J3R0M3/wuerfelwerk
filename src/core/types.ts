import type { ColorName, Family } from './blocks';

/** Körperzonen. Sie bestimmen Farbe und Namen in „Blöcke selbst wählen“. */
export type Zone =
  | 'body' | 'haunch' | 'head' | 'neck' | 'face' | 'leg' | 'tail' | 'chest' | 'muzzle' | 'paw'
  | 'ear' | 'eye' | 'pupil' | 'nose' | 'horn' | 'hoof' | 'udder' | 'tailTip';

export interface Hit { zone: Zone; t?: number }

/** Augen- oder Nasenfleck in der Vorderansicht */
export interface Spot { x: number; y: number; rx: number; ry: number }

/** Ein Modell in Modelleinheiten: Figur schaut nach -z (Norden), y zeigt nach oben */
export interface Model {
  test(x: number, y: number, z: number): Hit | null;
  hs: number;
  headCy: number;
  tailLen: number;
  yMax: number;
  eyes: Spot[];
  eyeZones: Zone[];
  noses: Spot[];
  noseZones: Zone[];
}

/** Fell-Variante: map legt Farben für einzelne Zonen fest, patches verteilt Flecken, stripe zeichnet Tigerstreifen */
export interface Coat {
  de: string;
  fur: ColorName;
  stripe?: ColorName;
  /** [Farbe, Rauschen von, Rauschen bis] */
  patches?: [ColorName, number, number][];
  patchScale?: number;
  patchSkip?: Zone[];
  nose: ColorName;
  earInner?: ColorName;
  map: Partial<Record<Zone, ColorName>>;
}

export type Option<T extends string = string> = [value: T, label: string];

export type Facing = 'N' | 'E' | 'S' | 'W';
export type Base = 'round' | 'flat' | 'wide';
export type Horns = 'none' | 'short' | 'long';

/** Zusätzliche Einstellungen, die nur manche Tiere haben */
export type ExtraKey = 'base' | 'horns';
export interface ExtraGroup { key: ExtraKey; label: string; options: Option[]; hint?: string }

export interface AnimalDefaults { pose: string; tail: string; coat: string; eyes: ColorName }

export interface AnimalDef {
  id: string;
  /** „Katze“ – für Sätze wie „Katze schaut nach Norden“ */
  de: string;
  /** Wortanfang der Überschrift: „Katzen“ + „statue“ */
  h1: string;
  poses: Option[];
  tails: Option[];
  coats: Record<string, Coat>;
  defaults: AnimalDefaults;
  extras: ExtraGroup[];
  /** Abweichende Namen von Körperteilen, z. B. Nase → Nüstern */
  zoneLabels?: Partial<Record<Zone, string>>;
  make(st: BuildSettings, step: number): Model;
}

/** Was das Tier sich merkt, wenn man zu einem anderen wechselt */
export interface AnimalMemory { pose: string; tail: string; coat: string; eyes: ColorName; swaps: Record<string, string> }

export interface Settings {
  animal: string;
  pose: string;
  tail: string;
  coat: string;
  eyes: ColorName;
  scale: number;
  family: Family;
  head: number;
  facing: Facing;
  hollow: boolean;
  base: Base;
  horns: Horns;
  pedestal: boolean;
  pedShape: 'rect' | 'round';
  pedSize: 'auto' | 'custom';
  pedMargin: number;
  pedW: number;
  pedD: number;
  pedH: number;
  pedMat: string;
  seed: number;
  slash: boolean;
  cut: boolean;
  world: boolean;
  per: Record<string, AnimalMemory>;
  /** Körperteil-Name → Block-ID */
  swaps: Record<string, string>;
}

/** Nur die Einstellungen, die das Bauwerk selbst verändern */
export type BuildSettings = Omit<Settings, 'slash' | 'cut' | 'world' | 'per'>;

export interface PlacedBlock { x: number; y: number; z: number; p: number }

export interface BuildResult {
  /** Breite (Ost–West), Höhe, Tiefe (Nord–Süd) */
  W: number;
  H: number;
  D: number;
  /** Palettenindex je Feld, Index = (y * D + z) * W + x, 0 = leer */
  grid: Uint16Array;
  pal: (string | null)[];
  blocks: PlacedBlock[];
  counts: Record<string, number>;
  total: number;
  statueH: number;
  pedH: number;
  ped: { w: number; d: number; adjusted: boolean } | null;
  /** Körperteile: [Name, häufigster Standard-Block], nach Größe sortiert */
  roles: [label: string, defaultId: string][];
}
