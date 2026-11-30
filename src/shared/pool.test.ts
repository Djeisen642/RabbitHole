import { describe, expect, it } from 'vitest';
import { normalizeSubreddit } from './game/rules';
import {
  BLOCKED_SUBS,
  CURATED,
  GUESSABLE,
  POOL,
  CONTAINS_MIN_CHARS,
  SUGGEST_LIMIT,
  SUGGEST_MIN_CHARS,
  findEntry,
  restatesName,
  suggest,
  topicsOf,
} from './pool';
import type { PoolEntry } from './pool';
import { POOL_TOPICS } from './pool-topics';
import { TOP_SUBS } from './top-subs-data';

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

  it('keeps guess-only communities apart from the answer pool', () => {
    expect(GUESSABLE.length).toBeGreaterThan(POOL.length + 100);
    const seen = new Map<string, string>();
    for (const entry of GUESSABLE) {
      for (const s of [entry.name, ...entry.aliases].map(normalizeSubreddit)) {
        expect(seen.get(s) ?? entry.name, `${s} is used twice`).toBe(
          entry.name
        );
        seen.set(s, entry.name);
      }
    }
    expect(findEntry('cats')).toBeUndefined();
    expect(findEntry('cats', GUESSABLE)?.name).toBe('cats');
  });

  it('has a top-communities list that is valid, unique and by size', () => {
    expect(TOP_SUBS.length).toBeLessThanOrEqual(5000);
    const seen = new Set<string>();
    TOP_SUBS.forEach(([name, members], i) => {
      expect(name).toMatch(/^[A-Za-z0-9][A-Za-z0-9_]{1,20}$/);
      expect(seen.has(name.toLowerCase()), `${name} twice`).toBe(false);
      seen.add(name.toLowerCase());
      if (i > 0) expect(members).toBeLessThanOrEqual(TOP_SUBS[i - 1]?.[1] ?? 0);
    });
  });

  it('has topic words only for communities a player can guess', () => {
    const names = new Set(GUESSABLE.map((e) => e.name));
    for (const name of Object.keys(POOL_TOPICS))
      expect(names.has(name), `${name} is not in the pool`).toBe(true);
  });

  it('has topic words that add to each name instead of repeating it', () => {
    for (const entry of GUESSABLE) {
      for (const topic of POOL_TOPICS[entry.name] ?? [])
        expect(restatesName(topic, entry), `${entry.name}: "${topic}"`).toBe(
          false
        );
      for (const topic of topicsOf(entry))
        expect(restatesName(topic, entry), `${entry.name}: "${topic}"`).toBe(
          false
        );
    }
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
    expect(suggest('b', CURATED)).toEqual([]);
    expect(suggest('r/b', CURATED)).toEqual([]);
  });

  it('never returns more than the limit, so the pool cannot be listed', () => {
    const crowded: PoolEntry[] = Array.from(
      { length: SUGGEST_LIMIT + 5 },
      (_, i) => ({ name: `same${String(i)}`, aliases: [], category: 'hobby' })
    );
    expect(suggest('same', crowded)).toHaveLength(SUGGEST_LIMIT);
  });

  it('puts name matches before alias matches', () => {
    const names = suggest('bre', CURATED);
    expect(names[0]).toBe('Breadit');
    expect(suggest('canadi', CURATED)).toEqual(['canada']);
    expect(suggest('r/mech', CURATED)).toContain('MechanicalKeyboards');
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
    expect(suggest('mech key', CURATED)).toContain('MechanicalKeyboards');
    expect(suggest('mechanical keyboards', CURATED)).toContain(
      'MechanicalKeyboards'
    );
    expect(suggest('eat cheap', CURATED)).toContain('EatCheapAndHealthy');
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
    expect(suggest('mech keybords', CURATED)).toContain('MechanicalKeyboards');
    expect(suggest('photograpy', CURATED)).toContain('photography');
    expect(suggest('kbd', pool)).toEqual([]);
    expect(suggest('keyboads', pool)).toEqual(['MechanicalKeyboards']);
    // MiniSearch counts a swap of two letters as two edits.
    expect(suggest('keybaords', pool)).toEqual([]);
  });

  it('finds communities by topic word, below name matches', () => {
    expect(suggest('bread', CURATED)[0]).toBe('Breadit');
    expect(suggest('sourdough', CURATED)).toEqual(['Sourdough', 'Breadit']);
    expect(suggest('kimchi', CURATED)).toEqual(['fermentation']);
    expect(suggest('sanderson', CURATED)).toEqual(['Cosmere']);
    expect(suggest('ham radio', CURATED)).toEqual(['amateurradio']);
    // "chess" is a name, so it outranks subs whose topic is chess-like.
    expect(suggest('chess', CURATED)[0]).toBe('chess');
    const food = suggest('food', CURATED);
    expect(food).toHaveLength(SUGGEST_LIMIT);
    for (const name of food)
      expect(findEntry(name, GUESSABLE)?.category).toBe('food');
  });

  it('knows when a topic only repeats a name', () => {
    const entry = (name: string): PoolEntry => findEntry(name) as PoolEntry;
    expect(restatesName('keyboards', entry('MechanicalKeyboards'))).toBe(true);
    expect(restatesName('runners', entry('running'))).toBe(true);
    expect(restatesName('go', entry('golang'))).toBe(true);
    expect(restatesName('ham radio', entry('amateurradio'))).toBe(false);
    expect(restatesName('keycaps', entry('MechanicalKeyboards'))).toBe(false);
    expect(topicsOf(entry('books'))).not.toContain('books');
    expect(topicsOf(entry('books'))).toContain('reading');
  });

  it('ranks hand-picked communities first, then bigger ones', () => {
    const top = (name: string, members: number) =>
      ({ name, aliases: [], category: 'general', members }) as PoolEntry;
    const pool: PoolEntry[] = [
      top('AskAaa', 100),
      top('AskZzz', 5_000_000),
      { name: 'AskMmm', aliases: [], category: 'life' },
    ];
    expect(suggest('ask', pool)).toEqual(['AskMmm', 'AskZzz', 'AskAaa']);
  });

  it('suggests guess-only communities too', () => {
    expect(suggest('cats', CURATED)[0]).toBe('cats');
    expect(suggest('r/food', CURATED)[0]).toBe('food');
    expect(suggest('/R/Mech Key', CURATED)).toContain('MechanicalKeyboards');
    expect(suggest('lego', CURATED)).toContain('lego');
    expect(suggest('basketball', CURATED)).toEqual(['nba']);
  });

  it('searches the top communities too, without burying hand-picked ones', () => {
    // These hold whatever the generated top list holds.
    expect(suggest('basketball')).toContain('nba');
    expect(suggest('canadi')).toContain('canada');
    expect(suggest('sanderson')).toContain('Cosmere');
    expect(suggest('r/food')).toContain('food');
    for (const [name] of TOP_SUBS.slice(0, 50))
      expect(suggest(name)).toContain(name);
  });

  it('never suggests or accepts a blocked community', () => {
    for (const name of BLOCKED_SUBS) {
      expect(findEntry(name, GUESSABLE)).toBeUndefined();
      expect(suggest(name)).not.toContain(name);
    }
  });

  it('never counts a topic word as a guess', () => {
    expect(findEntry('bread')).toBeUndefined();
    expect(findEntry('kimchi')).toBeUndefined();
  });
});
