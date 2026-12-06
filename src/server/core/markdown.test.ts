import { describe, expect, it } from 'vitest';
import { plainText } from './markdown';

describe('plainText', () => {
  it.each([
    ['**Alien One:** "Hello"', 'Alien One: "Hello"'],
    ['__bold__ and *italic* and _also_', 'bold and italic and also'],
    ['~~gone~~ `code`', 'gone code'],
    ['> quoted\n> more', 'quoted\nmore'],
    ['# Heading\ntext', 'Heading\ntext'],
    ['- one\n* two', '• one\n• two'],
    ['see [the wiki](https://x.com/w)', 'see the wiki'],
    ['see [the wiki][wp]\n\n[wp]: https://x.com/w', 'see the wiki'],
    ['[wp]: [discord]: [lfs]: We write', 'We write'],
    ['the twist >!he was dead!< ok', 'the twist he was dead ok'],
    ['a\n\n\n\nb', 'a\n\nb'],
    ['line\n\n---\n\nnext', 'line\n\nnext'],
    ['5\\*3 and \\_x\\_', '5*3 and _x_'],
    ['&nbsp;\n\nhi\u200b', 'hi'],
    ['|Rank|Name|\n|:--|--:|\n|1|Bob|', 'Rank · Name\n1 · Bob'],
    ['one<br>two', 'one\ntwo'],
    ['1. first\n2. second', '• first\n• second'],
    ['***both***', 'both'],
  ])('%j reads as %j', (input, output) => {
    expect(plainText(input)).toBe(output);
  });

  it('leaves plain text alone', () => {
    for (const text of [
      'snake_case_name stays',
      '5 * 3 = 15',
      'Is r/????? the one?',
      'Why?????',
      'a single * star',
    ])
      expect(plainText(text)).toBe(text);
  });
});
