import { describe, expect, it } from 'vitest';
import { normalizeSubreddit } from '../../shared/game/rules';
import { TOP_SUBS } from '../../shared/top-subs-data';
import { BLOCKED_SUBS } from './blocked-subs';

describe('BLOCKED_SUBS', () => {
  it('are all left out of the generated list', () => {
    const blocked = new Set(BLOCKED_SUBS.map(normalizeSubreddit));
    for (const [name] of TOP_SUBS)
      expect(blocked.has(normalizeSubreddit(name)), name).toBe(false);
  });
});
