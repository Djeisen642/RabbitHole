/**
 * Text matching for guess suggestions. Kept apart from `pool.ts` so the
 * client can shape its query the same way without bundling the pool.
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

/** Shortest typed word that may have one wrong, missing, extra or swapped letter. */
export const TYPO_MIN_CHARS = 5;

/**
 * Edit distance where a swap of two neighbours counts as one edit
 * (optimal string alignment).
 */
export function editDistance(a: string, b: string): number {
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [i];
    for (let j = 1; j <= b.length; j++) row.push(i === 0 ? j : 0);
    rows.push(row);
  }
  const at = (i: number, j: number): number => rows[i]?.[j] ?? 0;
  for (let i = 1; i <= a.length; i++) {
    const row = rows[i];
    if (row === undefined) continue;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
        at(i - 1, j - 1) + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        best = Math.min(best, at(i - 2, j - 2) + 1);
      row[j] = best;
    }
  }
  return at(a.length, b.length);
}

/**
 * Whether `text` starts with `typed`, allowing one edit when `typed` has at
 * least TYPO_MIN_CHARS letters and `fuzzy` is set.
 */
export function startsLike(
  typed: string,
  text: string,
  fuzzy: boolean
): boolean {
  if (text.startsWith(typed)) return true;
  if (!fuzzy || typed.length < TYPO_MIN_CHARS) return false;
  for (const len of [typed.length - 1, typed.length, typed.length + 1]) {
    if (len <= text.length && editDistance(typed, text.slice(0, len)) <= 1)
      return true;
  }
  return false;
}

/**
 * Whether each typed word starts one of `words`, in order, each on a
 * different word. "mech key" matches ["mechanical", "keyboards"].
 */
export function wordsMatch(
  typed: readonly string[],
  words: readonly string[],
  fuzzy: boolean
): boolean {
  let from = 0;
  for (const t of typed) {
    let hit = -1;
    for (let i = from; i < words.length; i++) {
      if (startsLike(t, words[i] ?? '', fuzzy)) {
        hit = i;
        break;
      }
    }
    if (hit < 0) return false;
    from = hit + 1;
  }
  return true;
}
