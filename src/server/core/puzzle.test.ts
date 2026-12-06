import { describe, expect, it } from 'vitest';
import { CURATED, POOL, findEntry } from '../../shared/pool';
import type { PoolCategory, PoolEntry } from '../../shared/pool';
import { MOCK_SALT, createMockDeps } from './mock/mock-deps';
import type { MockDeps } from './mock/mock-deps';
import { MOCK_POOL, createMockSource } from './mock/mock-source';
import type { MockSource } from './mock/mock-source';
import {
  POOL_CHECK_KEEP_DAYS,
  POOL_CHECK_STALE_MS,
  readPoolCheck,
  runPoolCheckBatch,
  startPoolCheck,
} from './pool-check';
import { addDays, dayNumber } from '../../shared/game/day';
import { buildPuzzle, checkSub } from './puzzle-build';
import {
  CATEGORY_GAP_DAYS,
  REUSE_DAYS,
  categoryOrder,
  pickOrder,
  pickPuzzle,
  pickSalt,
  randomSalt,
  recentCategoriesOf,
  runDailyPick,
} from './puzzle-pick';
import { LIVE_CHECK_MS, servePastPuzzle, servePuzzle } from './puzzle-serve';
import { PUZZLE_KEEP_DAYS } from './keep';
import {
  keepRecentPuzzles,
  loadPuzzle,
  parseStoredPuzzle,
  puzzleKey,
  savePuzzle,
} from './puzzle-store';
import { clueView } from './puzzle-view';

const NOW = new Date('2026-11-25T15:00:00Z');
const mockDeps = () => createMockDeps({ now: NOW, quiet: true });
const entry = (name: string): PoolEntry => {
  const found = findEntry(name, CURATED);
  if (!found) throw new Error(`no pool entry ${name}`);
  return found;
};

/** Build a puzzle for a pool name, failing the test if it can't. */
async function build(source: MockSource, name: string) {
  const built = await buildPuzzle(source, entry(name));
  if (!('puzzle' in built)) throw new Error(built.problem);
  return built.puzzle;
}

/** Run a pool check to the end, a batch at a time. */
async function checkAll(deps: MockDeps, size?: number): Promise<void> {
  let progress = await runPoolCheckBatch(deps, '2026-11-25', size);
  while (!progress.done)
    progress = await runPoolCheckBatch(deps, '2026-11-25', size);
}

describe('pickOrder', () => {
  it('is the same for the same date and differs between dates', () => {
    const order = (date: string) =>
      pickOrder(POOL, date, new Set(), MOCK_SALT).map((e) => e.name);
    const a = order('2026-12-01');
    expect(a).toEqual(order('2026-12-01'));
    expect(a).not.toEqual(order('2026-12-02'));
    expect(a).toHaveLength(POOL.length);
  });

  it('depends on the secret salt, not just the date', () => {
    const order = (salt: string) =>
      pickOrder(POOL, '2026-12-01', new Set(), salt).map((e) => e.name);
    expect(order('salt-a')).not.toEqual(order('salt-b'));
  });

  it('leaves out recently used subs', () => {
    const order = pickOrder(
      POOL,
      '2026-12-01',
      new Set(['breadit', 'canada']),
      MOCK_SALT
    );
    expect(order.map((e) => e.name)).not.toContain('Breadit');
    expect(order.map((e) => e.name)).not.toContain('canada');
  });
});

