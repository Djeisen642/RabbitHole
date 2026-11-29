/**
 * Text shaping for guess suggestions: the query the client sends and the
 * words a name is split into for the search index in `pool.ts`. Kept apart
 * from `pool.ts` so the client can shape its query without bundling the pool.
 */

/**
 * The typed text as the suggest endpoint reads it: lowercase, no `r/`, and
 * spaces, dashes and underscores collapsed to single spaces, so word breaks
 * survive. Also the key the client caches suggestions under.
 */
export function searchQuery(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^\/?r\//, '')
    .replace(/[\s_-]+/g, ' ')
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
