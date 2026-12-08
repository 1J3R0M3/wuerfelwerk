import { describe, expect, it } from 'vitest';
import { isBlock } from '../src/core/blocks';
import {
  addToList, cleanPalette, DEFAULT_PALETTE, MAX_PALETTE, moveInList, removeFromList, stepInList, toggleInList,
} from '../src/core/palette';

describe('Palette', () => {
  it('Startpalette besteht aus bekannten Blöcken', () => {
    expect(DEFAULT_PALETTE.length).toBe(16);
    expect(DEFAULT_PALETTE.every(isBlock)).toBe(true);
  });

  it('gespeicherte Palette wird geprüft', () => {
    expect(cleanPalette(null)).toBeNull();
    expect(cleanPalette('stone')).toBeNull();
    expect(cleanPalette(['stone_bricks', 'stone_bricks', 42, 'Böse ID', 'oak_stairs[facing=north]'])).toEqual(['stone_bricks', 'oak_stairs[facing=north]']);
    expect(cleanPalette(Array.from({ length: 100 }, (_, i) => `b${i}`))).toHaveLength(MAX_PALETTE);
    expect(cleanPalette([])).toEqual([]);
  });

  it('anhängen, entfernen, umschalten', () => {
    expect(addToList(['a'], ['b', 'a', 'c'])).toEqual(['a', 'b', 'c']);
    expect(addToList(['a'], ['X Y'])).toEqual(['a']);
    expect(removeFromList(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
    const full = Array.from({ length: MAX_PALETTE }, (_, i) => `b${i}`);
    expect(addToList(full, ['neu'])).toEqual(full);
  });

  it('verschieben und einfügen an einer Stelle', () => {
    const l = ['a', 'b', 'c', 'd'];
    expect(moveInList(l, 'a', 3)).toEqual(['b', 'c', 'a', 'd']); // vor „d“ fallen lassen
    expect(moveInList(l, 'd', 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveInList(l, 'b', 4)).toEqual(['a', 'c', 'd', 'b']); // ans Ende
    expect(moveInList(l, 'b', 1)).toEqual(l);
    expect(moveInList(l, 'b', 2)).toEqual(l); // vor sich selbst bzw. direkt dahinter: bleibt
    expect(moveInList(l, 'x', 1)).toEqual(['a', 'x', 'b', 'c', 'd']); // neu aus der Blockauswahl
    expect(moveInList(l, 'x', 99)).toEqual(['a', 'b', 'c', 'd', 'x']);
    expect(moveInList(l, 'X Y', 1)).toBe(l);
    const full = Array.from({ length: MAX_PALETTE }, (_, i) => `b${i}`);
    expect(moveInList(full, 'neu', 0)).toBe(full);
    expect(moveInList(full, 'b5', 0)[0]).toBe('b5');
  });

  it('blättert ringsum', () => {
    const l = ['a', 'b', 'c'];
    expect(stepInList(l, 'a', 1)).toBe('b');
    expect(stepInList(l, 'c', 1)).toBe('a');
    expect(stepInList(l, 'a', -1)).toBe('c');
    expect(stepInList(l, 'zz', 1)).toBe('a');
    expect(stepInList(l, 'zz', -1)).toBe('c');
    expect(stepInList([], 'a', 1)).toBeNull();
  });
});
