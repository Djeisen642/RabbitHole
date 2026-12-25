import { describe, expect, it } from 'vitest';
import type { PoolEntry } from '../../shared/pool';
import {
  MAX_COMMENT_CHARS,
  MAX_COMMENT_WORDS,
  MIN_BODY_CHARS,
  MIN_SUBSCRIBERS,
  MIN_TEXT_POSTS,
  MIN_TITLE_ONLY_CHARS,
  containsGiveaway,
  jargonWords,
  looksLikeMeta,
  looksLikeNews,
  maskGiveaways,
  maskSpelledOut,
  unmask,
  decodeEntities,
  pickAbout,
  plainDescription,
  pickTopComment,
  pickTopPost,
  postProblem,
  stripNameTags,
  subredditProblem,
  upbeatFirst,
} from './filters';
import type { SourceComment, SourcePost, SubredditFacts } from './source';

const breadit: PoolEntry = {
  name: 'Breadit',
  aliases: ['breddit', 'bread it'],
  category: 'food',
};
const keyboards: PoolEntry = {
  name: 'MechanicalKeyboards',
  aliases: ['mechanical keyboards', 'mechkeys'],
  category: 'hobby',
};
const castiron: PoolEntry = {
  name: 'castiron',
  aliases: ['cast iron'],
  category: 'food',
};
const canada: PoolEntry = {
  name: 'canada',
  aliases: ['canadian', 'canadians'],
  category: 'country',
  newsHeavy: true,
};

const BODY =
  'A long enough body to read: I waited six hours, folded it four times and baked it hot in a pot with the lid on.';

const post = (over: Partial<SourcePost> = {}): SourcePost => ({
  id: 't3_a',
  title: 'My third loaf finally has an open crumb',
  author: 'example_poster',
  body: BODY,
  isSelf: true,
  nsfw: false,
  spoiler: false,
  removed: false,
  stickied: false,
  flair: null,
  score: 100,
  comments: 10,
  createdAt: 0,
  ...over,
});

describe('containsGiveaway and maskGiveaways', () => {
  it('catches the name and aliases, with or without r/, in any case', () => {
    expect(containsGiveaway('Posted on r/Breadit today', breadit)).toBe(true);
    expect(containsGiveaway('posted on /r/breadit', breadit)).toBe(true);
    expect(containsGiveaway('Hello BREDDIT friends', breadit)).toBe(true);
    expect(containsGiveaway('my mechanical-keyboards build', keyboards)).toBe(
      true
    );
    expect(containsGiveaway('#mechanicalkeyboardsrule', keyboards)).toBe(true);
    expect(containsGiveaway('I bake bread every week', breadit)).toBe(false);
  });

  it('catches a country name and its demonym', () => {
    expect(containsGiveaway('A very Canadian morning', canada)).toBe(true);
    expect(containsGiveaway('Canadians, help me out', canada)).toBe(true);
    expect(containsGiveaway('Moving to Canada next year', canada)).toBe(true);
    expect(containsGiveaway('Northern lights in Manitoba', canada)).toBe(false);
  });

  it('masks mentions and keeps an r/ prefix', () => {
    expect(
      maskGiveaways('Welcome to r/Breadit, fellow breddit fans', breadit)
    ).toBe('Welcome to r/?????, fellow ????? fans');
  });
});

const eli5: PoolEntry = {
  name: 'explainlikeimfive',
  aliases: ['explain like im five', 'eli5'],
  category: 'learning',
};
const ysk: PoolEntry = {
  name: 'YouShouldKnow',
  aliases: ['ysk', 'you should know'],
  category: 'learning',
};
const tomt: PoolEntry = {
  name: 'tipofmytongue',
  aliases: ['tip of my tongue', 'tomt'],
  category: 'life',
};
const tea: PoolEntry = { name: 'tea', aliases: ['teas'], category: 'food' };

