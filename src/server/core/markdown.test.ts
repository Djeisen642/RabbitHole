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
    ['Tips:\n\n- one\n- two', 'Tips:\n\n• one\n• two'],
    ['1. one\n\n2. two\n\n   * nested', '• one\n\n• two\n\n• nested'],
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
    ['**bold with *italic* inside**', 'bold with italic inside'],
    ['[link with **bold**](https://x.y)', 'link with bold'],
    ['> quote\n>> nested reply', 'quote\nnested reply'],
    ['>!multi\nline!< and >!two!<', 'multi\nline and two'],
    ['```\nconst x = 1;\n```', 'const x = 1;'],
    ['![img](https://i.redd.it/x.png)\n\nafter', 'after'],
    ['Heading\n=======\ntext', 'Heading\ntext'],
    ['1) first\n2) second', '• first\n• second'],
    ['- [ ] todo\n- [x] done', '• todo\n• done'],
    ['^tiny and ^(tiny words)', 'tiny and tiny words'],
    ['&gt; not a quote &amp; ok', '> not a quote & ok'],
    ['Edit: fixed\n\n&#x200B;\n\nmore', 'Edit: fixed\n\nmore'],
    ['~~strike~~ but ~5 minutes', 'strike but ~5 minutes'],
    ['__init__.py', 'init.py'], // what Reddit shows: bold "init"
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
      'see https://example.com/a_b_c now',
      'r/some_sub and u/some_user_name',
      'price is $5*3 = $15',
      'x^2 + y^2 and 5 > 3',
      'unclosed **kwargs',
      'emoji 🐇 stays',
    ])
      expect(plainText(text)).toBe(text);
  });
});
