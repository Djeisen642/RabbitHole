/**
 * The hidden pool of possible answers: types and lookups. The entries live in
 * `pool-data.ts`. Guesses autocomplete against the pool and the daily picker
 * chooses from it, but it is never sent to the client as a list: the suggest
 * endpoint returns a handful of matches for a typed prefix.
 *
 * Every entry is a public, safe-for-work community with a distinctive voice.
 * No NSFW, politics, tragedy or drama subs. Names use the subreddit's own
 * casing.
 */
import { normalizeSubreddit } from './game/rules';
import { POOL_DATA } from './pool-data';

export type PoolCategory =
  | 'animals'
  | 'books'
  | 'collecting'
  | 'country'
  | 'fitness'
  | 'food'
  | 'gaming'
  | 'hobby'
  | 'humor'
  | 'learning'
  | 'life'
  | 'nature'
  | 'outdoors'
  | 'places'
  | 'science'
  | 'tech'
  | 'work';

export type PoolEntry = {
  name: string;
  /** Other names people type for it; also treated as giveaways in a post. */
  aliases: readonly string[];
  category: PoolCategory;
  /**
   * The sub's front page leans on news and politics (mostly country subs).
   * The picker skips posts whose title or flair reads like news there.
   */
  newsHeavy?: boolean;
};

export const POOL: readonly PoolEntry[] = POOL_DATA;

/** Shortest prefix the suggest endpoint answers, and how many it returns. */
export const SUGGEST_MIN_CHARS = 2;
export const SUGGEST_LIMIT = 8;
/** Shortest input that also matches mid-name, so two letters don't flood the list. */
export const CONTAINS_MIN_CHARS = 3;

/** Every spelling of an entry, normalized. */
function spellings(entry: PoolEntry): string[] {
  return [entry.name, ...entry.aliases].map(normalizeSubreddit);
}

/** The pool entry a typed name refers to (by name or alias), if any. */
export function findEntry(
  input: string,
  pool: readonly PoolEntry[] = POOL
): PoolEntry | undefined {
  const key = normalizeSubreddit(input);
  if (key === '') return undefined;
  return (
    pool.find((entry) => normalizeSubreddit(entry.name) === key) ??
    pool.find((entry) => spellings(entry).includes(key))
  );
}

/**
 * Up to SUGGEST_LIMIT pool names matching typed text of at least
 * SUGGEST_MIN_CHARS characters. Prefix matches come first (own name, then
 * alias), then, from CONTAINS_MIN_CHARS characters, names that hold the text
 * anywhere (own name, then alias), each group alphabetically. Shorter input
 * returns nothing, so the pool can't be listed.
 */
export function suggest(
  input: string,
  pool: readonly PoolEntry[] = POOL
): string[] {
  const query = normalizeSubreddit(input);
  if (query.length < SUGGEST_MIN_CHARS) return [];
  const anywhere = query.length >= CONTAINS_MIN_CHARS;
  // 0: name starts with, 1: alias starts with, 2: name contains, 3: alias contains.
  const groups: string[][] = [[], [], [], []];
  for (const entry of pool) {
    const name = normalizeSubreddit(entry.name);
    const all = spellings(entry);
    if (name.startsWith(query)) groups[0]?.push(entry.name);
    else if (all.some((s) => s.startsWith(query))) groups[1]?.push(entry.name);
    else if (anywhere && name.includes(query)) groups[2]?.push(entry.name);
    else if (anywhere && all.some((s) => s.includes(query)))
      groups[3]?.push(entry.name);
  }
  const alpha = (a: string, b: string): number =>
    a.toLowerCase().localeCompare(b.toLowerCase());
  return groups.flatMap((g) => g.sort(alpha)).slice(0, SUGGEST_LIMIT);
}