describe('maskSpelledOut and unmask', () => {
  it('masks a spelled-out name while playing', () => {
    expect(
      maskSpelledOut('known as ????? or "Humanity, F*** Yeah!" We', 'HFY')
    ).toBe('known as ????? or "?????!" We');
    expect(maskSpelledOut('Humanity Fuck Yeah', 'hfy')).toBe('?????');
    expect(maskSpelledOut('Brazilian jiu-jitsu', 'bjj')).toBe('?????');
  });

  it('masks a short form in capitals only, and not in shouted text', () => {
    const fasting = (text: string): string =>
      maskSpelledOut(text, 'intermittentfasting');
    expect(
      fasting('Started IF last month. If it works, 16:8 IF for life')
    ).toBe('Started ????? last month. If it works, 16:8 ????? for life');
    expect(fasting("IF'ing again")).toBe('????? again');
    expect(fasting('WHAT IF I skip breakfast? IF OMAD')).toBe(
      'WHAT IF I skip breakfast? IF OMAD'
    );
    expect(maskSpelledOut('[WP] A dragon', 'WritingPrompts')).toBe(
      '[?????] A dragon'
    );
    expect(maskSpelledOut('My AT thru hike, on AT&T', 'AppalachianTrail')).toBe(
      'My ????? thru hike, on AT&T'
    );
    expect(
      maskSpelledOut('Two EVs and an EV charger', 'electricvehicles')
    ).toBe('Two ????? and an ????? charger');
    expect(maskSpelledOut('My MIL and both MILs', 'JUSTNOMIL')).toBe(
      'My ????? and both ?????'
    );
  });

  it('leaves other answers and other text alone', () => {
    expect(maskSpelledOut('Started IF', 'Cooking')).toBe('Started IF');
    expect(maskSpelledOut('Humanity, F*** Yeah', 'Cooking')).toBe(
      'Humanity, F*** Yeah'
    );
    expect(maskSpelledOut('humanity is great', 'HFY')).toBe(
      'humanity is great'
    );
  });

  it('puts the answer back where it was masked', () => {
    expect(unmask('known as ????? on r/?????.', 'HFY')).toBe(
      'known as HFY on r/HFY.'
    );
  });

  it("leaves someone's own question marks alone", () => {
    expect(unmask('Why?????', 'HFY')).toBe('Why?????');
    expect(unmask('what ??????', 'HFY')).toBe('what ??????');
  });
});

describe('stripNameTags', () => {
  it('drops a tag naming the sub at the start of a title', () => {
    expect(stripNameTags('ELI5: Why is the sky blue?', eli5)).toBe(
      'Why is the sky blue?'
    );
    expect(stripNameTags('eli5 - how do magnets work', eli5)).toBe(
      'How do magnets work'
    );
    expect(stripNameTags('[TOMT][SONG] A 90s song about rain', tomt)).toBe(
      '[SONG] A 90s song about rain'
    );
    expect(stripNameTags('(YSK) Your tires go bad with age', ysk)).toBe(
      'Your tires go bad with age'
    );
  });

  it('drops an all-caps tag followed by only a comma or a space', () => {
    expect(
      stripNameTags('ELI5, how do genetics tests tell twins apart?', eli5)
    ).toBe('How do genetics tests tell twins apart?');
    expect(stripNameTags('ELI5 why is the sky blue?', eli5)).toBe(
      'Why is the sky blue?'
    );
    expect(stripNameTags('Tea, coffee or both?', tea)).toBe(
      'Tea, coffee or both?'
    );
  });

  it('keeps the "why" of a "Why YSK:" heading in a body', () => {
    expect(
      stripNameTags('Check the date code.\n\nWhy YSK: Old tires crack.', ysk)
    ).toBe('Check the date code.\n\nWhy: Old tires crack.');
  });

  it('leaves a title that only starts with the topic, or names it later', () => {
    expect(stripNameTags('Tea is better than coffee', tea)).toBe(
      'Tea is better than coffee'
    );
    expect(stripNameTags('Why do people say ELI5: so much', eli5)).toBe(
      'Why do people say ELI5: so much'
    );
  });

  it('lets a tagged post through, but not one naming the sub elsewhere', () => {
    expect(
      postProblem(post({ title: 'ELI5: Why does bread rise?' }), eli5)
    ).toBeNull();
    expect(postProblem(post({ title: 'ELI5: what is ELI5 for?' }), eli5)).toBe(
      'title names the sub'
    );
  });
});

