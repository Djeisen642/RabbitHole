import type { PoolCategory, PoolEntry } from './pool';

/**
 * Communities a player can guess that are never the answer: big subs whose
 * posts are mostly photos, videos, links or memes, so the daily picker
 * couldn't find text posts there anyway (see `pool-data.ts` for the answer
 * pool). Listing them means a player who types r/cats gets it as a guess
 * instead of a refusal, and the suggestions don't reveal which subs can be
 * answers.
 *
 * Never checked by the picker, so a misspelled name here only shows up as a
 * guess nobody can type. Aliases follow the same rules as the answer pool's.
 */

const g = (
  category: PoolCategory,
  name: string,
  aliases: readonly string[] = []
): PoolEntry => ({ name, aliases, category });

export const GUESS_ONLY_DATA: readonly PoolEntry[] = [
  // Animals
  g('animals', 'aww'),
  g('animals', 'cats'),
  g('animals', 'dogs'),
  g('animals', 'rarepuppers', ['rare puppers']),
  g('animals', 'corgi', ['corgis']),
  g('animals', 'Eyebleach', ['eye bleach']),
  g('animals', 'AnimalsBeingDerps', ['animals being derps']),
  g('animals', 'AnimalsBeingBros', ['animals being bros']),

  // Food and drink
  g('food', 'food'),
  g('food', 'Baking'),
  g('food', 'Sourdough'),
  g('food', 'Pizza'),
  g('food', 'grilling'),
  g('food', 'smoking'),
  g('food', 'BBQ', ['barbecue']),
  g('food', 'ramen'),
  g('food', 'sushi'),
  g('food', 'Cheese'),
  g('food', 'cocktails'),
  g('food', 'beer'),
  g('food', 'whiskey', ['whisky']),
  g('food', 'GifRecipes', ['gif recipes']),

  // Making and collecting
  g('hobby', 'lego'),
  g('hobby', 'Pottery'),
  g('hobby', 'crochet'),
  g('hobby', 'knitting'),
  g('hobby', 'Embroidery'),
  g('hobby', 'woodworking'),
  g('hobby', 'somethingimade', ['something i made']),
  g('hobby', '3Dprinting', ['3d printing']),
  g('hobby', 'Warhammer40k', ['warhammer', '40k']),
  g('hobby', 'minipainting', ['mini painting']),
  g('hobby', 'cosplay'),
  g('hobby', 'Art'),
  g('hobby', 'drawing'),
  g('hobby', 'tattoos', ['tattoo']),
  g('hobby', 'malefashionadvice', ['male fashion advice', 'mfa']),
  g('hobby', 'femalefashionadvice', ['female fashion advice', 'ffa']),
  g('hobby', 'sneakers'),
  g('hobby', 'cars'),
  g('hobby', 'motorcycles'),
  g('hobby', 'Justrolledintotheshop', ['just rolled into the shop']),
  g('collecting', 'battlestations'),
  g('tech', 'pcmasterrace', ['pc master race', 'pcmr']),

  // Plants, outdoors and nature
  g('nature', 'Bonsai'),
  g('nature', 'succulents'),
  g('nature', 'plantclinic', ['plant clinic']),
  g('nature', 'whatsthisplant', ['whats this plant']),
  g('nature', 'whatsthisbug', ['whats this bug']),
  g('nature', 'mycology'),
  g('nature', 'foraging'),
  g('outdoors', 'hiking'),
  g('outdoors', 'camping'),
  g('outdoors', 'NationalParks', ['national parks']),

  // Space and science
  g('science', 'space'),
  g('science', 'Astronomy'),
  g('science', 'astrophotography'),
  g('science', 'telescopes'),
  g('science', 'nasa'),
  g('science', 'science'),
  g('science', 'dataisbeautiful', ['data is beautiful']),
  g('science', 'Futurology'),

  // Links, news and the front page
  g('news', 'todayilearned', ['today i learned', 'til']),
  g('news', 'worldnews', ['world news']),
  g('news', 'news'),
  g('news', 'technology'),
  g('news', 'OutOfTheLoop', ['out of the loop']),
  g('humor', 'pics'),
  g('humor', 'gifs'),
  g('humor', 'videos'),
  g('humor', 'funny'),
  g('humor', 'memes'),
  g('humor', 'wholesomememes', ['wholesome memes']),
  g('humor', 'PrequelMemes', ['prequel memes']),
  g('humor', 'ProgrammerHumor', ['programmer humor']),
  g('humor', 'mildlyinteresting', ['mildly interesting']),
  g('humor', 'mildlyinfuriating', ['mildly infuriating']),
  g('humor', 'Damnthatsinteresting', ['damn thats interesting']),
  g('humor', 'oddlysatisfying', ['oddly satisfying']),
  g('humor', 'BeAmazed', ['be amazed']),
  g('humor', 'Unexpected'),
  g('humor', 'facepalm'),
  g('humor', 'CrappyDesign', ['crappy design']),
  g('humor', 'MadeMeSmile', ['made me smile']),
  g('humor', 'HumansBeingBros', ['humans being bros']),
  g('learning', 'coolguides', ['cool guides']),
  g('tech', 'InternetIsBeautiful', ['internet is beautiful']),

  // Life and stories
  g('life', 'AmItheAsshole', ['am i the asshole', 'aita']),
  g('life', 'relationship_advice', ['relationship advice']),
  g('life', 'tifu'),
  g('life', 'UnresolvedMysteries', ['unresolved mysteries']),
  g('life', 'malelivingspace', ['male living space']),
  g('life', 'InteriorDesign', ['interior design']),
  g('life', 'CozyPlaces', ['cozy places']),

  // Money
  g('work', 'wallstreetbets', ['wall street bets', 'wsb']),
  g('work', 'stocks'),
  g('work', 'investing'),
  g('work', 'CryptoCurrency', ['crypto']),
  g('work', 'Bitcoin'),
  g('work', 'RealEstate', ['real estate']),

  // Sports
  g('sports', 'nba'),
  g('sports', 'nfl'),
  g('sports', 'soccer'),
  g('sports', 'baseball'),
  g('sports', 'hockey'),
  g('sports', 'formula1', ['f1', 'formula 1']),
  g('sports', 'MMA'),

  // Games
  g('gaming', 'gaming'),
  g('gaming', 'Minecraft'),
  g('gaming', 'pokemon'),
  g('gaming', 'zelda'),
  g('gaming', 'Eldenring', ['elden ring']),
  g('gaming', 'leagueoflegends', ['league of legends', 'lol']),
  g('gaming', 'Overwatch'),
  g('gaming', 'FortNiteBR', ['fortnite']),
  g('gaming', 'AnimalCrossing', ['animal crossing']),
  g('gaming', 'Terraria'),
  g('gaming', 'NintendoSwitch', ['nintendo switch']),
  g('gaming', 'PS5'),
  g('gaming', 'xbox'),

  // Movies, TV, music and fandoms
  g('media', 'movies'),
  g('media', 'television', ['tv']),
  g('media', 'Music'),
  g('media', 'hiphopheads', ['hip hop heads']),
  g('media', 'anime'),
  g('media', 'manga'),
  g('media', 'OnePiece', ['one piece']),
  g('media', 'comics'),
  g('media', 'marvelstudios', ['marvel studios', 'marvel']),
  g('media', 'StarWars', ['star wars']),
  g('media', 'startrek', ['star trek']),
  g('media', 'lotr'),

  // Places
  g('places', 'travel'),
  g('places', 'europe'),
  g('places', 'japan'),
  g('places', 'korea'),
  g('places', 'france'),
  g('places', 'nyc', ['new york', 'new york city']),
  g('places', 'LosAngeles', ['los angeles']),
  g('places', 'chicago'),
  g('places', 'london'),
  g('places', 'toronto'),
  g('places', 'seattle'),
];
