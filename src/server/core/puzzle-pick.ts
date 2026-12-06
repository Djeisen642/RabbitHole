/**
 * Choosing the community for a date: the secret pick order, the
 * recently-used history, and the nightly pick.
 *
 * Redis keys:
 * - `pick-salt` string: the secret mixed into the pick order.
 * - `used-subs` sorted set (see puzzle-store.ts), read here to skip subs
 *   used recently.
 */
import { createHmac, getRandomValues } from 'node:crypto';
import { addDays, dayNumber } from '../../shared/game/day';
import type { PuzzleDate } from '../../shared/game/day';
import { normalizeSubreddit } from '../../shared/game/rules';
import type { PoolCategory, PoolEntry } from '../../shared/pool';
import type { Deps } from './deps';
import { storeNewPuzzle, loadPuzzle, USED_SUBS_KEY } from './puzzle-store';
import type { StoredPuzzle } from './puzzle-store';
import { tryBuild } from './puzzle-build';

/** A sub isn't picked again within this many days. */
export const REUSE_DAYS = 60;
/** A category isn't picked again within this many days if another is free. */
export const CATEGORY_GAP_DAYS = 2;
/** Subs tried per pick before giving up for the night. */
export const MAX_SUB_ATTEMPTS = 12;

const SALT_KEY = 'pick-salt';

/** 128 random bits as hex, for a new pick salt. */
export function randomSalt(): string {
  return Buffer.from(getRandomValues(new Uint8Array(16))).toString('hex');
}

/**
 * The secret mixed into the pick order, made once and kept in Redis. The
 * pool and the order algorithm are public, so without a secret anyone could
 * work out every future answer. Two first runs can race to make it; NX
 * makes the first write win and both read that one back.
 */
export async function pickSalt(deps: Deps): Promise<string> {
  const existing = await deps.store.get(SALT_KEY);
  if (existing) return existing;
  await deps.store.set(SALT_KEY, deps.newSalt(), { nx: true });
  const saved = await deps.store.get(SALT_KEY);
  if (!saved) throw new Error('pick salt missing after it was written');
  return saved;
}

/** A keyed hash of the date and a label, as hex. */
function keyed(salt: string, date: PuzzleDate, label: string): string {
  return createHmac('sha256', salt).update(`${date}:${label}`).digest('hex');
}

/** A keyed hash as a number strictly between 0 and 1. */
function keyedUnit(salt: string, date: PuzzleDate, label: string): number {
  const n = Number.parseInt(keyed(salt, date, label).slice(0, 13), 16);
  return (n + 1) / (16 ** 13 + 1);
}

/**
 * The order in which subs are tried for a date: every pool sub not used in
 * the last REUSE_DAYS days, spread across categories, so the same salt,
 * date and history always give the same order.
 *
 * Picking uniformly over subs would follow the pool's shape, where work and
 * life subs are a third of it and sports, animals and nature barely show.
 * So categories are ordered first, by a weighted shuffle where each weighs
 * the square root of its free subs: big categories still come up most,
 * small ones about three times as often as a uniform pick, and a category
 * with nothing free drops out. Categories in `recentCategories` (the last
 * few days' answers) go last. Then subs are dealt from the categories in
 * turn, each category's own subs shuffled, so a failed check moves on to
 * another category rather than a near twin.
 *
 * The hash is HMAC-SHA256 rather than a salted FNV-1a: FNV's whole state is
 * 32 bits, so after a salt prefix only those 32 bits stay secret, few enough
 * to brute-force from a handful of revealed answers.
 */
export function pickOrder(
  pool: readonly PoolEntry[],
  date: PuzzleDate,
  recentlyUsed: ReadonlySet<string>,
  salt: string,
  recentCategories: ReadonlySet<PoolCategory> = new Set()
): PoolEntry[] {
  const byCategory = new Map<PoolCategory, PoolEntry[]>();
  for (const entry of pool) {
    if (recentlyUsed.has(normalizeSubreddit(entry.name))) continue;
    const list = byCategory.get(entry.category) ?? [];
    list.push(entry);
    byCategory.set(entry.category, list);
  }
  const shuffled = categoryOrder(
    new Map([...byCategory].map(([c, entries]) => [c, entries.length])),
    date,
    salt,
    recentCategories
  ).map((category) =>
    (byCategory.get(category) ?? [])
      .map((entry) => ({
        entry,
        key: keyed(salt, date, entry.name.toLowerCase()),
      }))
      .sort(
        (a, b) =>
          a.key.localeCompare(b.key) || a.entry.name.localeCompare(b.entry.name)
      )
      .map(({ entry }) => entry)
  );
  const deepest = Math.max(0, ...shuffled.map((entries) => entries.length));
  const order: PoolEntry[] = [];
  for (let i = 0; i < deepest; i += 1)
    for (const entries of shuffled) {
      const entry = entries[i];
      if (entry) order.push(entry);
    }
  return order;
}