describe('postProblem', () => {
  it('accepts a readable text post that hides the sub', () => {
    expect(postProblem(post(), breadit)).toBeNull();
  });

  it('rejects anything that is not a text post', () => {
    expect(postProblem(post({ isSelf: false }), breadit)).toBe(
      'not a text post'
    );
    expect(postProblem(post({ isSelf: false, body: '' }), breadit)).toBe(
      'not a text post'
    );
  });

  it('rejects unsafe, removed and pinned posts', () => {
    expect(postProblem(post({ nsfw: true }), breadit)).toBe('nsfw');
    expect(postProblem(post({ spoiler: true }), breadit)).toBe('spoiler');
    expect(postProblem(post({ removed: true }), breadit)).toBe('removed');
    expect(postProblem(post({ body: '[deleted]' }), breadit)).toBe('removed');
    expect(postProblem(post({ stickied: true }), breadit)).toBe('stickied');
  });

  it('needs a body long enough to read, but not too long', () => {
    expect(
      postProblem(post({ body: 'x'.repeat(MIN_BODY_CHARS - 1) }), breadit)
    ).toBe('body too short');
    expect(postProblem(post({ body: 'x'.repeat(5000) }), breadit)).toBe(
      'body too long'
    );
    expect(postProblem(post({ title: 'Hi' }), breadit)).toBe('title too short');
  });

  it('accepts a title-only post (no body) when the title carries it', () => {
    const longTitle = 'x'.repeat(MIN_TITLE_ONLY_CHARS);
    const shortTitle = 'x'.repeat(MIN_TITLE_ONLY_CHARS - 1);
    expect(
      postProblem(post({ body: '', title: longTitle }), breadit)
    ).toBeNull();
    expect(postProblem(post({ body: '', title: shortTitle }), breadit)).toBe(
      'no body, title too short'
    );
  });

  it('rejects posts that name the sub in the title or body', () => {
    expect(
      postProblem(post({ title: 'First post on r/Breadit!' }), breadit)
    ).toBe('title names the sub');
    expect(
      postProblem(
        post({ body: `${BODY} Thanks breddit for the help.` }),
        breadit
      )
    ).toBe('body names the sub');
    expect(
      postProblem(post({ title: 'What is the most Canadian snack?' }), canada)
    ).toBe('title names the sub');
  });

  it('skips news and politics on news-heavy subs only', () => {
    const news = post({ title: 'Provincial election turnout numbers are out' });
    expect(postProblem(news, canada)).toBe('news or politics');
    expect(postProblem(news, breadit)).toBeNull();
    expect(
      postProblem(post({ title: 'Big week here', flair: 'Politics' }), canada)
    ).toBe('news or politics');
    expect(
      postProblem(post({ title: 'Saw the northern lights last night' }), canada)
    ).toBeNull();
  });

  it('rejects posts about suicide or self-harm, not ones that only sound close', () => {
    for (const title of [
      "I don't think I can keep going",
      'Anyone else feel like a burden?',
      'Goodbye everyone',
    ])
      expect(postProblem(post({ title }), breadit), title).toBe('self-harm');
    for (const title of [
      'Thinking about ending it with my running club',
      'My toddler would not wake up from his nap',
    ])
      expect(postProblem(post({ title }), breadit), title).toBeNull();
  });
});

describe('upbeatFirst', () => {
  it('tries complaints and Karen stories last, keeping the order otherwise', () => {
    const rant = post({
      id: 't3_rant',
      title: 'Rant: my landlord refuses to fix the heat',
      body: 'He ignores every text and now threatens to keep my deposit. I am sick of this, it is ridiculous and I am furious.',
    });
    const karen = post({
      id: 't3_karen',
      title: 'Restaurant refused my coupon so I asked for the manager',
    });
    const loaf = post({ id: 't3_loaf' });
    const crumb = post({
      id: 't3_crumb',
      title: 'Finally nailed the crumb, so happy',
    });
    expect(upbeatFirst([rant, loaf, karen, crumb]).map((p) => p.id)).toEqual([
      't3_loaf',
      't3_crumb',
      't3_rant',
      't3_karen',
    ]);
  });
});

describe('looksLikeNews', () => {
  it('matches whole keywords in the title or flair', () => {
    expect(looksLikeNews('Minister resigns', null)).toBe(true);
    expect(looksLikeNews('Police called to the park', null)).toBe(true);
    expect(looksLikeNews('Cozy cabin weekend', 'News')).toBe(true);
    expect(looksLikeNews('Warm socks for winter', null)).toBe(false);
    expect(looksLikeNews('Taxidermy at the museum', null)).toBe(false);
  });
});

