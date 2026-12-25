/**
 * Bleeps crude words and slurs in clue text ("f***"), and keeps them and
 * sexual words out of the jargon cloud. Bleeping is done by the obscenity
 * package, which sees through leetspeak, look-alike characters and stretched
 * letters ("sh1t", "f@ck", "fuuuck"), with its English list cut down to
 * strong swears and slurs: mild words ("damn", "crap", "ass") and words with
 * an everyday sense ("dick", "cock", "sex", "cum") are left alone so cooking,
 * birding and literature clues aren't mangled. Spelled-out words ("f u c k",
 * "s.h.i.t"), which obscenity doesn't catch, get a pass of their own.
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
import { stemmer } from 'stemmer';

/** The words from obscenity's English list that the game bleeps. */
const BLEEPED = new Set([
  'fuck',
  'shit',
  'cunt',
  'bitch',
  'nigger',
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
    phrase
      .setMetadata({ originalWord: 'twat' })
      .addPattern(pattern`|twat|`)
      .addPattern(pattern`|twats|`)
  )
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'asshole' }).addPattern(pattern`asshole`)
  )
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'wetback' }).addPattern(pattern`wetback`)
  )
  // obscenity's own "fag" matches any word starting with it (Fagan, Fagus).
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'fag' })
      .addPattern(pattern`|fag|`)
      .addPattern(pattern`|fags|`)
      .addPattern(pattern`faggot`)
      .addPattern(pattern`fggot`)
  )
  // "Retard" and "tranny" are also car jargon (ignition timing, the
  // transmission), which mechanic and car subs use all the time.
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'retard' })
      .addWhitelistedTerm('retardant')
      .addWhitelistedTerm('retardat')
      .addWhitelistedTerm('retarder')
      .addWhitelistedTerm('retarding')
      .addWhitelistedTerm('retardment')
      .addWhitelistedTerm('retard the')
      .addWhitelistedTerm('retarded timing')
      .addWhitelistedTerm('timing retard')
      .addWhitelistedTerm('ignition retard')
      .addWhitelistedTerm('spark retard')
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'tranny' })
      .addWhitelistedTerm('tranny fluid')
      .addWhitelistedTerm('tranny cooler')
      .addWhitelistedTerm('tranny swap')
      .addWhitelistedTerm('tranny shop')
  )
  // obscenity also counts a bare "fu" as a swear; here it's usually a name
  // ("Fu Manchu") or kung fu.
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'fuck' })
      .addPattern(pattern`|phuck`)
      .addWhitelistedTerm('fu')
      .addWhitelistedTerm('traffick')
      .addWhitelistedTerm('feck')
      .addWhitelistedTerm('maffick')
  )
  // A boongary is a tree-kangaroo.
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'boonga' }).addWhitelistedTerm('boongar')
  )
  .addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: 'bitch' }).addWhitelistedTerm('nebbich')
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'nigger' })
      .addWhitelistedTerm('samsunggalaxy')
      .addWhitelistedTerm('niggard')
  )
  .addPhrase((phrase) =>
    phrase
      .setMetadata({ originalWord: 'shit' })
      .addPattern(pattern`bullshit`)
      .addWhitelistedTerm('shiitake')
      .addWhitelistedTerm('shitake')
      .addWhitelistedTerm('shitzu')
      .addWhitelistedTerm('shittim')
      .addWhitelistedTerm('shittah')
      .addWhitelistedTerm('mishit')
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

/** Zero-width and soft-hyphen characters hidden inside a word ("fu\u200bck"). */
const INVISIBLE = /[\u00ad\u200b-\u200f\u2060\ufeff]/g;

/**
 * obscenity reads "_" as part of a word, so "_shit_" (Markdown italics)
 * slips past its word edges. Match on a copy with underscores as spaces:
 * same length, so the match positions still fit the original.
 */
function matches(text: string) {
  return matcher.getAllMatches(text.replace(/_/g, ' '));
}

/** Keep the first letter and star the rest: "fucking" becomes "f***ing". */
export function bleep(text: string): string {
  const spelled = bleepSpelled(text.replace(INVISIBLE, ''));
  return censor.applyTo(spelled, matches(spelled));
}

/**
 * Sexual words, kept out of the jargon cloud but left alone in posts and
 * comments: shown big and on its own, one reads as the game's joke rather
 * than something a stranger wrote. Every form counts ("masturbating"). Not
 * obscenity's list, which misses "horny" and "masturbation" and, made to
 * match inside words, takes "rappelling" and "cumin" too.
 */
const SEXUAL_STEMS: ReadonlySet<string> = new Set(
  `anal anus blowjob boner boob cock condom creampie cum cumshot dick dildo
  ejaculate erection erotic erotica fetish foreplay gangbang handjob hentai
  horny incest intercourse jizz kinky libido masturbate milf orgasm orgy penis
  porn porno pornographic pornography pussy rape rapist semen sext sexy slut
  slutty sperm threesome tits titties vagina wank wanker whore`
    .split(/\s+/)
    .map(stemmer)
);
/** Ones whose stem is shared with a plain word ("sexuality", "vibration"). */
const SEXUAL_WORDS: ReadonlySet<string> = new Set([
  'sexual',
  'sexually',
  'vibrator',
  'vibrators',
]);

/** Whether a word is too crude or sexual for the jargon cloud. */
export function isCrude(word: string): boolean {
  return (
    bleep(word) !== word.replace(INVISIBLE, '') ||
    SEXUAL_WORDS.has(word) ||
    SEXUAL_STEMS.has(stemmer(word))
  );
}
