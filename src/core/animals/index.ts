import type { ColorName } from '../blocks';
import type { AnimalDef, Option } from '../types';
import { cat } from './cat';
import { cow } from './cow';

/** Alle Tiere, die das Tool kennt. Neue Tiere hier eintragen. */
export const ANIMALS: Record<string, AnimalDef> = { cat, cow };

export const ANIMAL_OPTIONS: Option[] = Object.values(ANIMALS).map(a => [a.id, a.de]);

export const EYES: Option<ColorName>[] = [['lime', 'Grün'], ['yellow', 'Gelb'], ['light_blue', 'Blau'], ['orange', 'Bernstein'], ['black', 'Schwarz']];
