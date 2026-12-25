/**
 * Content filters and clue building for the daily picker. Pure functions:
 * no Reddit or Redis calls, so every rule here is unit tested.
 */
import Sentiment from 'sentiment';
import { stemmer } from 'stemmer';
import { normalizeSubreddit } from '../../shared/game/rules';
import { isCrude } from './crude';
import { EVERYDAY_WORDS } from './everyday-words-data';
import type { PoolEntry } from '../../shared/pool';
import type { SourceComment, SourcePost, SubredditFacts } from './source';
import { shortForms, spelledOut } from '../../shared/pool-meanings';

/** A community needs this many members to be a fair puzzle. */
export const MIN_SUBSCRIBERS = 10_000;
/** Text posts a community needs in its month of top posts. */
export const MIN_TEXT_POSTS = 3;
/** Readable length for the post card. */
export const MIN_TITLE_CHARS = 10;
export const MAX_TITLE_CHARS = 300;
export const MIN_BODY_CHARS = 80;
export const MAX_BODY_CHARS = 1500;
/**
 * A post with no body (the whole thought is in the title, as on
 * r/Showerthoughts) still counts if the title alone is this long.
 */
export const MIN_TITLE_ONLY_CHARS = 40;
/** Readable length for the top-comment clue. */
export const MIN_COMMENT_WORDS = 6;
/** Longer comments are truncated to this many words, not rejected. */
export const MAX_COMMENT_WORDS = 30;
/**
 * And to this many characters, since 30 words with a long link or two can
 * still fill the screen.
 */
export const MAX_COMMENT_CHARS = 400;

const MASK = '?????';

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A string's space-separated words, empty entries dropped. */
const words = (s: string): string[] =>
  s.split(/\s+/).filter((w) => w.length > 0);
const wordCount = (s: string): number => words(s).length;

/**
 * At most `maxWords` words and `maxChars` characters, cut at a word break
 * where there is one, with an ellipsis if anything was cut.
 */
function truncateComment(
  s: string,
  maxWords: number,
  maxChars: number
): string {
  const all = words(s);
  const byWords = all.length <= maxWords ? s : all.slice(0, maxWords).join(' ');
  if (byWords.length <= maxChars) return byWords === s ? s : `${byWords}…`;
  const cut = byWords.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Every way a post could name the answer: the sub's name and aliases as whole
 * words. A multi-word alias matches with any separator or none, so "cast
 * iron" also catches "cast-iron" and "castiron".
 */
function giveawayPattern(entry: PoolEntry): RegExp {
  return new RegExp(
    `(\\/?r\\/)?(?<![a-z0-9])(?:${giveawayTerms(entry)})(?![a-z0-9])`,
    'gi'
  );
}

/** Whether text names the answer (its name or any alias, with or without r/). */
export function containsGiveaway(text: string, entry: PoolEntry): boolean {
  if (giveawayPattern(entry).test(text)) return true;
  // Long names glued into other words ("#castironcooking") still count.
  const name = normalizeSubreddit(entry.name);
  return name.length >= 8 && normalizeSubreddit(text).includes(name);
}

/** The answer's name and aliases as regex alternatives, longest first. */
function giveawayTerms(entry: PoolEntry): string {
  return [entry.name, ...entry.aliases]
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length)
    .map((t) =>
      t
        .split(/[\s_-]+/)
        .map(escape)
        .join('[\\s_-]*')
    )
    .join('|');
}

/**
 * Some communities require a tag naming them at the start of every title
 * ("ELI5:", "LPT:", "[TOMT]") or a heading in every body ("Why YSK:").
 * The tag says nothing about the post, so it is dropped rather than
 * rejecting the whole community. A tag in brackets or followed by ":",
 * "-" or "|" counts at the start of any line. An all-caps abbreviation
 * also counts when only a comma or a space follows it ("ELI5, how...",
 * "ELI5 why..."), so a title that merely opens with the topic ("Tea is
 * great", "Tea, coffee or both?") is left alone. Anything that still
 * names the answer afterwards is rejected as usual.
 */
