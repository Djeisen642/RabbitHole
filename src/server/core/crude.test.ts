import { describe, expect, it } from 'vitest';
import { bleep, isCrude } from './crude';

describe('bleep', () => {
  it('stars all but the first letter of swears and slurs', () => {
    expect(bleep('What the fuck is this?')).toBe('What the f*** is this?');
    expect(bleep('Total BULLSHIT.')).toBe('Total BULLS***.');
    expect(bleep('a shitty asshole')).toBe('a s***ty a******');
  });

  it('sees through the usual ways around a filter', () => {
    expect(bleep('fvck f@ck sh1t fuuuck shiiit b1tch a$$hole')).toBe(
      'f*** f*** s*** f*** s*** b**** a******'
    );
    expect(bleep('f u c k, f.u.c.k and s-h-1-t')).toBe(
      'f * * *, f.*.*.* and s-*-*-*'
    );
  });

  it('leaves mild words and everyday words alone', () => {
    const fine = [
      'Scunthorpe shiitake Dickens cocktail assess classic bitcoin',
      'flame retardant, hell, damn, crap, kick ass',
      'Moby Dick, Emily Dickinson, cumin, peacock, blue tits, pussy willow',
      'kung fu, Fu Manchu, tofu, Niger, Sussex, sextant, Samsung Galaxy',
      'his hit, a s k, as I said: f u n',
    ].join('\n');
    expect(bleep(fine)).toBe(fine);
  });

  it('leaves text that is already starred alone', () => {
    expect(bleep('f**k')).toBe('f**k');
  });
});

describe('isCrude', () => {
  it('judges single jargon words', () => {
    expect(isCrude('fuck')).toBe(true);
    expect(isCrude('shitposting')).toBe(true);
    expect(isCrude('retarded')).toBe(true);
    expect(isCrude('sh1t')).toBe(true);
    expect(isCrude('sourdough')).toBe(false);
    expect(isCrude('shiitake')).toBe(false);
    expect(isCrude('cumin')).toBe(false);
  });
});
