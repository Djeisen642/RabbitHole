/**
 * Reddit markdown reduced to plain text for display, keeping paragraph and
 * line breaks (the client shows text with `white-space: pre-line`). The
 * game shows posts and comments as plain text, so markup like **bold**,
 * > quotes or >!spoilers!< would otherwise show as raw symbols.
 *
 * The generic markdown goes to the remove-markdown package. Reddit's own
 * syntax goes first: spoilers, which it doesn't know, and reference-link
 * labels left behind once a sidebar's URLs were stripped ("[wp]: [discord]:
 * We're..."), which it would read as link definitions and delete along
 * with the sentence after them.
 */
import removeMarkdown from 'remove-markdown';

/** A reference-style link definition, like "[wp]: https://...". */
const REF_DEFINITION =
  /^\s{0,3}\[[^\]\n]+\]:[ \t]*<?(?:https?:\/\/|www\.|\/|#)\S*.*$/gm;
/** What's left of one after the URL was stripped earlier ("[wp]:"). */
const REF_LABEL = /(^|[ \t])\[[^\]\n]{1,40}\]:(?=\s|$)/g;

/** Escaped markup characters, hidden from the package and put back after. */
const ESCAPABLE = '\\`*_{}[]()#+-.!>~^|';
const hide = (c: string): string =>
  String.fromCharCode(0xe000 + ESCAPABLE.indexOf(c));
const HIDDEN = /[\ue000-\ue0ff]/g;

export function plainText(markdown: string): string {
  const reddit = markdown
    .replace(/\r\n?/g, '\n')
    .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff/g, '')
    .replace(/^\s*(?:&nbsp;|\u00a0)\s*$/gm, '')
    .replace(REF_DEFINITION, '')
    .replace(REF_LABEL, '$1')
    .replace(/>!\s?([\s\S]*?)\s?!</g, '$1') // spoilers keep their text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(
      /^[ \t]*\|?(?:[ \t]*:?-{2,}:?[ \t]*\|)+[ \t]*(?::?-{2,}:?)?[ \t]*(?:\n|$)/gm,
      ''
    ) // table rules
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_m, cells: string) =>
      cells
        .split('|')
        .map((c) => c.trim())
        .join(' · ')
    ) // table rows
    .replace(/\^\(([^)]*)\)/g, '$1') // superscript ^(text)
    .replace(/\\([\\`*_{}[\]()#+\-.!>~^|])/g, (_m, c: string) => hide(c));
  return removeMarkdown(reddit, {
    stripListLeaders: true,
    listUnicodeChar: '•',
    gfm: true,
    useImgAltText: false,
  })
    .replace(HIDDEN, (h) => ESCAPABLE.charAt(h.charCodeAt(0) - 0xe000))
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