describe('spreading picks across categories', () => {
  it('tilts first picks away from the biggest categories', () => {
    const sizes = new Map<PoolCategory, number>();
    for (const e of POOL)
      sizes.set(e.category, (sizes.get(e.category) ?? 0) + 1);
    const counts = new Map<string, number>();
    let date = '2027-01-01';
    const days = 2000;
    for (let i = 0; i < days; i += 1) {
      const first = categoryOrder(sizes, date, MOCK_SALT)[0];
      if (first) counts.set(first, (counts.get(first) ?? 0) + 1);
      date = addDays(date, 1);
    }
    const share = (...names: string[]) =>
      names.reduce((sum, n) => sum + (counts.get(n) ?? 0), 0) / days;
    // Work and life are a third of the pool but well under that of picks.
    expect(share('work', 'life')).toBeLessThan(0.26);
    expect(share('sports', 'animals', 'nature')).toBeGreaterThan(0.04);
    expect(counts.size).toBe(sizes.size);
  });

  it(`tries other categories before the last ${String(CATEGORY_GAP_DAYS)} days'`, () => {
    const recent = new Set(['work', 'life'] as const);
    const order = pickOrder(POOL, '2026-12-01', new Set(), MOCK_SALT, recent);
    const others = new Set(
      POOL.map((e) => e.category).filter((c) => c !== 'work' && c !== 'life')
    );
    // One sub from each other category comes first, one category apiece.
    const head = order.slice(0, others.size).map((e) => e.category);
    expect(new Set(head)).toEqual(others);
    expect(order).toHaveLength(POOL.length);
  });

  it('reads recent categories from the days just before', () => {
    const day = dayNumber('2026-12-10');
    const used = [
      { member: 'cooking', score: day - 1 },
      { member: 'ultralight', score: day - CATEGORY_GAP_DAYS - 1 },
      { member: 'dogtraining', score: day },
    ];
    expect([...recentCategoriesOf(POOL, used, '2026-12-10')]).toEqual(['food']);
  });
});

describe('checkSub against the mock source', () => {
  const deps = mockDeps();

  it('passes a healthy sub and samples its good titles', async () => {
    const check = await checkSub(deps.source, entry('Breadit'));
    expect(check.ok).toBe(true);
    expect(check.goodPosts).toBe(2);
    expect(check.sampleTitles.length).toBeLessThanOrEqual(3);
    expect(check.sampleTitles.join(' ')).not.toMatch(/breadit/i);
  });

  it('fails a sub that does not exist', async () => {
    const check = await checkSub(deps.source, {
      name: 'NoSuchSubHere',
      aliases: [],
      category: 'hobby',
    });
    expect(check).toMatchObject({ ok: false, problem: 'not found' });
  });

  it('fails a sub under the member minimum', async () => {
    const check = await checkSub(deps.source, entry('Lightbulb'));
    expect(check.ok).toBe(false);
    expect(check.problem).toMatch(/members/);
  });

  it('survives a source that throws', async () => {
    const broken = mockDeps();
    broken.source.subredditFacts = () => Promise.reject(new Error('boom'));
    const check = await checkSub(broken.source, entry('Breadit'));
    expect(check).toMatchObject({ ok: false, problem: 'not found' });
  });
});

