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
import { decodeEntities } from './entities';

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
/** Zero-width characters Reddit users put on lines to space them out. */
const ZERO_WIDTH = /\u200b|\u200c|\u200d|\u2060|\ufeff/g;

/**
 * A table: its header row, the rule under it (":-:|:-:") and its rows. The
 * pipes at either edge are optional.
 */
export const TABLE =
  /^[^|\n]*\|.*\r?\n(?=.*\|)[ \t|:]*-[ \t|:-]*(?:\r?\n[^|\n]*\|.*)*$/gm;

/** A table's rows without its rule, each as "cell · cell". */
const tableRows = (table: string): string =>
  table
    .split('\n')
    .filter((_row, i) => i !== 1)
    .map((row) =>
      row
        .split('|')
        .map((cell) => cell.trim())
        .filter((cell) => cell !== '')
        .join(' · ')
    )
    .join('\n');

export function plainText(markdown: string): string {
  const reddit = markdown
    .replace(/\r\n?/g, '\n')
    .replace(ZERO_WIDTH, '')
    .replace(/^\s*(?:&nbsp;|&#x200b;|\u00a0)\s*$/gim, '')
    .replace(REF_DEFINITION, '')
    .replace(REF_LABEL, '$1')
    .replace(/>!\s?([\s\S]*?)\s?!</g, '$1') // spoilers keep their text
    .replace(/^[ \t]{0,3}(?:>[ \t]?)+/gm, '') // quotes, nested ones too
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(TABLE, tableRows)
    .replace(/^(.*\S.*)\n[ \t]*(?:=+|-+)[ \t]*$/gm, '$1') // setext headings
    .replace(/^([ \t]*)\d+\)[ \t]+/gm, '$11. ') // "1)" lists read as "1."
    .replace(/^([ \t]*[-*+][ \t]+)\[[ xX]\][ \t]+/gm, '$1') // task boxes
    .replace(/\^\(([^)]*)\)/g, '$1') // superscript ^(text)
    .replace(/(^|[\s(])\^(?=\S)/gm, '$1') // superscript ^word, not x^2
    .replace(/\\([\\`*_{}[\]()#+\-.!>~^|])/g, (_m, c: string) => hide(c))
    .replace(/(?<!~)~(?!~)/g, hide('~')); // "~5 min" isn't strikethrough
  const options = {
    stripListLeaders: true,
    listUnicodeChar: '•',
    gfm: true,
    useImgAltText: false,
  };
  // A second pass catches emphasis nested inside emphasis.
  return decodeEntities(
    removeMarkdown(removeMarkdown(reddit, options), options)
  )
    .replace(HIDDEN, (h) => ESCAPABLE.charAt(h.charCodeAt(0) - 0xe000))
    .replace(ZERO_WIDTH, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
