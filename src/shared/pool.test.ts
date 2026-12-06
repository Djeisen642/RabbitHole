import { describe, expect, it } from 'vitest';
import { normalizeSubreddit } from './game/rules';
import {
  CURATED,
  GUESSABLE,
  POOL,
  SUGGEST_LIMIT,
  SUGGEST_MIN_CHARS,
  TOPIC_MIN,
  findEntry,
  restatesName,
  suggest,
  topicsOf,
} from './pool';
import type { PoolEntry } from './pool';
import { POOL_MEANINGS, SHORT_FORMS } from './pool-meanings';
import { POOL_NEIGHBORS } from './pool-neighbors';
import { POOL_TOPICS } from './pool-topics';
import { TOP_SUBS } from './top-subs-data';

describe('POOL', () => {
  it('has about 420 answers, and no spelling used twice by anything guessable', () => {
    expect(POOL.length).toBeGreaterThanOrEqual(400);
    expect(POOL.length).toBeLessThanOrEqual(450);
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
  });

  it('keeps guess-only communities apart from the answer pool', () => {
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

  it('has neighbours that are guessable and not the community itself', () => {
    const names = new Set(GUESSABLE.map((e) => e.name));
    for (const [name, neighbors] of Object.entries(POOL_NEIGHBORS)) {
      expect(names.has(name), `${name} is not in the pool`).toBe(true);
      for (const n of neighbors) {
        expect(names.has(n), `${name}: ${n} is not in the pool`).toBe(true);
        expect(n, name).not.toBe(name);
      }
    }
  });

  it('never lets a topic word, or any start of one, single out a community', () => {
    const typed = new Set<string>();
    for (const topics of Object.values(POOL_TOPICS))
      for (const topic of [...topics, ...topics.flatMap((t) => t.split(' '))])
        for (let i = SUGGEST_MIN_CHARS; i <= topic.length; i++)
          typed.add(topic.slice(0, i).trim());
    const short: string[] = [];
    for (const text of typed) {
      const found = suggest(text);
      // Typing part of a name, like "bass" for Bass, may find just that.
      const isName = found.some((n) =>
        normalizeSubreddit(n).includes(normalizeSubreddit(text))
      );
      if (found.length > 0 && found.length < TOPIC_MIN && !isName)
        short.push(`"${text}": ${found.join(', ')}`);
    }
    expect(short).toEqual([]);
    // About 3,000 searches: a second here, several on a phone.
  }, 30_000);

  it('shows the same list for any topic word of one community', () => {
    // Otherwise comparing "kimchi" with "sauerkraut" would narrow it down.
    expect(suggest('sauerkraut')).toEqual(suggest('kimchi'));
    expect(suggest('ambulance')).toEqual(suggest('paramedic'));
  });

  it('has topic words for every name with a meaning line', () => {
    for (const name of Object.keys(POOL_MEANINGS))
      expect(POOL_TOPICS[name], name).toBeDefined();
  });

  it('has topic words that add to each name instead of repeating it', () => {
    for (const entry of GUESSABLE) {
      for (const topic of POOL_TOPICS[entry.name] ?? [])
        expect(restatesName(topic, entry), `${entry.name}: "${topic}"`).toBe(
          false
        );
    }
  });

  it('marks every country sub as news heavy, and only those', () => {
    for (const entry of POOL)
      expect(entry.newsHeavy === true).toBe(entry.category === 'country');
    expect(POOL.filter((e) => e.category === 'country').length).toBe(13);
  });
});

describe('findEntry', () => {
  it('resolves names and aliases however they are typed', () => {
    expect(findEntry('r/Breadit', CURATED)?.name).toBe('Breadit');
    expect(findEntry('  /r/breddit ', CURATED)?.name).toBe('Breadit');
    expect(findEntry('Mechanical Keyboards', CURATED)?.name).toBe(
      'MechanicalKeyboards'
    );
    expect(findEntry('Canadian', CURATED)?.name).toBe('canada');
    expect(findEntry('Irish')?.name).toBe('ireland');
    expect(findEntry('not-a-real-sub-xyz')).toBeUndefined();
    expect(findEntry('')).toBeUndefined();
  });
});

describe('suggest', () => {
  it('needs at least two characters', () => {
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
    expect(suggest('canadi', CURATED)).toContain('canada');
    expect(suggest('r/mech', CURATED)).toContain('MechanicalKeyboards');
  });

  it('matches mid-name from three characters, after prefix matches', () => {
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
    // A topic match is padded with neighbours and sorted, so it can't
    // stand alone or first.
    expect(suggest('sourdough', CURATED)).toEqual([
      'Sourdough',
      'Baking',
      'Breadit',
    ]);
    for (const [typed, name] of [
      ['kimchi', 'fermentation'],
      ['sanderson', 'Cosmere'],
      ['ham radio', 'amateurradio'],
      ['mother', 'JUSTNOMIL'],
      ['mother in law', 'JUSTNOMIL'],
      ['in-law', 'JUSTNOMIL'],
    ] as const) {
      const found = suggest(typed, CURATED);
      expect(found, typed).toContain(name);
      expect(found.length, typed).toBeGreaterThanOrEqual(TOPIC_MIN);
    }
    expect(suggest('mother in law', CURATED)).toEqual([
      'entitledparents',
      'JUSTNOMIL',
      'relationship_advice',
    ]);
    // "chess" is a name, so it outranks subs whose topic is chess-like.
    expect(suggest('chess', CURATED)[0]).toBe('chess');
    // A short form typed in full comes first, after only a sub with that
    // exact name ("fire" is r/Fire, then financialindependence).
    for (const [name, forms] of Object.entries(SHORT_FORMS))
      for (const form of forms) {
        const found = suggest(form);
        expect(found.indexOf(name), form).toBe(found[0] === name ? 0 : 1);
      }
    expect(suggest('fire').slice(0, 2)).toEqual([
      'Fire',
      'financialindependence',
    ]);
    const food = suggest('food', CURATED);
    expect(food).toHaveLength(SUGGEST_LIMIT);
    for (const name of food)
      expect(findEntry(name, GUESSABLE)?.category).toBe('food');
  });

  it('knows when a topic only repeats a name', () => {
    const entry = (name: string): PoolEntry =>
      findEntry(name, CURATED) as PoolEntry;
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
    expect(suggest('basketball', CURATED)).toContain('nba');
  });

  it('searches the top communities too, without burying hand-picked ones', () => {
    // These hold whatever the generated top list holds.
    expect(suggest('basketball')).toContain('nba');
    expect(suggest('canadi')).toContain('canada');
    expect(suggest('sanderson')).toContain('Cosmere');
    for (const [name] of TOP_SUBS.slice(0, 50))
      expect(suggest(name)).toContain(name);
  });

  it('never counts a topic word as a guess', () => {
    expect(findEntry('bread')).toBeUndefined();
    expect(findEntry('kimchi')).toBeUndefined();
  });
});