describe('buildPuzzle', () => {
  it('builds every clue from a good sub', async () => {
    const deps = mockDeps();
    const puzzle = await build(deps.source, 'Breadit');
    expect(puzzle.answer).toBe('Breadit');
    expect(puzzle.hasCustomIcon).toBe(true);
    expect(puzzle.candidates.map((c) => c.postId)).toEqual([
      't3_mockbr1',
      't3_mockbr2',
    ]);
    expect(puzzle.candidates[0]?.topComment.body).toMatch(/scoring angle/);
    expect(puzzle.candidates[0]?.postAuthor).toBe('example_poster');
    expect(puzzle.candidates[0]?.commentAuthor).toBe('example_user_1');
    expect(puzzle.about).toMatch(
      /^Welcome to r\/\?{5}! A place to share your loaves/
    );
    expect(puzzle.about).not.toMatch(/wiki\)|https?:|\*\*/);
    expect(puzzle.jargon.length).toBeGreaterThanOrEqual(3);
    expect(puzzle.jargon).toContain('crumb');
    expect(puzzle.stats).toEqual({ subscribers: 1_240_000, createdYear: 2011 });
  });

  it("takes the top-post clue from another post than today's", async () => {
    const deps = mockDeps();
    const puzzle = await build(deps.source, 'Breadit');
    const top = puzzle.topPost;
    expect(top).not.toBeNull();
    expect(top?.title).not.toMatch(/breadit/i);
    const shown = puzzle.candidates.map((c) => c.post.title);
    expect(shown).not.toContain(top?.title);
    // Who wrote it is kept for the credit line, never sent with the clue.
    const candidate = puzzle.candidates[0];
    if (!candidate) throw new Error('no candidate');
    expect(
      Object.keys(
        clueView('topPost', { date: '2026-11-25', ...puzzle }, candidate)
      ).sort()
    ).toEqual(['createdAt', 'kind', 'score', 'title']);
  });

  it('still builds, with no top post, when the all-time read fails', async () => {
    const deps = mockDeps();
    const real = deps.source.topPosts.bind(deps.source);
    deps.source.topPosts = (sub, timeframe, limit) =>
      timeframe === 'all'
        ? Promise.reject(new Error('boom'))
        : real(sub, timeframe, limit);
    const puzzle = await build(deps.source, 'Breadit');
    expect(puzzle.topPost).toBeNull();
  });

  it('reads puzzles stored before the top-post clue, showing stats', async () => {
    const deps = mockDeps();
    const puzzle = await build(deps.source, 'Breadit');
    const { topPost: _dropped, ...old } = puzzle;
    const parsed = parseStoredPuzzle(
      JSON.stringify({ date: '2026-11-25', ...old })
    );
    expect(parsed?.topPost).toBeNull();
    const candidate = parsed?.candidates[0];
    if (!parsed || !candidate) throw new Error('no puzzle');
    expect(clueView('topPost', parsed, candidate).kind).toBe('stats');
    expect(clueView('stats', parsed, candidate)).toEqual({
      kind: 'stats',
      subscribers: 1_240_000,
      createdYear: 2011,
    });
  });

  it('credits no one for a deleted account or a puzzle stored before authors', async () => {
    const deps = mockDeps();
    const real = createMockSource();
    deps.source.topPosts = async (sub, timeframe, limit) =>
      (await real.topPosts(sub, timeframe, limit)).map((p) => ({
        ...p,
        author: '[deleted]',
      }));
    const puzzle = await build(deps.source, 'Breadit');
    expect(puzzle.candidates[0]?.postAuthor).toBeNull();
    expect(puzzle.candidates[0]?.commentAuthor).toBe('example_user_1');
    expect(puzzle.topPost?.author).toBeNull();
    expect(puzzle.topPost?.id).not.toBeNull();

    const old = {
      ...puzzle,
      date: '2026-11-25',
      candidates: puzzle.candidates.map(
        ({ postAuthor: _p, commentAuthor: _c, ...c }) => c
      ),
    };
    const parsed = parseStoredPuzzle(JSON.stringify(old));
    expect(parsed?.candidates[0]?.postAuthor).toBeNull();
    expect(parsed?.candidates[0]?.commentAuthor).toBeNull();

    // A top post stored before its id and author were kept still shows as
    // a clue, with nothing to credit.
    const top = puzzle.topPost;
    if (!top) throw new Error('no top post');
    const { id: _i, author: _a, ...oldTop } = top;
    const parsedTop = parseStoredPuzzle(
      JSON.stringify({ ...old, topPost: oldTop })
    )?.topPost;
    expect(parsedTop).toMatchObject({
      title: top.title,
      id: null,
      author: null,
    });
  });

  it('leaves the founding year out when Reddit gives no date', async () => {
    const deps = mockDeps();
    const real = deps.source.subredditFacts.bind(deps.source);
    deps.source.subredditFacts = async (name) => {
      const facts = await real(name);
      return facts && { ...facts, createdAt: null };
    };
    const puzzle = await build(deps.source, 'Breadit');
    expect(puzzle.stats).toEqual({
      subscribers: 1_240_000,
      createdYear: null,
    });
    // An unknown year survives the trip through Redis.
    const stored = JSON.stringify({ date: '2026-11-25', ...puzzle });
    expect(parseStoredPuzzle(stored)?.stats.createdYear).toBeNull();
  });

  it('takes no jargon from NSFW, spoiler or removed post titles', async () => {
    const deps = mockDeps();
    const real = createMockSource();
    deps.source.topPosts = async (sub, timeframe, limit) => {
      const posts = await real.topPosts(sub, timeframe, limit);
      const base = posts[0];
      if (!base) return posts;
      // Each hidden word appears twice, so it would rank as jargon.
      const extra = (id: string, title: string, over: object) => ({
        ...base,
        id,
        title,
        ...over,
      });
      return [
        ...posts,
        extra('t3_x1', 'Zzlewdword zzlewdword again', { nsfw: true }),
        extra('t3_x2', 'Zzlewdword zzlewdword more', { nsfw: true }),
        extra('t3_x3', 'Zzspoilerword reveal', { spoiler: true }),
        extra('t3_x4', 'Zzspoilerword reveal', { spoiler: true }),
        extra('t3_x5', 'Zzremovedword gone', { removed: true }),
        extra('t3_x6', 'Zzremovedword gone', { removed: true }),
      ];
    };
    const puzzle = await build(deps.source, 'Breadit');
    const words = puzzle.jargon.join(' ');
    expect(words).not.toMatch(/zzlewdword|zzspoilerword|zzremovedword/);
    expect(puzzle.jargon.length).toBeGreaterThanOrEqual(3);
  });

  it('skips news posts on a news-heavy sub', async () => {
    const strict = await build(mockDeps().source, 'canada');
    expect(strict.candidates.map((c) => c.postId)).toEqual(['t3_mockca1']);
  });

  it('marks a sub without a custom icon', async () => {
    const deps = mockDeps();
    expect((await build(deps.source, 'houseplants')).hasCustomIcon).toBe(false);
  });
});

