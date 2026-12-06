import { describe, expect, it } from 'vitest';
import { normalizeSubreddit } from './game/rules';
import { SUGGEST_MIN_CHARS, TOPIC_MIN, suggest } from './pool';
import { POOL_TOPICS } from './pool-topics';

// About 3,000 searches: a second here, several on a phone. So `npm test`
// (and with it `npm run deploy`) leaves this file out, and CI runs it with
// `npm run test:sweep`.
describe('topic search', () => {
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
  });
});
