import { describe, expect, it } from 'vitest';
import { POOL } from './pool';
import { POOL_MEANINGS, SPELLED_OUT, poolMeaning } from './pool-meanings';

describe('POOL_MEANINGS', () => {
  it('only explains names that are in the answer pool', () => {
    const names = new Set(POOL.map((entry) => entry.name));
    for (const key of Object.keys(POOL_MEANINGS)) expect(names).toContain(key);
  });

  it('keeps each line short enough for the card', () => {
    for (const line of Object.values(POOL_MEANINGS))
      expect(line.length).toBeLessThanOrEqual(100);
  });
});

describe('SPELLED_OUT', () => {
  it('only covers names that are in the answer pool', () => {
    const names = new Set(POOL.map((entry) => entry.name));
    for (const key of Object.keys(SPELLED_OUT)) expect(names).toContain(key);
  });
});

describe('poolMeaning', () => {
  it('finds a line whatever the casing', () => {
    expect(poolMeaning('hfy')).toMatch(/^Short for Humanity/);
    expect(poolMeaning('C25K')).toMatch(/Couch to 5K/);
  });

  it('has nothing for a name that explains itself', () => {
    expect(poolMeaning('Cooking')).toBeNull();
  });
});