describe('pickPuzzle', () => {
  it('moves on from subs that fail a check', async () => {
    const deps = mockDeps();
    deps.pool = [
      { name: 'NoSuchSubHere', aliases: [], category: 'hobby' },
      entry('Lightbulb'),
      entry('castiron'),
    ];
    const picked = await pickPuzzle(deps, '2026-12-03');
    expect(picked?.answer).toBe('castiron');
    expect(deps.logs.filter((l) => l.includes('skipped'))).toHaveLength(2);
  });

  it('uses every usable sub once before repeating any', async () => {
    const deps = mockDeps();
    const seen = new Set<string>();
    for (let d = 1; d <= MOCK_POOL.length; d += 1) {
      const p = await pickPuzzle(deps, `2026-12-${String(d).padStart(2, '0')}`);
      if (!p) break;
      expect(seen.has(p.answer)).toBe(false);
      seen.add(p.answer);
    }
    // Lightbulb is too small, so one fixture sub never gets picked.
    expect(seen.size).toBe(MOCK_POOL.length - 1);
  });

  it(`can pick a sub again ${String(REUSE_DAYS)} days later, not sooner`, async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    expect((await pickPuzzle(deps, '2026-12-01'))?.answer).toBe('Breadit');
    expect(await pickPuzzle(deps, addDays('2026-12-01', REUSE_DAYS - 1))).toBe(
      null
    );
    expect(
      (await pickPuzzle(deps, addDays('2026-12-01', REUSE_DAYS)))?.answer
    ).toBe('Breadit');
  });
});

