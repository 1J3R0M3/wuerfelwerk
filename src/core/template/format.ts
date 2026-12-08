/*
 * Das Vorlagenformat (JSON). Eine Vorlage beschreibt ein Tier vollständig:
 * Einstellmöglichkeiten, Rechenwerte, Körperteile aus Grundformen, Augen, Nase und Fellvarianten.
 * Ausführliche Beschreibung: docs/VORLAGEN.md
 */

import type { ColorName } from '../blocks';

export const FORMAT = 'wuerfelwerk-vorlage';
/** Alter Name aus der Zeit als „Tierstatue“: solche Dateien laden weiter und bekommen beim Laden den neuen Namen */
export const LEGACY_FORMATS = ['tierstatue-vorlage'] as const;
export const FORMAT_VERSION = 1;

/** Zahl oder Formel wie "1.75*hs" */
export type Num = number | string;
export type Vec = [Num, Num, Num];

/** Bedingung: alle genannten Optionen müssen passen, z. B. {"pose": "sit"} oder {"horns": ["short", "long"]} */
export type When = Record<string, string | string[]>;

export interface OptionJSON {
  key: string;
  label: string;
  choices: [value: string, label: string][];
  default: string;
  hint?: string;
}

export interface VarBlockJSON {
  when?: When;
  set: Record<string, Num>;
}

/** Bereich für Unterzonen: Minimum zählt dazu, Maximum nicht */
export type WhereKey = 'xMin' | 'xMax' | 'absXMin' | 'absXMax' | 'yMin' | 'yMax' | 'zMin' | 'zMax';
export interface SubzoneJSON { zone: string; where: Partial<Record<WhereKey, Num>> }

interface PartCommon {
  /** Name, auf den andere Teile mit "unless" verweisen können */
  id?: string;
  /** Körperzone: bestimmt Farbe und Namen in „Blöcke selbst wählen“ */
  zone: string;
  when?: When;
  /** links und rechts gespiegelt (nutzt |x|) */
  mirror?: boolean;
  /** Teil gilt nicht, wo eines dieser Teile liegt */
  unless?: string[];
  /** andere Zone in einem Teilbereich, z. B. Hufe unten am Bein */
  subzones?: SubzoneJSON[];
}

export interface EllipsoidJSON extends PartCommon {
  shape: 'ellipsoid';
  center: Vec;
  radius: Vec;
  /** abgeflachte Unterseite: 1 = rund, kleiner = breiter am Boden */
  flatBottom?: Num;
}
export interface SuperellipsoidJSON extends PartCommon {
  shape: 'superellipsoid';
  center: Vec;
  radius: Vec;
  /** 2 = Ellipsoid, größer = kantiger */
  power: Num;
}
export interface TubeJSON extends PartCommon {
  shape: 'tube';
  points: Vec[];
  radius: Num;
}
export interface PyramidJSON extends PartCommon {
  shape: 'pyramid';
  /** Mitte der Grundfläche */
  base: Vec;
  height: Num;
  halfWidth: Num;
  halfDepth: Num;
  /** Verschiebung der Spitze nach außen (x) */
  tilt?: Num;
  /** zusätzliche Breite, damit dünne Spitzen nicht verschwinden */
  pad?: Num;
}
export type PartJSON = EllipsoidJSON | SuperellipsoidJSON | TubeJSON | PyramidJSON;

export interface SpotJSON { x: Num; y: Num; rx: Num; ry: Num; mirror?: boolean }
export interface FeatureJSON {
  /** nur auf diesen Zonen wird gemalt */
  on: string[];
  spots: SpotJSON[];
}

export interface CoatJSON {
  name: string;
  fur: ColorName;
  stripe?: ColorName;
  patches?: [ColorName, number, number][];
  patchScale?: number;
  patchSkip?: string[];
  nose: ColorName;
  earInner?: ColorName;
  map?: Record<string, ColorName>;
}

export interface TemplateJSON {
  format: typeof FORMAT;
  version: typeof FORMAT_VERSION;
  id: string;
  /** „Katze“ */
  name: string;
  /** Wortanfang der Überschrift, z. B. „Katzen“ für „Katzenstatue“. Standard: name */
  title?: string;
  author?: string;
  license?: string;
  description?: string;
  /** größter Wert des Reglers „Größe“ (Standard 2,8). Kleine Tiere dürfen größer werden. */
  maxScale?: number;
  options: OptionJSON[];
  defaults: { coat: string; eyes: ColorName };
  vars?: VarBlockJSON[];
  parts: PartJSON[];
  eyes?: FeatureJSON;
  nose?: FeatureJSON;
  coats: Record<string, CoatJSON>;
  zoneLabels?: Record<string, string>;
}