export function stripNameTags(text: string, entry: PoolEntry): string {
  const terms = giveawayTerms(entry);
  const tag = new RegExp(
    `^([ \\t]*)(why[ \\t]+)?(?:[\\[(][ \\t]*(?:${terms})[ \\t]*[\\])]|(?:${terms})[ \\t]*[:|\\-–—])[ \\t]*`,
    'gim'
  );
  const abbreviation = new RegExp(
    `^([ \\t]*)(${terms})(?:[ \\t]*,|[ \\t])[ \\t]*(?=\\S)`,
    'gim'
  );
  const original = text.trim();
  const stripped = text
    .replace(tag, (_m, indent: string, why?: string) =>
      why ? `${indent}${why.trim()}: ` : indent
    )
    .replace(abbreviation, (match, indent: string, term: string) =>
      /^[A-Z][A-Z0-9]{1,5}$/.test(term) ? indent : match
    )
    .trim();
  // "ELI5, how do..." reads better as "How do...".
  return stripped !== original && /^[a-z]/.test(stripped)
    ? stripped.charAt(0).toUpperCase() + stripped.slice(1)
    : stripped;
}

/** Replace every mention of the answer with "?????" (keeping an r/ prefix). */
export function maskGiveaways(text: string, entry: PoolEntry): string {
  return text.replace(giveawayPattern(entry), (_match, prefix?: string) =>
    prefix ? `r/${MASK}` : MASK
  );
}

/**
 * Mask a spelled-out form or short form of the answer (see SPELLED_OUT and
 * SHORT_FORMS) while a round is being played. Text without one comes back
 * unchanged.
 */
export function maskSpelledOut(text: string, answer: string): string {
  return [spelledOut(answer), shortForms(answer)].reduce(
    (out, pattern) => (pattern ? out.replace(pattern, MASK) : out),
    text
  );
}

/** Put the answer back where maskGiveaways hid it, once a round is over. */
export function unmask(text: string, answer: string): string {
  // Only a mask standing on its own: "what?????" is someone's punctuation.
  return text.replace(/(?<![\p{L}\p{N}?])\?{5}(?!\?)/gu, answer);
}

/** Words that mark a post as news or politics, for news-heavy subs. */
export const NEWS_KEYWORDS: readonly string[] = [
  'election',
  'elections',
  'vote',
  'voting',
  'minister',
  'government',
  'govt',
  'parliament',
  'president',
  'senate',
  'party',
  'policy',
  'protest',
  'protests',
  'police',
  'killed',
  'dead',
  'death',
  'murder',
  'war',
  'attack',
  'tax',
  'taxes',
  'tariff',
  'tariffs',
  'court',
  'crime',
  'arrested',
  'shooting',
  'immigration',
  'politics',
  'political',
  'news',
  'breaking',
];

const NEWS_RE = new RegExp(
  `(?<![a-z0-9])(?:${NEWS_KEYWORDS.map(escape).join('|')})(?![a-z0-9])`,
  'i'
);

export function looksLikeNews(title: string, flair: string | null): boolean {
  return NEWS_RE.test(title) || (flair !== null && NEWS_RE.test(flair));
}

/**
 * Posts about the community itself (asks to the mods, rule and policy
 * debates, announcements) read the same in any sub, so they make a
 * puzzle no one can solve. Matched on the title and the flair only.
 * "mods" counts only at the start or addressed to them, since in gaming
 * subs it means game mods; "meta" only as a flair or [Meta] tag, since
 * card and board gamers use it for strategy.
 */
