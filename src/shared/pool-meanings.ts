/**
 * One line under the answer for pool names that are abbreviations or
 * insider terms, so a player who missed it learns what the name means and
 * who the community is for, rather than feeling it was never for them.
 * Keep each line welcoming and plain.
 * Keys use the pool's casing (a test checks each one is a pool entry).
 * Server only: the client sees a meaning just once the round has ended.
 */
export const POOL_MEANINGS: Readonly<Record<string, string>> = {
  printSF: 'Printed science fiction: book lovers trading sci-fi picks.',
  DMAcademy:
    'DM means Dungeon Master. New and seasoned game runners swap D&D tips here.',
  Pathfinder2e:
    'Pathfinder 2nd Edition, a tabletop RPG. Curious newcomers get plenty of help.',
  baduk: 'Baduk is the Korean name for the board game Go. Beginners welcome.',
  bjj: 'Short for Brazilian Jiu-Jitsu, the grappling martial art, from first class to black belt.',
  C25K: 'Short for Couch to 5K, a plan that takes non-runners to their first 5K.',
  Cosmere:
    "Brandon Sanderson's shared universe of fantasy books, for readers at any point in it.",
  aws: 'Short for Amazon Web Services, the cloud platform. Questions at every level.',
  HFY: 'Short for Humanity, F*** Yeah: sci-fi stories where aliens find humans amazing.',
  DnDBehindTheScreen:
    "D&D from behind the Dungeon Master's screen: tools and ideas for running games.",
  dndnext:
    'D&D Next was the early name for D&D 5th edition, the one most people play.',
  summonerschool:
    'League of Legends players are called summoners. This is where they learn.',
  asoiaf: 'Short for A Song of Ice and Fire, the books behind Game of Thrones.',
  JUSTNOMIL:
    'Short for Just No Mother-In-Law: support for difficult in-law situations.',
  xxfitness: 'XX as in the chromosomes: fitness talk by and for women.',
  Bogleheads:
    'Named for Vanguard founder John Bogle: simple, low-cost index investing.',
  churning: 'Earning credit card sign-up bonuses to pay for travel.',
  overemployed: 'People working two or more remote jobs at once.',
  Residency:
    'Doctors in residency, the hospital training years after medical school.',
  ems: 'Short for Emergency Medical Services: EMTs, paramedics and those training to be one.',
  edmproduction:
    'Making electronic dance music, from first beat to finished track.',
  LocalLLaMA:
    "Running AI language models, like Meta's Llama, on your own computer.",
  wow: 'Short for World of Warcraft.',
  civ: "Short for Sid Meier's Civilization, the turn-based strategy series.",
  Eve: 'EVE Online, a space MMO with a famously helpful new-player scene.',
  csharp: 'The C# programming language. Questions at every level.',
  cpp: 'The C++ programming language.',
  golang: 'The Go programming language.',
  godot: 'Godot, a free game engine popular with first-time game makers.',
  fantasybball: 'Short for fantasy basketball.',
  Anki: 'Anki, a free flashcard app for learning anything with spaced repetition.',
  litrpg:
    'Literary RPG: novels where the hero levels up like a game character.',
  ProgressionFantasy:
    'Fantasy where the hero visibly grows stronger, step by step.',
  ifyoulikeblank:
    'As in "if you like [blank], try this": recommendations for anything.',
  askTO: 'TO is Toronto: questions about living in or visiting the city.',
  SGExams: 'Students in Singapore helping each other through exams.',
  APStudents:
    'AP is Advanced Placement, the college-level courses in US high schools.',
  '40kLore':
    'The story and history behind Warhammer 40,000, for fans new and old.',
  teslore: 'The lore of The Elder Scrolls games, like Skyrim.',
  kdramarecommends: 'Finding your next Korean TV drama.',
  whitecoatinvestor:
    'Money advice for doctors (the white coat) and other high earners.',
  AskNetsec: 'Netsec means network security. Ask about staying safe online.',
  Shoestring: 'Travel on a shoestring budget.',
  WarCollege:
    'Military history and strategy, discussed like a staff college class.',
};

/** The line for an answer, or null when its name explains itself. */
export function poolMeaning(name: string): string | null {
  const key = Object.keys(POOL_MEANINGS).find(
    (k) => k.toLowerCase() === name.toLowerCase()
  );
  return key ? (POOL_MEANINGS[key] ?? null) : null;
}

/**
 * Spelled-out forms of a name that give it away just as much as the name
 * ("Humanity, F*** Yeah" for HFY). They are masked while a round is being
 * played, but aren't aliases: at the reveal the text should read as
 * written, and an alias would have been masked for good when the puzzle
 * was built.
 */
export const SPELLED_OUT: Readonly<Record<string, RegExp>> = {
  HFY: /\bhuman(?:ity|s)[\s,!-]*f(?:uck|u?\*+k?|\*+)?[\s,!-]*yeah\b/gi,
  bjj: /\bbrazilian[\s-]+jiu[\s-]*jitsu\b/gi,
  ems: /\bemergency medical services?\b/gi,
  JUSTNOMIL: /\bjust[\s-]*no[\s-]+mothers?[\s-]+in[\s-]+law\b/gi,
  aws: /\bamazon web services\b/gi,
  APStudents: /\badvanced placement\b/gi,
};

/**
 * All-caps short forms a community uses for its own topic ("IF" in
 * r/intermittentfasting). Like SPELLED_OUT they are masked only while a
 * round is played, and they match in capitals alone, so "if" and "at" stay
 * words. A short form inside shouted text ("WHAT IF", "IF OMAD") is left
 * alone, which misses a few but never masks a whole shouted sentence.
 */
export const SHORT_FORMS: Readonly<Record<string, readonly string[]>> = {
  intermittentfasting: ['IF'],
  Ultralight: ['UL'],
  AppalachianTrail: ['AT'],
  financialindependence: ['FI', 'FIRE'],
  FirstTimeHomeBuyer: ['FTHB'],
  WritingPrompts: ['WP'],
  electricvehicles: ['EV', 'EVs'],
  MachineLearning: ['ML'],
  RealTimeStrategy: ['RTS'],
  humanresources: ['HR'],
  JUSTNOMIL: ['MIL', 'MILs'],
  personalfinance: ['PF'],
  buildapc: ['BAPC'],
  harrypotter: ['HP'],
  StardewValley: ['SDV'],
  rpg: ['TTRPG', 'TTRPGs'],
};

/** The pattern for an answer's short forms, if it has any. */
export function shortForms(name: string): RegExp | null {
  const key = Object.keys(SHORT_FORMS).find(
    (k) => k.toLowerCase() === name.toLowerCase()
  );
  const forms = key ? SHORT_FORMS[key] : undefined;
  if (!forms) return null;
  // Not next to another all-caps word, and not AT&T.
  return new RegExp(
    `(?<!\\b[A-Z]{2,}[ \\t]+)\\b(?:${forms.join('|')})(?:['\u2019]?ing)?\\b(?![ \\t]+[A-Z]{2,}\\b|&)`,
    'g'
  );
}

/** The spelled-out pattern for an answer, if it has one. */
export function spelledOut(name: string): RegExp | null {
  const key = Object.keys(SPELLED_OUT).find(
    (k) => k.toLowerCase() === name.toLowerCase()
  );
  return key ? (SPELLED_OUT[key] ?? null) : null;
}
