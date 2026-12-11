import { describe, expect, it } from 'vitest';
import { tabFromStore } from '../src/lib/tabs';

describe('gespeicherter Reiter', () => {
  it('neue Reiter bleiben', () => {
    for (const t of ['figuren', 'bauwerke', 'bauen'] as const) expect(tabFromStore(t)).toBe(t);
  });
  it('Reiter aus der Zeit vor dem Umbau werden übersetzt', () => {
    expect(tabFromStore('figure')).toBe('figuren');
    expect(tabFromStore('look')).toBe('figuren');
    expect(tabFromStore('build')).toBe('bauen');
    expect(tabFromStore('files')).toBe('bauwerke');
  });
  it('Unbekanntes und nichts werden Figuren', () => {
    expect(tabFromStore(null)).toBe('figuren');
    expect(tabFromStore('toString')).toBe('figuren');
    expect(tabFromStore('')).toBe('figuren');
  });
});