const META_TITLE: readonly RegExp[] = [
  /^\W*(hey |dear |attention |calling all |to the )?(mods|moderators|mod team)\b/i,
  /\b(dear|to the|@) ?mods\b/i,
  /\b(moderators|mod team|mod post|automod(erator)?)\b/i,
  /\b(this|our) (sub|subreddit)\b/i,
  /\b(sub(reddit)?|new) (rules?|polic(y|ies))\b/i,
  /\brule ?#?\d+\b/i,
  /\bmegathread\b/i,
  /\[meta\]/i,
  /\b(no|ban|banning|allow|allowing) (ai|a\.i\.)\b/i,
  /\bai[\s-](ban|policy|rule)\b/i,
  // Gripes about the community: "the mods" alone stays allowed (game mods).
  /\bmods? (remove[ds]?|removing|deleted?|ban(ned)?|lock(ed)?)\b/i,
  /\b(gone|going) downhill\b/i,
  /\blow[\s-]effort (posts?|content|memes)\b/i,
  /\bpeople (here|on here|in this (sub|community))\b/i,
  /\b(gatekeep|elitis[mt])/i,
  /\bunsubscrib/i,
  /\bpower[\s-]trip/i,
  /\bcan we (please )?(stop|ban|get rid of)\b/i,
  /\baround here\b/i,
];
/** Gripes about the community that also give a post away from its body. */
const META_BODY: readonly RegExp[] = [
  /\bunsubscrib/i,
  /\bpower[\s-]trip/i,
  /\b(this|the) (sub|subreddit|community) (has|is) (gone|going) downhill\b/i,
];
const META_FLAIR =
  /\b(meta|mod (post|announcement|note|news)|moderators?|announcements?|sub(reddit)? (news|update|rules?))\b/i;

/** Whether a post is about the community itself rather than its topic. */
export function looksLikeMeta(title: string, flair: string | null): boolean {
  if (flair !== null && META_FLAIR.test(flair)) return true;
  return META_TITLE.some((re) => re.test(title));
}

/**
 * Phrases of suicide or self-harm, in the words people use rather than
 * clinical ones. A post with any of them is never a puzzle: a crisis is
 * not a game, and a miss costs only one post. Errs broad on purpose.
 */
