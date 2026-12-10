/**
 * The hidden pool of possible answers: types and lookups. The entries live in
 * `pool-data.ts`. The daily picker chooses from it. Guesses autocomplete
 * against it plus the guess-only list (`guess-only-data.ts`), but neither is
 * ever sent to the client as a list: the suggest endpoint returns a handful
 * of matches for what was typed.
 *
 * Every answer-pool entry is a public, safe-for-work community with a
 * distinctive voice. No NSFW, politics, tragedy or drama subs. Guess-only
 * entries are safe for work but never shown, so they may be news or drama
 * subs. Names use the subreddit's own casing.
 */
import { normalizeSubreddit } from './game/rules';
import { POOL_DATA } from './pool-data';
import { GUESS_ONLY_DATA } from './guess-only-data';
import { TOP_SUBS } from './top-subs-data';
import MiniSearch from 'minisearch';
import type { SearchOptions, SearchResult } from 'minisearch';
import { CATEGORY_TOPICS, POOL_TOPICS } from './pool-topics';
import { POOL_NEIGHBORS } from './pool-neighbors';
import { SHORT_FORMS } from './pool-meanings';
import { searchQuery, wordsOf } from './search';

export type PoolCategory =
  | 'animals'
  | 'books'
  | 'collecting'
  | 'country'
  | 'fitness'
  | 'food'
  | 'gaming'
  | 'general'
  | 'hobby'
  | 'humor'
  | 'learning'
  | 'life'
  | 'media'
  | 'nature'
  | 'news'
  | 'outdoors'
  | 'places'
  | 'science'
  | 'sports'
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

/** Short forms by lowercased name, for typedForms(). */
const SHORT_BY_NAME = new Map(
  Object.entries(SHORT_FORMS).map(([name, forms]) => [
    name.toLowerCase(),
    forms,
  ])
);

export const POOL: readonly PoolEntry[] = POOL_DATA;

/** The hand-picked communities: answers plus guess-only ones. */
export const CURATED: readonly PoolEntry[] = [...POOL, ...GUESS_ONLY_DATA];

/**
 * Reddit's top communities by members (see `top-subs-data.ts`) that the
 * curated lists don't already have, with their member counts.
 */
const TOP: readonly (PoolEntry & { members: number })[] = (() => {
  const known = new Set(CURATED.flatMap(spellings));
  return TOP_SUBS.filter(([name]) => {
    const key = normalizeSubreddit(name);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  }).map(([name, members]) => ({
    name,
    aliases: [],
    category: 'general' as const,
    members,
  }));
})();

/**
 * Everything a player can guess: the answer pool, the hand-picked
 * guess-only communities (`guess-only-data.ts`), then Reddit's top
 * communities by members (`top-subs-data.ts`), all never answers but the
 * first. Suggestions and guesses use this; the picker and the final options
 * use only POOL.
 */
export const GUESSABLE: readonly PoolEntry[] = [...CURATED, ...TOP];

/** The weight of a hand-picked community; top communities weigh less. */
const HAND_PICKED_WEIGHT = 2;

/**
 * How much a search hit counts: hand-picked communities first, then the
 * top communities by size, so "ask" offers r/AskReddit before a smaller
 * r/Ask-something. Between 1 and 2.
 */
function weightOf(entry: PoolEntry): number {
  const members = (entry as { members?: number }).members;
  if (members === undefined) return HAND_PICKED_WEIGHT;
  return 1 + Math.min(0.9, Math.log10(Math.max(members, 1)) / 10);
}

/** Shortest prefix the suggest endpoint answers, and how many it returns. */
export const SUGGEST_MIN_CHARS = 2;
export const SUGGEST_LIMIT = 8;
/** Fewest names a topic search shows, so one topic can't single out a sub. */
export const TOPIC_MIN = 3;
/** Shortest input that also matches mid-name, so two letters don't flood the list. */
export const CONTAINS_MIN_CHARS = 3;
/** Shortest typed word that may have one wrong, missing or extra letter. */
export const TYPO_MIN_CHARS = 5;

/** An entry's name and aliases, normalized. */
function spellings(entry: PoolEntry): string[] {
  return [entry.name, ...entry.aliases].map(normalizeSubreddit);
}