describe('looksLikeMeta', () => {
  it('catches posts about the sub itself', () => {
    for (const title of [
      'Mods can we please get a "no ai content" policy in here',
      'Dear mods, please ban low effort posts',
      'Can this sub stop posting the same question?',
      'New rule: no more giveaway posts',
      'Rule 4 should be enforced more',
      'Weekly questions megathread',
      '[Meta] Thoughts on the new flair system',
      'We need to ban AI images already',
      'The moderators removed my post for no reason',
      'This place has gone downhill',
      'Unpopular opinion: people here are elitist gatekeepers',
    ])
      expect(looksLikeMeta(title, null), title).toBe(true);
    expect(looksLikeMeta('Thoughts on the redesign', 'Meta')).toBe(true);
    expect(looksLikeMeta('Changes coming in December', 'Mod Post')).toBe(true);
  });

  it('leaves topic posts alone, gaming mods and strategy meta included', () => {
    for (const title of [
      'Best mods for a cozy 1.21 survival world',
      'Which mods can I run with shaders on a laptop?',
      'Is the current meta too reliant on blue decks?',
      'Finally finished my first sourdough loaf',
      'My AI opponent in Catan app is ruthless',
    ])
      expect(looksLikeMeta(title, null), title).toBe(false);
    expect(looksLikeMeta('Crumb shot', 'Sourdough')).toBe(false);
    expect(looksLikeMeta('Cozy farm pack update', 'Mods')).toBe(false);
  });
});

describe('subredditProblem', () => {
  const facts = (over: Partial<SubredditFacts> = {}): SubredditFacts => ({
    name: 'Breadit',
    subscribers: 1_000_000,
    createdAt: 0,
    nsfw: false,
    quarantined: false,
    iconUrl: null,
    description: null,
    ...over,
  });
  const posts = Array.from({ length: MIN_TEXT_POSTS }, () => post());

  it('needs the sub to exist, be safe, big enough and have text posts', () => {
    expect(subredditProblem(facts(), posts)).toBeNull();
    expect(subredditProblem(null, posts)).toBe('not found');
    expect(subredditProblem(facts({ nsfw: true }), posts)).toBe('nsfw');
    expect(subredditProblem(facts({ quarantined: true }), posts)).toBe(
      'quarantined'
    );
    expect(
      subredditProblem(facts({ subscribers: MIN_SUBSCRIBERS - 1 }), posts)
    ).toMatch(/members/);
    expect(
      subredditProblem(
        facts(),
        posts.map((p) => ({ ...p, isSelf: false, body: '' }))
      )
    ).toMatch(/text posts/);
    // A title-only post counts when its title carries it, a removed one never.
    const titleOnly = (title: string) =>
      posts.map((p) => ({ ...p, body: '', title }));
    expect(
      subredditProblem(facts(), titleOnly('x'.repeat(MIN_TITLE_ONLY_CHARS)))
    ).toBeNull();
    expect(
      subredditProblem(facts(), titleOnly('x'.repeat(MIN_TITLE_ONLY_CHARS - 1)))
    ).toMatch(/text posts/);
    expect(
      subredditProblem(
        facts(),
        posts.map((p) => ({ ...p, body: '[removed]' }))
      )
    ).toMatch(/text posts/);
  });
});

