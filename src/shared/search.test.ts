import { describe, expect, it } from 'vitest';
import {
  editDistance,
  searchQuery,
  startsLike,
  wordsMatch,
  wordsOf,
} from './search';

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

describe('editDistance', () => {
  it('counts a swap of neighbours as one edit', () => {
    expect(editDistance('keybaord', 'keyboard')).toBe(1);
    expect(editDistance('keyboard', 'keyboard')).toBe(0);
    expect(editDistance('keybord', 'keyboard')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
});

describe('startsLike', () => {
  it('allows one typo only from five letters and only when fuzzy', () => {
    expect(startsLike('keybaord', 'keyboards', true)).toBe(true);
    expect(startsLike('keybaord', 'keyboards', false)).toBe(false);
    expect(startsLike('kbe', 'keyboards', true)).toBe(false);
    expect(startsLike('keybxxrd', 'keyboards', true)).toBe(false);
  });
});

describe('wordsMatch', () => {
  const words = ['mechanical', 'keyboards'];
  it('needs every typed word to start a later word, in order', () => {
    expect(wordsMatch(['mech', 'key'], words, false)).toBe(true);
    expect(wordsMatch(['mechanical', 'keyboards'], words, false)).toBe(true);
    expect(wordsMatch(['key', 'mech'], words, false)).toBe(false);
    expect(wordsMatch(['mech', 'mech'], words, false)).toBe(false);
    expect(wordsMatch(['mech', 'keybaord'], words, false)).toBe(false);
    expect(wordsMatch(['mech', 'keybaord'], words, true)).toBe(true);
  });
});