/**
 * The order categories are tried in for a date: a weighted shuffle
 * (Efraimidis and Spirakis, u^(1/w), highest first) where each category
 * weighs the square root of its free subs, with `recent` ones moved last.
 */
export function categoryOrder(
  sizes: ReadonlyMap<PoolCategory, number>,
  date: PuzzleDate,
  salt: string,
  recent: ReadonlySet<PoolCategory> = new Set()
): PoolCategory[] {
  return [...sizes]
    .filter(([, size]) => size > 0)
    .map(([category, size]) => ({
      category,
      key:
        keyedUnit(salt, date, `category:${category}`) ** (1 / Math.sqrt(size)),
      recent: recent.has(category),
    }))
    .sort(
      (a, b) =>
        Number(a.recent) - Number(b.recent) ||
        b.key - a.key ||
        a.category.localeCompare(b.category)
    )
    .map(({ category }) => category);
}

/** Subs picked within REUSE_DAYS of a date, with the day each was picked. */
async function usedAround(
  deps: Deps,
  date: PuzzleDate
): Promise<{ member: string; score: number }[]> {
  const day = dayNumber(date);
  return deps.store.zRange(
    USED_SUBS_KEY,
    day - REUSE_DAYS + 1,
    day + REUSE_DAYS,
    { by: 'score' }
  );
}

/** Categories of the answers in the CATEGORY_GAP_DAYS days before a date. */
export function recentCategoriesOf(
  pool: readonly PoolEntry[],
  used: readonly { member: string; score: number }[],
  date: PuzzleDate
): Set<PoolCategory> {
  const day = dayNumber(date);
  const byName = new Map(
    pool.map((entry) => [normalizeSubreddit(entry.name), entry.category])
  );
  const out = new Set<PoolCategory>();
  for (const { member, score } of used) {
    const category = byName.get(member);
    if (category && score < day && score >= day - CATEGORY_GAP_DAYS)
      out.add(category);
  }
  return out;
}

/**
 * Normalized names of the subs picked for a date or any later one: the
 * date's own answer (and any it had before a mid-day repick) and tomorrow's,
 * which the nightly job picks a day ahead.
 */
export async function answersFrom(
  deps: Deps,
  date: PuzzleDate
): Promise<Set<string>> {
  const day = dayNumber(date);
  const used = await deps.store.zRange(USED_SUBS_KEY, day, day + REUSE_DAYS, {
    by: 'score',
  });
  return new Set(used.map((u) => u.member));
}

/**
 * Choose and store the puzzle for a date. Tries subs in pickOrder, logging
 * and skipping any that fail a check, so a dead or wrong pool entry can't
 * break a day. Returns null if no sub worked within MAX_SUB_ATTEMPTS.
 *
 * The nightly job and an on-demand pick can run at once. The first to store
 * a puzzle wins (see storeNewPuzzle), and both return that one, so the
 * date never has two answers.
 */
export async function pickPuzzle(
  deps: Deps,
  date: PuzzleDate
): Promise<StoredPuzzle | null> {
  const used = await usedAround(deps, date);
  const order = pickOrder(
    deps.pool,
    date,
    new Set(used.map((u) => u.member)),
    await pickSalt(deps),
    recentCategoriesOf(deps.pool, used, date)
  );
  for (const entry of order.slice(0, MAX_SUB_ATTEMPTS)) {
    const built = await tryBuild(deps.source, entry);
    if ('problem' in built) {
      deps.log(`pick ${date}: skipped r/${entry.name} (${built.problem})`);
      continue;
    }
    const stored = await storeNewPuzzle(deps, { date, ...built.puzzle });
    deps.log(`pick ${date}: chose r/${stored.answer}`);
    return stored;
  }
  deps.log(`pick ${date}: no sub worked`);
  return null;
}

/**
 * Make sure puzzles exist for a date and the day after, picking any that
 * are missing. Called by the nightly job and the moderator menu.
 */
export async function runDailyPick(
  deps: Deps,
  today: PuzzleDate
): Promise<{ date: PuzzleDate; answer: string | null; fresh: boolean }[]> {
  const out: { date: PuzzleDate; answer: string | null; fresh: boolean }[] = [];
  for (const date of [today, addDays(today, 1)]) {
    const existing = await loadPuzzle(deps, date);
    if (existing) {
      out.push({ date, answer: existing.puzzle.answer, fresh: false });
      continue;
    }
    const picked = await pickPuzzle(deps, date);
    out.push({ date, answer: picked?.answer ?? null, fresh: picked !== null });
  }
  return out;
}
