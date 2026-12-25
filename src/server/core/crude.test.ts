import { describe, expect, it } from 'vitest';
import { bleep, isCrude } from './crude';

describe('bleep', () => {
  it('stars all but the first letter of swears and slurs', () => {
    expect(bleep('What the fuck is this?')).toBe('What the f*** is this?');
    expect(bleep('Total BULLSHIT.')).toBe('Total B*******.');
    expect(bleep('a shitty asshole')).toBe('a s***ty a******');
  });

  it('sees through the usual ways around a filter', () => {
    expect(bleep('fvck f@ck sh1t fuuuck shiiit b1tch a$$hole')).toBe(
      'f*** f*** s*** f*** s*** b**** a******'
    );
  });

  it('leaves mild words and everyday words alone', () => {
    const fine = [
      'Scunthorpe shiitake Dickens cocktail assess classic bitcoin',
      'hell, damn, crap, kick ass',
      'Moby Dick, Emily Dickinson, cumin, peacock, blue tits, pussy willow',
      'kung fu, Fu Manchu, tofu, Niger, Sussex, sextant, Samsung Galaxy',
      'his hit, a s k, as I said: f u n',
    ].join('\n');
    expect(bleep(fine)).toBe(fine);
  });
});

describe('bleep, the harder cases', () => {
  it.each([
    ['a Cyrillic look-alike letter', 'what the fu\u0441k', 'what the f***'],
    ['fullwidth letters', '\uff46\uff55\uff43\uff4b this', '\uff46*** this'],
    ['a zero-width space inside', 'fu\u200bck this', 'f*** this'],
    ['an accented letter', 'f\u00fcck this', 'f*** this'],
    ['Markdown italics and bold', '_shit_ and **fuck**', '_s***_ and **f*****'],
    ['a CamelCase hashtag', '#ShitShow', '#S***Show'],
    [
      'contractions',
      "fuckin' great, shit's broken",
      "f***in' great, s***'s broken",
    ],
    [
      'emoji right against it',
      '\u{1F4A9}shit\u{1F4A9}',
      '\u{1F4A9}s***\u{1F4A9}',
    ],
    ['digits only', '5h17', '5***'],
    ['mixed separators', 'f-u.c k', 'f-*.* *'],
    ['letters spaced out', 'S H I T', 'S * * *'],
    ['a phonetic spelling', 'phuck', 'p****'],
    ['a longer compound', 'bullshitter', 'b*******ter'],
    ['a community link', 'see r/fuckcars', 'see r/f***cars'],
    [
      'a web address',
      'https://example.com/shit-list',
      'https://example.com/s***-list',
    ],
    ['an insult that is also car jargon', 'you retard', 'you r*****'],
  ])('bleeps %s', (_case, text, bleeped) => {
    expect(bleep(text)).toBe(bleeped);
  });

  it.each([
    ['a dog breed', 'my Shih Tzu puppy'],
    ['words that only look like a slur', 'a snigger, niggardly'],
    [
      'names and a tree that start like one',
      'Fagus sylvatica, Fagan, Federico Faggin',
    ],
    ['car jargon', 'retard the ignition timing, change the tranny fluid'],
    [
      'initials and spaced-out prose',
      'S.H. Smith and H.I.T. training, I a m s o b o r e d',
    ],
    ['place names', 'Cockermouth, Penistone'],
    [
      'real words a 275,000-word dictionary sweep turned up',
      'human trafficking, a feckless mishit, niggardly retarders, shittim wood, a shitzu, the boongary',
    ],
    ['text the poster already starred', 'sh*t and f**k'],
  ])('leaves %s alone', (_case, text) => {
    expect(bleep(text)).toBe(text);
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

  it.each(['masturbated', 'semen', 'horny', 'orgasms', 'sexual', 'dicks'])(
    'counts "%s", which the bleep leaves alone',
    (word) => {
      expect(isCrude(word)).toBe(true);
      expect(bleep(word)).toBe(word);
    }
  );

  it.each([
    // health and relationships
    'breastfeeding',
    'pregnant',
    'fertility',
    'testosterone',
    'prostate',
    'intimacy',
    'sexuality',
    'bisexual',
    // words that only look or stem like a sexual one
    'analysis',
    'cocktail',
    'peacock',
    'cumulative',
    'rappelling',
    'rapeseed',
    'pennies',
    'vibration',
    'title',
  ])('keeps "%s"', (word) => {
    expect(isCrude(word)).toBe(false);
  });
});