describe('runDailyPick and servePuzzle', () => {
  it('stores today and tomorrow, and keeps an existing pick', async () => {
    const deps = mockDeps();
    const first = await runDailyPick(deps, '2026-11-25');
    expect(first.map((p) => p.date)).toEqual(['2026-11-25', '2026-11-26']);
    expect(first.every((p) => p.fresh)).toBe(true);
    const again = await runDailyPick(deps, '2026-11-25');
    expect(again[0]?.answer).toBe(first[0]?.answer);
    expect(again[0]?.fresh).toBe(false);
    const stored = await deps.store.hGet('puzzle:2026-11-25', 'data');
    expect(stored && parseStoredPuzzle(stored)?.answer).toBe(first[0]?.answer);
  });

  it('falls back to the next candidate when the post is removed', async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    await runDailyPick(deps, '2026-11-25');
    const before = await servePuzzle(deps, '2026-11-25');
    expect(before?.candidate.postId).toBe('t3_mockbr1');

    deps.source.removePost('t3_mockbr1');
    // Within the check window the cached answer stands.
    expect((await servePuzzle(deps, '2026-11-25'))?.candidate.postId).toBe(
      't3_mockbr1'
    );
    deps.setNow(new Date(NOW.getTime() + LIVE_CHECK_MS));
    expect((await servePuzzle(deps, '2026-11-25'))?.candidate.postId).toBe(
      't3_mockbr2'
    );
    // The gone post is dropped from Redis, not just skipped.
    const stored = await loadPuzzle(deps, '2026-11-25');
    expect(stored?.active).toBe(0);
    expect(stored?.puzzle.candidates.map((c) => c.postId)).toEqual([
      't3_mockbr2',
    ]);
    const raw = await deps.store.hGet('puzzle:2026-11-25', 'data');
    expect(raw).not.toContain('t3_mockbr1');
  });

  it('falls back the same way when the top comment is deleted', async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    await runDailyPick(deps, '2026-11-25');
    const before = await servePuzzle(deps, '2026-11-25');
    const commentId = before?.candidate.commentId;
    const commentBody = before?.candidate.topComment.body;
    if (!commentId || !commentBody) throw new Error('no comment id stored');

    deps.source.removeComment(commentId);
    deps.setNow(new Date(NOW.getTime() + LIVE_CHECK_MS));
    const after = await servePuzzle(deps, '2026-11-25');
    expect(after?.candidate.postId).toBe('t3_mockbr2');
    const raw = await deps.store.hGet('puzzle:2026-11-25', 'data');
    expect(raw).not.toContain(commentId);
    expect(raw).not.toContain(commentBody);
  });

  it('makes one liveness read when many players arrive at once', async () => {
    const deps = mockDeps();
    await runDailyPick(deps, '2026-11-25');
    deps.setNow(new Date(NOW.getTime() + LIVE_CHECK_MS));
    const served = await Promise.all(
      Array.from({ length: 50 }, () => servePuzzle(deps, '2026-11-25'))
    );
    expect(served.every((s) => s !== null)).toBe(true);
    expect(deps.source.calls.isPostLive).toBe(1);
    expect(deps.source.calls.isCommentLive).toBe(1);
  });

  it('runs one on-demand pick for a burst of players, and retries after the lock expires', async () => {
    const deps = mockDeps();
    const real = createMockSource();
    let redditDown = true;
    deps.source.subredditFacts = (name) =>
      redditDown ? Promise.resolve(null) : real.subredditFacts(name);
    const first = await Promise.all(
      Array.from({ length: 20 }, () => servePuzzle(deps, '2026-11-25'))
    );
    expect(first.every((s) => s === null)).toBe(true);
    // One pick ran, trying MAX_SUB_ATTEMPTS subs; the rest saw the lock.
    expect(deps.logs.filter((l) => l.includes('no sub worked'))).toHaveLength(
      1
    );
    redditDown = false;
    // A failed pick leaves the lock to expire, then the next request picks.
    expect(await servePuzzle(deps, '2026-11-25')).toBeNull();
    deps.setNow(new Date(NOW.getTime() + 121_000));
    expect((await servePuzzle(deps, '2026-11-25'))?.puzzle.date).toBe(
      '2026-11-25'
    );
  });

  it('keeps the same community when every stored post is gone', async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    await runDailyPick(deps, '2026-11-25');
    deps.pool = MOCK_POOL;
    // Keep one stored candidate, then take it down on Reddit.
    const loaded = await loadPuzzle(deps, '2026-11-25');
    if (!loaded) throw new Error('no puzzle');
    await savePuzzle(deps, {
      ...loaded.puzzle,
      candidates: loaded.puzzle.candidates.slice(0, 1),
    });
    deps.source.removePost('t3_mockbr1');
    deps.setNow(new Date(NOW.getTime() + LIVE_CHECK_MS));

    const served = await servePuzzle(deps, '2026-11-25');
    // Players mid-round keep the same answer; only the post changes.
    expect(served?.puzzle.answer).toBe('Breadit');
    expect(served?.candidate.postId).toBe('t3_mockbr2');
    expect(served?.puzzle.about).toEqual(loaded.puzzle.about);
  });

  it('picks another community when the old one has no posts left', async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    await runDailyPick(deps, '2026-11-25');
    deps.pool = MOCK_POOL;
    deps.source.removePost('t3_mockbr1');
    deps.source.removePost('t3_mockbr2');
    deps.setNow(new Date(NOW.getTime() + LIVE_CHECK_MS));
    const served = await servePuzzle(deps, '2026-11-25');
    expect(served?.puzzle.answer).toBeDefined();
    expect(served?.puzzle.answer).not.toBe('Breadit');
  });

  it('expires a puzzle a year after its date', async () => {
    const deps = mockDeps();
    await runDailyPick(deps, '2026-11-25');
    const day = 86_400_000;
    deps.setNow(new Date(NOW.getTime() + PUZZLE_KEEP_DAYS * day));
    expect(await loadPuzzle(deps, '2026-11-25')).not.toBeNull();
    deps.setNow(new Date(NOW.getTime() + (PUZZLE_KEEP_DAYS + 1) * day));
    expect(await loadPuzzle(deps, '2026-11-25')).toBeNull();
  });

  it('gives puzzles stored under the old 3 days the full year', async () => {
    const deps = mockDeps();
    await runDailyPick(deps, '2026-11-25');
    const day = 86_400_000;
    // As stored before: gone 3 days after its date.
    await deps.store.expire(puzzleKey('2026-11-25'), (4 * day) / 1000);
    deps.setNow(new Date(NOW.getTime() + 2 * day));
    await keepRecentPuzzles(deps, '2026-11-27');
    deps.setNow(new Date(NOW.getTime() + 30 * day));
    expect(await loadPuzzle(deps, '2026-11-25')).not.toBeNull();
  });
});