const SELF_HARM: readonly RegExp[] = [
  /\bsuicid/i,
  /\bself[\s-]?harm/i,
  /\b(kill|killing|hurt|hurting|cutting) myself\b/i,
  /\bend(ing)? (it all|my life|things)\b/i,
  /\b(thinking about|thought about|going to|want to|planning to|planning on) end(ing)? it\b(?! with)/i,
  /\b(done|tired of) (trying|living|being alive|existing)\b/i,
  /\b(don'?t|do not) want to do this anymore\b/i,
  /\bgoodbye (everyone|all|world|reddit)\b/i,
  /\b(better|be) off without me\b/i,
  /\b(don'?t|do not) want to (wake up|be here|live|exist)/i,
  /\bhoping i (don'?t|do not|won'?t) wake up/i,
  /\b(can'?t|cannot|can not|don'?t think i can) (keep going|go on)\b/i,
  /\b(no reason|nothing left) to live\b/i,
  /\b(don'?t|do not) see the point (of|in) (anything|living|life|going on)/i,
  /\bwant (the|this) pain to (stop|end)\b/i,
  /\bwon'?t be (around|here) (much longer|anymore)/i,
  /\b(wrote|written|writing) (letters|a letter|a note|notes) to my (family|kids|parents|wife|husband)/i,
  /\b(feel like (such )?|i'?m (just )?)a burden\b/i,
  /\b(want to|wish i could) disappear\b/i,
  /\bnot (going to |gonna )?be (here|around) (much longer|anymore)/i,
  /\btalk me out of it\b/i,
  /\b(take|taking|took) all (of )?my (pills|meds)\b/i,
  /\bi (just )?(want|wanted|hope|wish) (to )?(not|never) wake up\b/i,
  /\b(just|to) not wake up (tomorrow|one day|some day)/i,
  /\bi (can'?t|cannot) do this anymore\b/i,
  /\bwant (it|everything) to (be over|end)\b/i,
  /\b(not|don'?t) plan on being (here|around)\b/i,
  /\bnobody would (even )?(notice|care|miss me)\b/i,
];

/** Whether text talks about suicide or self-harm. */
export function mentionsSelfHarm(text: string): boolean {
  return SELF_HARM.some((re) => re.test(text));
}

const GONE = new Set(['[removed]', '[deleted]']);

/**
 * Why a post can't be today's puzzle, or null if it can. Needs a readable
 * body, or (title-only, as on r/Showerthoughts) a title long enough to
 * carry the whole thought on its own: an image, link, gallery or video
 * could give the answer away in ways we can't check (a flag, a landmark,
 * a watermark).
 */
export function postProblem(post: SourcePost, entry: PoolEntry): string | null {
  const title = stripNameTags(post.title, entry);
  const body = stripNameTags(post.body, entry);
  if (!post.isSelf) return 'not a text post';
  if (post.nsfw) return 'nsfw';
  if (post.spoiler) return 'spoiler';
  if (post.removed || GONE.has(body) || GONE.has(title)) return 'removed';
  if (post.stickied) return 'stickied';
  if (title.length < MIN_TITLE_CHARS) return 'title too short';
  if (title.length > MAX_TITLE_CHARS) return 'title too long';
  if (body.length === 0) {
    if (title.length < MIN_TITLE_ONLY_CHARS) return 'no body, title too short';
  } else if (body.length < MIN_BODY_CHARS) {
    return 'body too short';
  } else if (body.length > MAX_BODY_CHARS) {
    return 'body too long';
  }
  if (containsGiveaway(title, entry)) return 'title names the sub';
  if (containsGiveaway(body, entry)) return 'body names the sub';
  if (looksLikeMeta(title, post.flair) || META_BODY.some((re) => re.test(body)))
    return 'about the sub itself';
  if (mentionsSelfHarm(`${title}\n${body}`)) return 'self-harm';
  if (entry.newsHeavy && looksLikeNews(title, post.flair))
    return 'news or politics';
  return null;
}

const sentiment = new Sentiment();
/** Words AFINN doesn't score that mark a post as a vent. */
const VENT_WORDS = { rant: -3, ranting: -3, vent: -2, venting: -3, ugh: -2 };
/** Average AFINN score per word below which a post reads as a complaint. */
export const COMPLAINY_BELOW = -0.1;

/**
 * Entitled-customer stories: the manager, the demand, the one-star review.
 * Their words are mostly neutral, so AFINN alone scores them as calm.
 */
const ENTITLED: readonly RegExp[] = [
  /\b(speak|talk|speaking|talking) (to|with) (the|a|your|their|her|his) (manager|supervisor)\b/i,
  /\b(contact|contacting|call|calling) (the|a|your|their|her|his) (manager|supervisor|corporate)\b/i,
  /\bshouldn'?t (be allowed to )?work with the public\b/i,
  /\basked for (the|a) (manager|supervisor)\b/i,
  /\bdemand(ed|ing)\b/i,
  /\bone[\s-]star review\b/i,
  /\b(left )?(no|zero) tip\b/i,
  /\bunacceptable\b/i,
  /\bcompensation\b/i,
  /\b(was|am) i (wrong|the asshole)\b/i,
  /\b(emailed|called|complained to|reported (him|her|them) to) (the )?(hoa|principal|superintendent|corporate|manager|landlord|teacher)\b/i,
];

/**
 * Whether a post reads as a complaint, a vent or an entitled-customer
 * story: AFINN word scores (the sentiment package) averaged over the title
 * and body, or one of the ENTITLED phrases. Complaints make a glum puzzle,
 * but in some communities nearly every post is one, so they are tried last
 * rather than rejected.
 */
export function isComplainy(post: SourcePost): boolean {
  const text = `${post.title}\n${post.body}`;
  if (ENTITLED.some((re) => re.test(text))) return true;
  const { comparative } = sentiment.analyze(text, { extras: VENT_WORDS });
  return comparative < COMPLAINY_BELOW;
}

/** Posts in the same order, with complaints moved after everything else. */
export function upbeatFirst<T extends SourcePost>(posts: readonly T[]): T[] {
  const complainy = posts.filter(isComplainy);
  return [...posts.filter((p) => !complainy.includes(p)), ...complainy];
}

/**
 * A text post with enough to read: a real body, or (title-only format) a
 * title long enough to carry the whole thought itself.
 */
export function isTextPost(post: SourcePost): boolean {
  if (!post.isSelf) return false;
  const body = post.body.trim();
  if (GONE.has(body)) return false;
  return body.length > 0 || post.title.trim().length >= MIN_TITLE_ONLY_CHARS;
}

/** Why a community can't be used today, or null if it can. */
export function subredditProblem(
  facts: SubredditFacts | null,
  posts: readonly SourcePost[]
): string | null {
  if (!facts) return 'not found';
  if (facts.nsfw) return 'nsfw';
  if (facts.quarantined) return 'quarantined';
  if (facts.subscribers < MIN_SUBSCRIBERS)
    return `only ${facts.subscribers} members`;
  const textPosts = posts.filter(isTextPost).length;
  if (textPosts < MIN_TEXT_POSTS)
    return `only ${textPosts} text posts in this month's top ${posts.length}`;
  return null;
}

const BOTS = new Set(['automoderator', '[deleted]']);

/**
 * The comment to show as the first clue: the best-ranked comment that a
 * person wrote, isn't pinned by mods and reads quickly. Mentions of the
 * answer are masked rather than rejected.
 */
export function pickTopComment(
  comments: readonly SourceComment[],
  entry: PoolEntry
): { id: string; body: string; score: number; author: string } | null {
  for (const c of comments) {
    const body = c.body.trim();
    if (c.stickied || c.removed || c.distinguished) continue;
    if (BOTS.has(c.author.toLowerCase()) || GONE.has(body)) continue;
    if (wordCount(body) < MIN_COMMENT_WORDS || mentionsSelfHarm(body)) continue;
    const trimmed = truncateComment(body, MAX_COMMENT_WORDS, MAX_COMMENT_CHARS);
    const masked = maskGiveaways(trimmed, entry);
    // Masking only replaces whole words; a name glued into another word
    // ("#castironcooking") survives it, so such a comment is skipped.
    if (containsGiveaway(masked, entry)) continue;
    return { id: c.id, body: masked, score: c.score, author: c.author };
  }
  return null;
}

/**
 * The community's best top-of-all-time post for the fourth clue: its title
 * only, so image and link posts count too. Skips NSFW, spoiler, removed,
 * pinned and meta posts, news in news-heavy subs, and any post in
 * `exclude` (today's own post). Mentions of the answer are masked, and a
 * title still naming it after masking is skipped.
 */
export function pickTopPost(
  posts: readonly SourcePost[],
  entry: PoolEntry,
  exclude: ReadonlySet<string> = new Set()
): {
  title: string;
  score: number;
  createdAt: number;
  id: string;
  author: string;
} | null {
  for (const post of posts) {
    const title = stripNameTags(post.title, entry);
    if (exclude.has(post.id)) continue;
    if (post.nsfw || post.spoiler || post.removed || post.stickied) continue;
    if (GONE.has(title)) continue;
    if (title.length < MIN_TITLE_CHARS || title.length > MAX_TITLE_CHARS)
      continue;
    if (looksLikeMeta(title, post.flair) || mentionsSelfHarm(title)) continue;
    if (entry.newsHeavy && looksLikeNews(title, post.flair)) continue;
    const masked = maskGiveaways(title, entry);
    if (containsGiveaway(masked, entry)) continue;
    return {
      title: masked,
      score: post.score,
      createdAt: post.createdAt,
      id: post.id,
      author: post.author,
    };
  }
  return null;
}

const MAX_ABOUT_CHARS = 240;
const MIN_ABOUT_CHARS = 30;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  raquo: '»',
  laquo: '«',
  rsaquo: '›',
  lsaquo: '‹',
  rsquo: '\u2019',
  lsquo: '\u2018',
  rdquo: '\u201d',
  ldquo: '\u201c',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  times: '×',
};

/**
 * Turn HTML entities ("&raquo;", "&amp;", "&#x200B;") back into characters.
 * Reddit escapes some characters in post bodies, comments and sidebars, and
 * the game shows that text as plain text, so the codes would show as is.
 * One pass, so "&amp;lt;" becomes "&lt;", not "<". Unknown names are left.
 */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,8});/gi,
    (match, code: string) => {
      if (code.startsWith('#')) {
        const hex = code[1] === 'x' || code[1] === 'X';
        const n = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
      }
      return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    }
  );
}

/** A markdown line that is only links and separators: a sidebar menu row. */
const LINK_ONLY_LINE =
  /^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])?\s*(?:\[[^\]]*\]\([^)]*\)[\s»«›‹|•·,;:/\-–—]*)+$/gm;

