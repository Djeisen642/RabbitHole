/**
 * Text shaping for guess suggestions: the query the client sends and the
 * words a name is split into for the search index in `pool.ts`. Kept apart
 * from `pool.ts` so the client can shape its query without bundling the pool.
 */
import { plainTyped } from './game/rules';

/**
 * The typed text as the suggest endpoint reads it: plainTyped, apostrophes
 * dropped ("what's" is "whats"), and any other run of characters a name
 * can't hold turned into one space, so word breaks survive ("eli5:" is
 * "eli5"). Also the key the client caches suggestions under.
 */
export function searchQuery(input: string): string {
  return plainTyped(input)
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * The words of a name or alias: split on spaces, dashes, underscores,
 * camelCase and letter-digit boundaries, then lowercased.
 * "MechanicalKeyboards" gives ["mechanical", "keyboards"].
 */
export function wordsOf(spelling: string): string[] {
  return spelling
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter((w) => w !== '');
}