describe('pickTopComment', () => {
  const comment = (over: Partial<SourceComment> = {}): SourceComment => ({
    id: 't1_a',
    body: 'Lovely crumb, try a longer cold proof next time.',
    author: 'example_user',
    score: 10,
    stickied: false,
    removed: false,
    distinguished: false,
    ...over,
  });

  it('skips bots, pinned, removed and odd-length comments, and masks the name', () => {
    const picked = pickTopComment(
      [
        comment({ author: 'AutoModerator', stickied: true }),
        comment({ distinguished: true }),
        comment({ body: '[removed]' }),
        comment({ body: 'nice' }),
        comment({
          body: 'Welcome to r/Breadit, that crumb is lovely!',
          score: 7,
        }),
      ],
      breadit
    );
    expect(picked).toEqual({
      id: 't1_a',
      body: 'Welcome to r/?????, that crumb is lovely!',
      score: 7,
      author: 'example_user',
    });
    expect(pickTopComment([], breadit)).toBeNull();
  });

  it('needs at least MIN_COMMENT_WORDS words, by word count not length', () => {
    // 5 words: rejected even though it reads fine.
    expect(
      pickTopComment(
        [comment({ body: 'Kicks like a mule, honestly.' })],
        breadit
      )
    ).toBeNull();
    // 6 words: the same kind of short, punchy comment, now accepted.
    expect(
      pickTopComment(
        [comment({ body: 'Kicks like a mule, no joke.' })],
        breadit
      )?.body
    ).toBe('Kicks like a mule, no joke.');
  });

  it('truncates a comment past MAX_COMMENT_WORDS instead of rejecting it', () => {
    const long = Array.from(
      { length: MAX_COMMENT_WORDS + 10 },
      (_, i) => `word${String(i)}`
    ).join(' ');
    const picked = pickTopComment([comment({ body: long })], breadit);
    expect(picked?.body).toBe(
      `${Array.from({ length: MAX_COMMENT_WORDS }, (_, i) => `word${String(i)}`).join(' ')}…`
    );
  });

  it('cuts a comment of long words at a word break under MAX_COMMENT_CHARS', () => {
    const long = Array.from(
      { length: 12 },
      (_, i) => `https://example.com/${'x'.repeat(40)}/${String(i)}`
    ).join(' ');
    const picked = pickTopComment([comment({ body: long })], breadit);
    expect(picked).not.toBeNull();
    const body = picked?.body ?? '';
    expect(body.length).toBeLessThanOrEqual(MAX_COMMENT_CHARS + 1);
    expect(body.endsWith('…')).toBe(true);
    expect(long.startsWith(body.slice(0, -1))).toBe(true);
    expect(body.slice(0, -1).endsWith(' ')).toBe(false);
  });

  it('skips a comment that still names the sub after masking', () => {
    // Masking only replaces whole words; a name glued into a hashtag can't
    // be masked, so the comment would give the answer away as clue one.
    expect(
      pickTopComment(
        [
          comment({ body: 'Welcome to the #castironcooking club, friend!' }),
          comment({ body: 'Lovely seasoning, keep using it every day.' }),
        ],
        castiron
      )?.body
    ).toBe('Lovely seasoning, keep using it every day.');
  });
});

describe('plainDescription', () => {
  it('strips links, URLs and markdown down to plain sentences', () => {
    expect(
      plainDescription(
        '# Welcome\n\n**Bread** lovers. See the [wiki](https://x.test/wiki) ' +
          'or https://example.com.\n\n- Be nice\n- Post crumb shots &amp; more'
      )
    ).toBe(
      'Welcome Bread lovers. See the wiki or Be nice Post crumb shots & more'
    );
  });
});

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

describe('pickAbout', () => {
  it('drops a menu of links in favor of the prose around it', () => {
    expect(
      pickAbout(
        'Bakers share loaves and crumb shots here.\n\n' +
          '[Rules &raquo;](https://x.test/r) | [Wiki](https://x.test/w)\n' +
          '* [r/Breadit Night Mode](https://x.test/n)',
        breadit
      )
    ).toBe('Bakers share loaves and crumb shots here.');
  });

  it('falls back to link labels when the sidebar is only links', () => {
    expect(
      pickAbout(
        '* [Sourdough starter guide](https://x.test/s)\n' +
          '* [Kneading and shaping basics](https://x.test/k)',
        breadit
      )
    ).toBe('Sourdough starter guide Kneading and shaping basics');
  });

  it('masks the answer in a cleaned description', () => {
    expect(
      pickAbout(
        'Welcome to r/Breadit! A place to share your loaves and crumb shots.',
        breadit
      )
    ).toBe('Welcome to r/?????! A place to share your loaves and crumb shots.');
  });

  it('cuts a long description at a sentence end', () => {
    const long = `${'Bakers share loaves and crumb shots here. '.repeat(8)}End`;
    const about = pickAbout(long, breadit);
    expect(about?.length).toBeLessThanOrEqual(240);
    expect(about?.endsWith('here.')).toBe(true);
  });

  it('cuts at a word with an ellipsis when no sentence fits', () => {
    const about = pickAbout('loaves '.repeat(60), breadit);
    expect(about?.length).toBeLessThanOrEqual(240);
    expect(about?.endsWith('loaves...')).toBe(true);
  });

  it('returns null for missing, short or still-naming descriptions', () => {
    expect(pickAbout(null, breadit)).toBeNull();
    expect(pickAbout('Bread.', breadit)).toBeNull();
    expect(
      pickAbout(
        'All about #castironcookware and seasoning your pans.',
        castiron
      )
    ).toBeNull();
  });
});