/**
 * Sidebar markdown reduced to plain sentences: no links, URLs or markup.
 * With `prose`, lines that are only links (a menu of other pages) are
 * dropped too, since their labels don't describe the community.
 */
export function plainDescription(markdown: string, prose = false): string {
  const decoded = decodeEntities(markdown);
  return (prose ? decoded.replace(LINK_ONLY_LINE, ' ') : decoded)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [text](url) keeps the text
    .replace(/\bhttps?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '') // headings, quotes, lists
    .replace(/^\s*([-*_]\s*){3,}$/gm, ' ') // horizontal rules
    .replace(/[*_~`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cut at the last sentence end that fits, else the last word, with "...". */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 3);
  const sentence = Math.max(
    head.lastIndexOf('. '),
    head.lastIndexOf('! '),
    head.lastIndexOf('? ')
  );
  if (sentence >= max / 2) return head.slice(0, sentence + 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).replace(/[\s,;:]+$/, '')}...`;
}

/**
 * The community's own description of itself, from its sidebar: plain text,
 * a sentence or two, with the answer masked. Null when there's nothing
 * usable, or when the name survives masking (as in pickTopComment).
 */
export function pickAbout(
  description: string | null,
  entry: PoolEntry
): string | null {
  if (!description) return null;
  // Prefer the sidebar's prose; a sidebar that is nothing but links falls
  // back to their labels rather than losing the clue.
  const prose = plainDescription(description, true);
  const plain =
    prose.length >= MIN_ABOUT_CHARS ? prose : plainDescription(description);
  const text = maskGiveaways(clip(plain, MAX_ABOUT_CHARS), entry);
  if (text.length < MIN_ABOUT_CHARS) return null;
  if (containsGiveaway(text, entry)) return null;
  return text;
}

/** Shorter words than this are never jargon. */
export const MIN_JARGON_CHARS = 4;
/**
 * A word that ordinary English uses less often than this, or that isn't in
 * the list at all, counts as this common. Without a floor, a typo would
 * outrank a word that several titles share.
 */
export const RARE_PER_MILLION = 20;

const EVERYDAY_RATE: ReadonlyMap<string, number> = new Map(EVERYDAY_WORDS);

/**
 * Words that never count as a community's jargon: everyday ones, ones that
 * fill titles in any sub ("advice", "xpost"), and contractions, whether split
 * at the apostrophe ("didn") or typed without one ("didnt").
 */
export const COMMON_WORDS: ReadonlySet<string> = new Set(
  `about above after again against almost along already also although always
  among another anyone anything around away back because been before being
  below best better between both bought came cannot could didn does doesn
  doing done down during each else even ever every first found from full
  gets getting give going gone good got great guys had has have having help
  here hers him his how into isn its itself just know last least left less
  like little long look looking made make many maybe more most much must
  myself need never new next nice nothing now off often old once one only
  other our out over own part people please post pretty quite rather real
  really right said same says should show since small some someone something
  still such sure take than thank thanks that the their them then there these
  they thing things think this those though thought three through time today
  together too took two under until upon used very want was way week well
  went were what when where which while who whole why will with without
  wont work would year years yes yet you your first second finally anyone
  advice question help update made first time tried using does anybody
  everyone ever weird wife husband friend kids day days night morning
  week weeks month months year years
  actually comment comments crosspost pics posted posting posts reddit
  redditor redditors repost subreddit subreddits thread upvote upvotes xpost
  aint arent cant couldnt didnt doesnt dont hadnt hasnt havent heres isnt
  shouldnt thats theres theyll theyre theyve wasnt werent whats wheres whos
  wouldnt youd youll youre youve
  aren hadn hasn haven shouldn wasn weren wouldn`
    .split(/\s+/)
    .filter((w) => w.length > 0)
);

/**
 * How strongly `seen` uses of a word stand out when ordinary English would
 * have `expected` of them: the log-likelihood score linguists use to find a
 * text's key words. It rewards both a word many titles share and one that is
 * rare elsewhere, so neither "actually" twice nor a one-off typo ranks high.
 */
function keyness(seen: number, expected: number): number {
  if (seen <= expected) return 0;
  return seen * Math.log(seen / expected) - (seen - expected);
}

/**
 * A few distinctive words from a community's recent titles: the ones it uses
 * far more than ordinary English does, that aren't in COMMON_WORDS and don't
 * name the sub (alone or together with their neighbours). Forms of one word
 * ("brew", "brewing") count together and take one place, shown as the form
 * most titles use.
 */
export function jargonWords(
  titles: readonly string[],
  entry: PoolEntry,
  count = 8
): string[] {
  let total = 0;
  /** How many titles use each stem, and each of its forms. */
  const docs = new Map<string, number>();
  const forms = new Map<string, Map<string, number>>();
  for (const title of titles) {
    total += wordCount(title);
    // Mask first so a spaced name ("cast iron") doesn't become two words.
    const words = new Set(
      maskGiveaways(title, entry)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(
          (w) =>
            w.length >= MIN_JARGON_CHARS &&
            // A number, alone or with its unit ("25lbs", "1990s").
            !/^\d+[a-z]{0,3}$/.test(w) &&
            !COMMON_WORDS.has(w) &&
            !isCrude(w) &&
            !containsGiveaway(w, entry)
        )
    );
    for (const w of words) {
      const uses = forms.get(stemmer(w)) ?? new Map<string, number>();
      forms.set(stemmer(w), uses.set(w, (uses.get(w) ?? 0) + 1));
    }
    for (const stem of new Set([...words].map(stemmer)))
      docs.set(stem, (docs.get(stem) ?? 0) + 1);
  }
  const ranked = [...forms]
    .map(([stem, uses]) => {
      const [word = stem] = [...uses]
        .sort(([a, na], [b, nb]) => nb - na || a.length - b.length)
        .map(([form]) => form);
      const rate = EVERYDAY_RATE.get(stem) ?? RARE_PER_MILLION;
      const score = keyness(docs.get(stem) ?? 0, (total * rate) / 1e6);
      return { stem, word, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.word.length - a.word.length ||
        a.word.localeCompare(b.word)
    );
  // The stemmer keeps "player" apart from "play", and "writer" from "write";
  // only the better-ranked one shows.
  const picked = new Map<string, string>();
  for (const { stem, word } of ranked) {
    const root = stem.replace(/er?$/, '');
    if (!picked.has(root)) picked.set(root, word);
  }
  return [...picked.values()].slice(0, count);
}
