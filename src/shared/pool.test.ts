import { describe, expect, it } from 'vitest';
import { normalizeSubreddit } from './game/rules';
import {
  POOL,
  CONTAINS_MIN_CHARS,
  SUGGEST_LIMIT,
  SUGGEST_MIN_CHARS,
  findEntry,
  suggest,
} from './pool';
import type { PoolEntry } from './pool';
import { POOL_TOPICS } from './pool-topics';

describe('POOL', () => {
  it('has about 280 communities with unique names and spellings', () => {
    expect(POOL.length).toBeGreaterThanOrEqual(250);
    expect(POOL.length).toBeLessThanOrEqual(350);
    const seen = new Map<string, string>();
    for (const entry of POOL) {
      for (const s of [entry.name, ...entry.aliases].map(normalizeSubreddit)) {
        expect(seen.get(s) ?? entry.name, `${s} is used twice`).toBe(
          entry.name
        );
        seen.set(s, entry.name);
      }
    }
  });

  it('has topic words only for communities in the pool', () => {
    const names = new Set(POOL.map((e) => e.name));
    for (const name of Object.keys(POOL_TOPICS))
      expect(names.has(name), `${name} is not in the pool`).toBe(true);
  });

  it('marks every country sub as news heavy, and only those', () => {
    for (const entry of POOL)
      expect(entry.newsHeavy === true).toBe(entry.category === 'country');
    expect(POOL.filter((e) => e.category === 'country').length).toBe(20);
  });
});

describe('findEntry', () => {
  it('resolves names and aliases however they are typed', () => {
    expect(findEntry('r/Breadit')?.name).toBe('Breadit');
    expect(findEntry('  /r/breddit ')?.name).toBe('Breadit');
    expect(findEntry('Mechanical Keyboards')?.name).toBe('MechanicalKeyboards');
    expect(findEntry('Canadian')?.name).toBe('canada');
    expect(findEntry('not-a-real-sub-xyz')).toBeUndefined();
    expect(findEntry('')).toBeUndefined();
  });
});

describe('suggest', () => {
  it('needs at least two characters', () => {
    expect(SUGGEST_MIN_CHARS).toBe(2);
    expect(suggest('')).toEqual([]);
    expect(suggest('b')).toEqual([]);
    expect(suggest('r/b')).toEqual([]);
  });

  it('never returns more than the limit, so the pool cannot be listed', () => {
    const crowded: PoolEntry[] = Array.from(
      { length: SUGGEST_LIMIT + 5 },
      (_, i) => ({ name: `same${String(i)}`, aliases: [], category: 'hobby' })
    );
    expect(suggest('same', crowded)).toHaveLength(SUGGEST_LIMIT);
  });

  it('puts name matches before alias matches', () => {
    const names = suggest('bre');
    expect(names[0]).toBe('Breadit');
    expect(suggest('canadi')).toEqual(['canada']);
    expect(suggest('r/mech')).toContain('MechanicalKeyboards');
  });

  it('matches mid-name from three characters, after prefix matches', () => {
    expect(CONTAINS_MIN_CHARS).toBe(3);
    const pool: PoolEntry[] = [
      { name: 'MechanicalKeyboards', aliases: [], category: 'hobby' },
      { name: 'boardgames', aliases: [], category: 'hobby' },
      { name: 'snowboarding', aliases: ['snowboards'], category: 'hobby' },
      { name: 'skiing', aliases: ['skiboard'], category: 'hobby' },
    ];
    // Prefix matches first; MiniSearch's score orders the mid-name ones.
    const board = suggest('board', pool);
    expect(board[0]).toBe('boardgames');
    expect([...board.slice(1)].sort()).toEqual([
      'MechanicalKeyboards',
      'skiing',
      'snowboarding',
    ]);
    expect(suggest('keyb', pool)).toEqual(['MechanicalKeyboards']);
    expect(suggest('oa', pool)).toEqual([]);
  });

  it('matches typed words against the words of a name', () => {
    expect(suggest('mech key')).toContain('MechanicalKeyboards');
    expect(suggest('mechanical keyboards')).toContain('MechanicalKeyboards');
    expect(suggest('eat cheap')).toContain('EatCheapAndHealthy');
  });

  it('forgives one typo from five letters, ranked last', () => {
    const pool: PoolEntry[] = [
      { name: 'MechanicalKeyboards', aliases: [], category: 'hobby' },
      { name: 'keybordsclub', aliases: [], category: 'hobby' },
    ];
    expect(suggest('keybords', pool)).toEqual([
      'keybordsclub',
      'MechanicalKeyboards',
    ]);
    expect(suggest('mech keybords')).toContain('MechanicalKeyboards');
    expect(suggest('photograpy')).toContain('photography');
    expect(suggest('kbd', pool)).toEqual([]);
    expect(suggest('keyboads', pool)).toEqual(['MechanicalKeyboards']);
    // MiniSearch counts a swap of two letters as two edits.
    expect(suggest('keybaords', pool)).toEqual([]);
  });

  it('finds communities by topic word, below name matches', () => {
    expect(suggest('bread')[0]).toBe('Breadit');
    expect(suggest('kimchi')).toEqual(['fermentation']);
    expect(suggest('sanderson')).toEqual(['Cosmere']);
    expect(suggest('ham radio')).toEqual(['amateurradio']);
    // "chess" is a name, so it outranks subs whose topic is chess-like.
    expect(suggest('chess')[0]).toBe('chess');
    const food = suggest('food');
    expect(food).toHaveLength(SUGGEST_LIMIT);
    for (const name of food) expect(findEntry(name)?.category).toBe('food');
  });

  it('never counts a topic word as a guess', () => {
    expect(findEntry('bread')).toBeUndefined();
    expect(findEntry('kimchi')).toBeUndefined();
  });
});
