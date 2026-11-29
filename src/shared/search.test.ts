import { describe, expect, it } from 'vitest';
import { searchQuery, wordsOf } from './search';

describe('searchQuery', () => {
  it('lowercases, drops r/ and keeps word breaks as single spaces', () => {
    expect(searchQuery('  r/Mech  Key ')).toBe('mech key');
    expect(searchQuery('/r/cast_iron')).toBe('cast iron');
    expect(searchQuery('eat-cheap')).toBe('eat cheap');
  });
});

describe('wordsOf', () => {
  it('splits camelCase, underscores, spaces and digits', () => {
    expect(wordsOf('MechanicalKeyboards')).toEqual(['mechanical', 'keyboards']);
    expect(wordsOf('EatCheapAndHealthy')).toEqual([
      'eat',
      'cheap',
      'and',
      'healthy',
    ]);
    expect(wordsOf('ask_science')).toEqual(['ask', 'science']);
    expect(wordsOf('3Dprinting')).toEqual(['3', 'dprinting']);
    expect(wordsOf('NASAPics')).toEqual(['nasa', 'pics']);
    expect(wordsOf('cast iron')).toEqual(['cast', 'iron']);
  });
});