describe('jargonWords', () => {
  it('never picks a crude word, however often it comes up', () => {
    const words = jargonWords(
      [
        'Fucking crumb again',
        'This fucking crumb',
        'Crumb shot, fucking finally',
      ],
      breadit
    );
    expect(words).toContain('crumb');
    expect(words).not.toContain('fucking');
  });

  it('ranks repeated distinctive words and drops common words and the name', () => {
    const words = jargonWords(
      [
        'Open crumb on my third loaf',
        'Why is my crumb gummy?',
        'Starter hooch, is it fine?',
        'Rye starter vs wheat starter',
        'Proud of this loaf for r/Breadit',
        'Breddit what am I doing wrong',
      ],
      breadit
    );
    expect(words.slice(0, 3)).toEqual(['starter', 'crumb', 'loaf']);
    expect(words).not.toContain('breadit');
    expect(words).not.toContain('breddit');
    expect(words).not.toContain('what');
    expect(words.length).toBeLessThanOrEqual(8);
  });

  it('drops the words of a spaced name', () => {
    const words = jargonWords(
      [
        'My cast iron skillet after a year',
        'Cast iron seasoning flaking off',
        'Stripping a cast iron skillet',
      ],
      castiron
    );
    expect(words).not.toContain('cast');
    expect(words).not.toContain('iron');
    expect(words[0]).toBe('skillet');
  });

  it('skips contractions, with or without the apostrophe', () => {
    const words = jargonWords(
      [
        "What's wrong with my crumb? It doesn't open",
        'Whats this crumb, it doesnt look right',
        'I don’t trust a gummy crumb',
        'Dont slice it warm',
      ],
      breadit
    );
    expect(words[0]).toBe('crumb');
    expect(words.filter((w) => /^(what|does|don)/.test(w))).toEqual([]);
  });

  it('ranks a word the sub leans on above an ordinary one used as often', () => {
    const words = jargonWords(
      [
        'Happy family, happy levain',
        'My family fed the levain',
        'Is this levain happy?',
        'Family photo with an autolyse',
      ],
      breadit
    );
    // Three titles each for levain, family and happy; autolyse only one.
    expect(words[0]).toBe('levain');
    expect(words.indexOf('autolyse')).toBeGreaterThan(words.indexOf('family'));
  });

  it('gives the forms of one word a single place, as most titles spell it', () => {
    const words = jargonWords(
      [
        'Scoring a boule',
        'Is my scoring too deep?',
        'She scored this one',
        'Best scorer for a boule',
      ],
      breadit
    );
    expect(words.filter((w) => w.startsWith('scor'))).toEqual(['scoring']);
  });
});

describe('pickTopPost', () => {
  it('takes the first usable title, image posts included', () => {
    const top = pickTopPost(
      [post({ id: 't3_img', isSelf: false, body: '', score: 90_000 })],
      breadit
    );
    expect(top).toEqual({
      title: 'My third loaf finally has an open crumb',
      score: 90_000,
      createdAt: 0,
      id: 't3_img',
      author: 'example_poster',
    });
  });

  it("skips today's post, NSFW, spoiler, removed, pinned and meta posts", () => {
    const top = pickTopPost(
      [
        post({ id: 't3_today' }),
        post({ id: 't3_n', nsfw: true }),
        post({ id: 't3_s', spoiler: true }),
        post({ id: 't3_r', removed: true }),
        post({ id: 't3_p', stickied: true }),
        post({ id: 't3_m', title: 'Dear mods, please ban AI loaves' }),
        post({ id: 't3_ok', title: 'Grandma taught me this rye at 91' }),
      ],
      breadit,
      new Set(['t3_today'])
    );
    expect(top?.title).toBe('Grandma taught me this rye at 91');
  });

  it('masks the name, and skips a title that still names it', () => {
    expect(
      pickTopPost([post({ title: 'Ten years of Breadit loaves' })], breadit)
        ?.title
    ).toBe('Ten years of ????? loaves');
    expect(
      pickTopPost([post({ title: 'My #castironcooking haul today' })], castiron)
    ).toBeNull();
  });

  it('skips news in news-heavy communities', () => {
    expect(
      pickTopPost([post({ title: 'Election results are in tonight' })], canada)
    ).toBeNull();
  });
});
