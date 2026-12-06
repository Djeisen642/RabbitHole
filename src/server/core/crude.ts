/**
 * Bleeps crude words and slurs in clue text ("f***"), and keeps them out of
 * the jargon cloud. Matching is done by the obscenity package, which sees
 * through leetspeak, look-alike characters and stretched letters ("sh1t",
 * "f@ck", "fuuuck"), with its English list cut down to strong swears and
 * slurs: mild words ("damn", "crap", "ass") and words with an everyday sense
 * ("dick", "cock", "sex", "cum") are left alone so cooking, birding and
 * literature clues aren't mangled. Spelled-out words ("f u c k", "s.h.i.t"),
 * which obscenity doesn't catch, get a pass of their own.
 */
import {
  DataSet,
  RegExpMatcher,
  TextCensor,
  asteriskCensorStrategy,
  englishDataset,
  englishRecommendedTransformers,
  keepStartCensorStrategy,
  pattern,
} from 'obscenity';

/** The words from obscenity's English list that the game bleeps. */
const BLEEPED = new Set([
  'fuck',
  'shit',
  'cunt',
  'bitch',
  'twat',
  'nigger',
  'fag',
  'kike',
  'retard',
  'tranny',
  'abeed',
  'africoon',
  'arabush',
  'boonga',
  'chingchong',
]);

const dataset = new DataSet<{ originalWord: string }>()
  .addAll(englishDataset)
  .removePhrasesIf(
    (phrase) => !BLEEPED.has(phrase.metadata?.originalWord ?? '')
  )
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'asshole' }).addPattern(pattern`asshole`)
  )
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'wetback' }).addPattern(pattern`wetback`)
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'retard' })
      .addWhitelistedTerm('retardant')
      .addWhitelistedTerm('retardation')
  )
  // obscenity also counts a bare "fu" as a swear; here it's usually a name
  // ("Fu Manchu") or kung fu.
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'fuck' }).addWhitelistedTerm('fu')
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'nigger' })
      .addWhitelistedTerm('samsunggalaxy')
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'shit' })
      .addWhitelistedTerm('shiitake')
      .addWhitelistedTerm('shitake')
  );

const matcher = new RegExpMatcher({
  ...dataset.build(),
  ...englishRecommendedTransformers,
});

const censor = new TextCensor().setStrategy(
  keepStartCensorStrategy(asteriskCensorStrategy())
);

/** Words people spell out letter by letter to get past filters. */
const SPELLED = ['fuck', 'shit', 'cunt', 'bitch', 'nigger', 'faggot', 'retard'];

/** A letter, or the digits and symbols commonly typed in its place. */
const LOOKALIKES: Record<string, string> = {
  a: 'a@4',
  e: 'e3',
  i: 'i1!|',
  o: 'o0',
  s: 's$5',
  t: 't7+',
  g: 'g9',
};

function letterClass(letter: string): string {
  const chars = LOOKALIKES[letter] ?? letter;
  return `[${chars.replace(/[\\\]^-]/g, '\\$&')}]`;
}

/**
 * "f u c k", "f.u.c.k", "s-h-1-t": every letter on its own, with a space,
 * dot, dash, underscore or star between each pair. Requiring a gap between
 * every letter keeps run-together text ("his hit") from matching.
 */
const SPELLED_OUT = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${SPELLED.map((word) =>
    Array.from(word, letterClass).join('[\\s._*-]{1,3}')
  ).join('|')})(?![\\p{L}\\p{N}])`,
  'giu'
);

/** Keep the first letter and star every other letter, digit or symbol. */
function bleepSpelled(text: string): string {
  return text.replace(
    SPELLED_OUT,
    (match) => match.charAt(0) + match.slice(1).replace(/[^\s._-]/g, '*')
  );
}

/** Keep the first letter and star the rest: "fucking" becomes "f***ing". */
export function bleep(text: string): string {
  const spelled = bleepSpelled(text);
  return censor.applyTo(spelled, matcher.getAllMatches(spelled));
}

/** Whether a single word is one the game bleeps. */
export function isCrude(word: string): boolean {
  return matcher.hasMatch(word) || bleepSpelled(word) !== word;
}