/**
 * What a player may type for an entry: its spellings plus the short forms
 * its posts use ("MIL", "WP"). Kept out of `spellings` so a top community
 * named like a short form (r/Fire) stays guessable.
 */
function typedForms(entry: PoolEntry): string[] {
  const short = SHORT_BY_NAME.get(entry.name.toLowerCase()) ?? [];
  return [...spellings(entry), ...short.map(normalizeSubreddit)];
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
    pool.find((entry) => typedForms(entry).includes(key))
  );
}

type Indexed = {
  id: number;
  name: string;
  /** The words of the name, for the `words` field; see nameWords(). */
  nameWords: string;
  aliases: string;
  topics: string;
  weight: number;
};

/** How each index field turns one squashed or spelled-out name into terms. */
const FIELD_TERMS = {
  // The whole name, squashed: "mechanicalkeyboards".
  start: (t: string) => [normalizeSubreddit(t)],
  // Its words: "mechanical", "keyboards".
  words: (t: string) => wordsOf(t),
  // Every tail after the first letter, so a prefix search finds text
  // anywhere: "echanicalkeyboards", ..., "boards", ...
  inner: (t: string) => {
    const flat = normalizeSubreddit(t);
    return Array.from({ length: flat.length - 1 }, (_, i) => flat.slice(i + 1));
  },
} as const;
type Kind = keyof typeof FIELD_TERMS;

/** Each kind of field twice: once for the name, once for the aliases. */
const FIELDS = (Object.keys(FIELD_TERMS) as Kind[]).flatMap((k) => [
  k,
  `${k}Alias`,
]);
const kindOf = (field: string): Kind => field.replace(/Alias$/, '') as Kind;
const fieldsOf = (kind: Kind): string[] => [kind, `${kind}Alias`];
/** A name hit outranks an alias hit in the same tier. */
const boostName = (kind: Kind): Record<string, number> => ({ [kind]: 2 });

/** A word, plus the word without a plural, -ing or -er ending. */
function forms(word: string): string[] {
  const out = [word];
  for (const ending of ['s', 'es', 'ing', 'ers', 'er'])
    if (word.endsWith(ending) && word.length - ending.length >= 3)
      out.push(word.slice(0, -ending.length));
  return out;
}

/**
 * Whether a topic only repeats the entry's name or an alias: each of its
 * words, or that word without a plural, -ing or -er ending, already appears
 * in a spelling. "keyboards" restates MechanicalKeyboards and "runners"
 * restates running, but "ham radio" adds "ham" to amateurradio.
 */
export function restatesName(topic: string, entry: PoolEntry): boolean {
  const spelled = spellings(entry);
  return wordsOf(topic).every((word) =>
    forms(word).some((form) => spelled.some((s) => s.includes(form)))
  );
}

/**
 * Topic words for an entry: its category's, then its own, leaving out any
 * that only repeat its name (r/books gets "reading", not "books").
 */
export function topicsOf(entry: PoolEntry): readonly string[] {
  return [
    ...CATEGORY_TOPICS[entry.category],
    ...(POOL_TOPICS[entry.name] ?? []),
  ].filter((topic) => !restatesName(topic, entry));
}

/**
 * The words of an entry's name, one per line. An all-lowercase name like
 * "askscience" has no case changes to split on, so its words come from the
 * aliases that only spell the name with breaks ("ask science"). Without
 * them, typing "science" matched askscience as an alias only, ranked below
 * every name with "Science" in it, and fell off the list.
 */
function nameWords(entry: PoolEntry): string {
  const key = normalizeSubreddit(entry.name);
  const spelled = [
    entry.name,
    ...entry.aliases.filter((a) => normalizeSubreddit(a) === key),
  ];
  return [...new Set(spelled.flatMap(wordsOf))].join('\n');
}

const indexes = new WeakMap<readonly PoolEntry[], MiniSearch<Indexed>>();

