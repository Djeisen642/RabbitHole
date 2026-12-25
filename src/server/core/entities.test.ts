import { describe, expect, it } from 'vitest';
import { decodeEntities } from './entities';

describe('decodeEntities', () => {
  it('turns named and numeric codes back into characters', () => {
    expect(decodeEntities('Post &raquo; Rules &amp; more &#39;hi&#39;')).toBe(
      "Post » Rules & more 'hi'"
    );
    expect(decodeEntities('a&#x200B;b &mdash; &nbsp;c')).toBe(
      'a\u200Bb \u2014  c'
    );
  });

  it('decodes once and leaves unknown names alone', () => {
    expect(decodeEntities('&amp;lt; &notathing;')).toBe('&lt; &notathing;');
  });
});
