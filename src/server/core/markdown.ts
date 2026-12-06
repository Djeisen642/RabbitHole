/**
 * Reddit markdown reduced to plain text for display, keeping paragraph and
 * line breaks (the client shows text with `white-space: pre-line`). The
 * game shows posts and comments as plain text, so markup like **bold**,
 * > quotes or >!spoilers!< would otherwise show as raw symbols.
 */

/** A reference-style link definition, like "[wp]: https://...". */
const REF_DEFINITION =
  /^\s{0,3}\[[^\]\n]+\]:[ \t]*<?(?:https?:\/\/|www\.|\/|#)\S*.*$/gm;
/** What's left of one after the URL was stripped earlier ("[wp]:"). */
const REF_LABEL = /(^|[ \t])\[[^\]\n]{1,40}\]:(?=\s|$)/g;

export function plainText(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff/g, '')
    .replace(/^\s*(?:&nbsp;|\u00a0)\s*$/gm, '')
    .replace(REF_DEFINITION, '')
    .replace(REF_LABEL, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // [text](url)
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1') // [text][ref]
    .replace(/>!\s?([\s\S]*?)\s?!</g, '$1') // spoilers keep their text
    .replace(/^```[^\n]*$/gm, '') // code fences
    .replace(/^\s{0,3}#{1,6}[ \t]+/gm, '') // headings
    .replace(/^\s{0,3}(?:>[ \t]?)+/gm, '') // quotes
    .replace(/^\s{0,3}(?:[-*_][ \t]*){3,}$/gm, '') // horizontal rules
    .replace(/^(\s*)[-*+][ \t]+/gm, '$1• ') // bullet lists
    .replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, '$2') // bold
    .replace(/(?<![\w*\\])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/(?<![\w\\])_(?=\S)([^_\n]+?)(?<=\S)_(?!\w)/g, '$1')
    .replace(/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, '$1') // strikethrough
    .replace(/`([^`\n]+)`/g, '$1') // inline code
    .replace(/\^\(([^)]*)\)/g, '$1') // superscript ^(text)
    .replace(/\\([\\`*_{}[\]()#+\-.!>~^|])/g, '$1') // escapes
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