function indexFor(pool: readonly PoolEntry[]): MiniSearch<Indexed> {
  const cached = indexes.get(pool);
  if (cached) return cached;
  const index = new MiniSearch<Indexed>({
    fields: [...FIELDS, 'topics'],
    storeFields: ['name', 'weight'],
    extractField: (doc, field) =>
      field === 'id' || field === 'weight'
        ? doc[field]
        : field === 'topics'
          ? doc.topics
          : field.endsWith('Alias')
            ? doc.aliases
            : field === 'words'
              ? doc.nameWords
              : doc.name,
    tokenize: (text, field) =>
      text
        .split('\n')
        .filter((t) => t !== '')
        .flatMap(
          field === 'topics' ? wordsOf : FIELD_TERMS[kindOf(field ?? 'words')]
        ),
    processTerm: (term) => term,
  });
  index.addAll(
    pool.map((entry, id) => ({
      id,
      name: entry.name,
      nameWords: nameWords(entry),
      aliases: entry.aliases.join('\n'),
      topics: topicsOf(entry).join('\n'),
      weight: weightOf(entry),
    }))
  );
  indexes.set(pool, index);
  return index;
}

const spellingMaps = new WeakMap<readonly PoolEntry[], Map<string, string[]>>();

/**
 * Each normalized name, alias and short form in a pool, to the names it
 * spells: the sub with that exact name first, as in findEntry ("fire" is
 * r/Fire, then financialindependence, whose short form is FIRE).
 */
function spellingsFor(pool: readonly PoolEntry[]): Map<string, string[]> {
  let map = spellingMaps.get(pool);
  if (!map) {
    const built = new Map<string, string[]>();
    for (const entry of pool)
      built.set(normalizeSubreddit(entry.name), [entry.name]);
    for (const entry of pool)
      for (const s of typedForms(entry)) {
        const names = built.get(s) ?? [];
        if (!names.includes(entry.name)) built.set(s, [...names, entry.name]);
      }
    map = built;
    spellingMaps.set(pool, map);
  }
  return map;
}

/**
 * Up to SUGGEST_LIMIT pool names for typed text of at least
 * SUGGEST_MIN_CHARS characters, found with MiniSearch. Results come in
 * tiers, each ordered by MiniSearch's score (name hits boosted over alias
 * hits):
 *
 * 1. the name or an alias starts with the text;
 * 2. each typed word starts a word of the name or an alias ("mech key"),
 *    or does once a plural s or final y is dropped ("games", "history");
 *    tiers 1 and 2 are one group, hand-picked names before top communities;
 * 3. from CONTAINS_MIN_CHARS characters, the text appears anywhere;
 * 4. each typed word starts one of the entry's topic words ("bread" finds
 *    Breadit, "food" finds food communities; see `pool-topics.ts`),
 *    padded to TOPIC_MIN names with believable neighbours (padTopicHits);
 * 5. as 2, allowing one edit in typed words of TYPO_MIN_CHARS letters or
 *    more ("keybords").
 *
 * A name, alias or short form typed in full comes first ("mil" puts
 * JUSTNOMIL ahead of the many names starting with mil). Shorter input returns nothing, and the
 * limit keeps the pool from being listed.
 */