describe('servePastPuzzle', () => {
  it('serves an earlier day as stored, never picking one', async () => {
    const deps = mockDeps();
    await runDailyPick(deps, '2026-11-25');
    const today = await servePuzzle(deps, '2026-11-25');
    deps.setNow(new Date(NOW.getTime() + 2 * 86_400_000));
    const past = await servePastPuzzle(deps, '2026-11-25');
    expect(past?.puzzle.answer).toBe(today?.puzzle.answer);
    expect(await servePastPuzzle(deps, '2026-11-20')).toBeNull();
    expect(await loadPuzzle(deps, '2026-11-20')).toBeNull();
  });

  it('is null once every post is gone, rather than a new community', async () => {
    const deps = mockDeps();
    deps.pool = [entry('Breadit')];
    await runDailyPick(deps, '2026-11-25');
    deps.pool = MOCK_POOL;
    deps.source.removePost('t3_mockbr1');
    deps.source.removePost('t3_mockbr2');
    deps.setNow(new Date(NOW.getTime() + 2 * 86_400_000));
    expect(await servePastPuzzle(deps, '2026-11-25')).toBeNull();
    expect((await loadPuzzle(deps, '2026-11-25'))?.puzzle.answer).toBe(
      'Breadit'
    );
  });
});

describe('the pick salt', () => {
  it('is made once, and concurrent first runs agree on it', async () => {
    const deps = mockDeps();
    let made = 0;
    deps.newSalt = () => {
      made += 1;
      return `salt-${String(made)}`;
    };
    const salts = await Promise.all([
      pickSalt(deps),
      pickSalt(deps),
      pickSalt(deps),
    ]);
    expect(new Set(salts).size).toBe(1);
    expect(await pickSalt(deps)).toBe(salts[0]);
    expect(await deps.store.get('pick-salt')).toBe(salts[0]);
  });

  it('is 128 random bits on Reddit', () => {
    expect(randomSalt()).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSalt()).not.toBe(randomSalt());
  });
});

