import { describe, expect, it } from 'vitest';
import { bleep, isCrude } from './crude';

describe('bleep', () => {
  it('stars all but the first letter of swears and slurs', () => {
    expect(bleep('What the fuck is this?')).toBe('What the f*** is this?');
    expect(bleep('Fucking great, total BULLSHIT.')).toBe(
      'F****** great, total B*******.'
    );
    expect(bleep('a shitty shitpost, motherfucker')).toBe(
      'a s***** s*******, m***********'
    );
  });

  it('leaves everyday words that only contain one alone', () => {
    const fine =
      'Scunthorpe shiitake Dickens cocktail assess classic bitcoin flame retardant hell damn crap';
    expect(bleep(fine)).toBe(fine);
  });

  it('works next to punctuation', () => {
    expect(bleep('"shit!" (fuck)')).toBe('"s***!" (f***)');
  });
});

describe('isCrude', () => {
  it('judges single jargon words', () => {
    expect(isCrude('fuck')).toBe(true);
    expect(isCrude('shitposting')).toBe(true);
    expect(isCrude('retarded')).toBe(true);
    expect(isCrude('sourdough')).toBe(false);
    expect(isCrude('shiitake')).toBe(false);
  });
});