export function suggest(
  input: string,
  pool: readonly PoolEntry[] = GUESSABLE
): string[] {
  const flat = normalizeSubreddit(input);
  if (flat.length < SUGGEST_MIN_CHARS) return [];
  const index = indexFor(pool);
  const boostDocument = (
    _id: unknown,
    _term: string,
    stored?: Record<string, unknown>
  ): number => Number(stored?.['weight'] ?? 1);
  const whole = (kind: Kind): SearchOptions => ({
    fields: fieldsOf(kind),
    boost: boostName(kind),
    prefix: true,
    tokenize: (q) => [q],
    boostDocument,
  });
  const byWords: SearchOptions = {
    fields: fieldsOf('words'),
    boost: boostName('words'),
    combineWith: 'AND',
    prefix: true,
    boostDocument,
    tokenize: (q) => q.split(' ').filter((w) => w !== ''),
  };
  const words = searchQuery(input);
  const names: string[] = [];
  const add = (name: string): void => {
    if (names.length < SUGGEST_LIMIT && !names.includes(name)) names.push(name);
  };
  // Each tier is searched only while the list has room: most input fills
  // it early, and the later tiers (typos above all) cost the most.
  const addTier = (search: () => SearchResult[]): void => {
    if (names.length < SUGGEST_LIMIT)
      for (const hit of search()) add(String(hit['name']));
  };
  for (const name of spellingsFor(pool).get(flat) ?? []) add(name);
  // Tiers 1 and 2 together: hand-picked names first, then the top
  // communities, each in tier order. A hand-picked name holding the typed
  // word ("archlinux" for "linux") beats a top community that merely starts
  // with it ("linuxmemes"), so a possible answer isn't crowded off the list.
  addTier(() => {
    const stem = stemTyped(words);
    const named = [
      ...index.search(flat, whole('start')),
      ...index.search(words, byWords),
      ...(stem === words ? [] : index.search(stem, byWords)),
    ];
    const handPicked = (hit: SearchResult): boolean =>
      Number(hit['weight']) >= HAND_PICKED_WEIGHT;
    return [
      ...named.filter(handPicked),
      ...named.filter((hit) => !handPicked(hit)),
    ];
  });
  if (flat.length >= CONTAINS_MIN_CHARS)
    addTier(() => index.search(flat, whole('inner')));
  const before = names.length;
  addTier(() =>
    index.search(words, { ...byWords, fields: ['topics'], boost: {} })
  );
  padTopicHits(names, before, pool);
  // With no word long enough for a typo, this would repeat tier 2.
  if (words.split(' ').some((w) => w.length >= TYPO_MIN_CHARS))
    addTier(() =>
      index.search(words, {
        ...byWords,
        fuzzy: (term) => (term.length >= TYPO_MIN_CHARS ? 1 : false),
      })
    );
  return names;
}

/**
 * Typed words cut back to a stem, from TYPO_MIN_CHARS letters: a plural s
 * goes ("games" finds gaming, "books" suggestmeabook), then a final
 * consonant-plus-y, since English drops that y before an ending: "history"
 * becomes "histor", which starts "historians". A double s stays ("chess").
 */
function stemTyped(words: string): string {
  return words
    .split(' ')
    .map((w) => {
      if (w.length < TYPO_MIN_CHARS) return w;
      const single = /[^s]s$/.test(w) ? w.slice(0, -1) : w;
      return /[^aeiou]y$/.test(single) ? single.slice(0, -1) : single;
    })
    .join(' ');
}

const nameSets = new WeakMap<readonly PoolEntry[], Set<string>>();

/** A pool's names, built once per pool since suggest runs per keystroke. */
function namesOf(pool: readonly PoolEntry[]): Set<string> {
  let names = nameSets.get(pool);
  if (!names) {
    names = new Set(pool.map((e) => e.name));
    nameSets.set(pool, names);
  }
  return names;
}

/**
 * A topic word that finds only one or two communities would point straight
 * at the answer ("mother in law" finding JUSTNOMIL alone). So when the
 * list is shorter than TOPIC_MIN and the topic tier added to it, fill it up
 * with the topic matches' neighbours (see `pool-neighbors.ts`), and sort
 * that group by name so the real match doesn't stand first. Which
 * neighbours depends only on the matches, never on the typed text, so two
 * words for the same community show the same list and comparing them
 * can't narrow it down.
 */
function padTopicHits(
  names: string[],
  start: number,
  pool: readonly PoolEntry[]
): void {
  if (names.length === start || names.length >= TOPIC_MIN) return;
  const guessable = namesOf(pool);
  const hits = names.slice(start);
  const seed = [...hits].sort().join(' ');
  const extra = [...new Set(hits.flatMap((n) => POOL_NEIGHBORS[n] ?? []))]
    .filter((n) => guessable.has(n) && !names.includes(n))
    .sort((a, b) => hashOf(seed + a) - hashOf(seed + b))
    .slice(0, TOPIC_MIN - names.length);
  const group = [...names.slice(start), ...extra].sort((a, b) =>
    a.localeCompare(b, 'en', { sensitivity: 'base' })
  );
  names.splice(start, names.length - start, ...group);
}

/** FNV-1a, for a stable order that has nothing to do with the answer. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}
