/**
 * Bleeps crude words and slurs in clue text ("f******"), and keeps them out
 * of the jargon cloud. The list is short on purpose: strong swears and slurs
 * only, matched as whole words with their usual endings, so everyday words
 * that merely contain one ("Scunthorpe", "shiitake", "Dickens") are left
 * alone. Mild words like "damn" or "crap" are not bleeped.
 */

const CRUDE: readonly RegExp[] = [
  // No English word contains "fuck" innocently, so any word with it goes.
  /[a-z]*fuck[a-z]*/,
  /[a-z]*shit(s|ty|tier|tiest|ter|ters|ting|ted|head|heads|show|post|posts|posting)?/,
  /cunts?/,
  /bitch(es|ed|ing|y)?/,
  /assholes?/,
  /twats?/,
  /niggers?/,
  /niggas?/,
  /faggots?/,
  /fags?/,
  /retards?/,
  /retarded/,
  /trann(y|ies)/,
  /kikes?/,
  /wetbacks?/,
];

const WORD = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${CRUDE.map((r) => r.source).join('|')})(?![\\p{L}\\p{N}])`,
  'giu'
);
const WHOLE = new RegExp(`^(?:${CRUDE.map((r) => r.source).join('|')})$`, 'iu');

/** Keep the first letter and star the rest: "fucking" becomes "f******". */
export function bleep(text: string): string {
  return text.replace(
    WORD,
    (word) => word.charAt(0) + '*'.repeat(word.length - 1)
  );
}

/** Whether a single word is one the game bleeps. */
export function isCrude(word: string): boolean {
  return WHOLE.test(word);
}