describe('the first stored pick wins', () => {
  it('keeps one answer when the nightly and an on-demand pick race', async () => {
    const nightly = mockDeps();
    // A second request with its own view of the pool shares the store.
    const onDemand = mockDeps();
    onDemand.store = nightly.store;
    nightly.pool = [entry('Breadit')];
    onDemand.pool = [entry('castiron')];
    const [a, b] = await Promise.all([
      pickPuzzle(nightly, '2026-11-25'),
      pickPuzzle(onDemand, '2026-11-25'),
    ]);
    expect(a?.answer).toBeDefined();
    expect(b?.answer).toBe(a?.answer);
    expect((await loadPuzzle(nightly, '2026-11-25'))?.puzzle.answer).toBe(
      a?.answer
    );
    // The loser's sub isn't marked as used.
    const loser = a?.answer === 'Breadit' ? 'castiron' : 'breadit';
    expect(await nightly.store.zScore('used-subs', loser)).toBeUndefined();
  });
});

describe('pool check', () => {
  it('checks the whole pool in batches and stores the results', async () => {
    const deps = mockDeps();
    let queued = 0;
    deps.scheduleNextPoolCheck = () => {
      queued += 1;
      return Promise.resolve();
    };
    expect(await runPoolCheckBatch(deps, '2026-11-25', 4)).toMatchObject({
      checked: 4,
      done: false,
    });
    await checkAll(deps, 4);
    // Every batch but the last queues the next one.
    expect(queued).toBe(Math.ceil(MOCK_POOL.length / 4) - 1);
    const report = await readPoolCheck(deps, '2026-11-25');
    expect(report.done).toBe(true);
    expect(report.results).toHaveLength(MOCK_POOL.length);
    expect(report.results[0]).toMatchObject({ name: 'Lightbulb', ok: false });
    expect(report.results.filter((r) => r.ok)).toHaveLength(
      MOCK_POOL.length - 1
    );
  });

  it('starts over when a new check is started after the last one finished', async () => {
    const deps = mockDeps();
    await checkAll(deps, 4);
    const restarted = await startPoolCheck(deps, '2026-11-25');
    expect(restarted.started).toBe(true);
    expect(restarted.checked).toBe(Math.min(10, MOCK_POOL.length));
  });

  it('will not start a second check while one is running', async () => {
    const deps = mockDeps();
    await runPoolCheckBatch(deps, '2026-11-25', 2);
    const busy = await startPoolCheck(deps, '2026-11-25');
    expect(busy).toMatchObject({ started: false, checked: 2 });
    // Two starts at the same moment: only one runs.
    const fresh = mockDeps();
    const both = await Promise.all([
      startPoolCheck(fresh, '2026-11-25'),
      startPoolCheck(fresh, '2026-11-25'),
    ]);
    expect(both.filter((p) => p.started)).toHaveLength(1);
  });

  it('starts again once a running check has gone quiet', async () => {
    const deps = mockDeps();
    await runPoolCheckBatch(deps, '2026-11-25', 2);
    deps.setNow(new Date(NOW.getTime() + POOL_CHECK_STALE_MS));
    expect((await startPoolCheck(deps, '2026-11-25')).started).toBe(true);
  });

  it('leaves out sample titles of today and tomorrow’s answers', async () => {
    const deps = mockDeps();
    const picks = await runDailyPick(deps, '2026-11-25');
    const answers = picks.map((p) => p.answer);
    await checkAll(deps);
    const report = await readPoolCheck(deps, '2026-11-25');
    for (const r of report.results) {
      if (answers.includes(r.name)) expect(r.sampleTitles).toEqual([]);
      else if (r.ok) expect(r.sampleTitles.length).toBeGreaterThan(0);
    }
  });

  it('expires a few days after its date', async () => {
    const deps = mockDeps();
    await runPoolCheckBatch(deps, '2026-11-25', 2);
    deps.setNow(
      new Date(NOW.getTime() + (POOL_CHECK_KEEP_DAYS + 1) * 86_400_000)
    );
    expect((await readPoolCheck(deps, '2026-11-25')).results).toEqual([]);
  });
});
