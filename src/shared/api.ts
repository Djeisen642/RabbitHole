/**
 * Request and response types shared by the client and the server. The
 * server never sends the answer, the unrevealed clues or the answer pool
 * while a round is being played; `result` only appears once it has ended.
 */
import type { ClueKind, RoundStatus } from './game/rules';

/** Today's post as the player sees it, with the community hidden. */
export type PostCard = {
  title: string;
  /** Plain text of the self post (text posts only). */
  body: string;
  score: number;
  comments: number;
  /** When the post was made, in ms since the epoch. */
  createdAt: number;
};

export type ClueView =
  | { kind: 'topComment'; body: string; score: number }
  | { kind: 'about'; text: string }
  | { kind: 'jargon'; words: string[] }
  /** The community's top post of all time; createdAt is ms since the epoch. */
  | { kind: 'topPost'; title: string; score: number; createdAt: number }
  /** createdYear is null when the founding date isn't known. */
  | { kind: 'stats'; subscribers: number; createdYear: number | null }
  | { kind: 'icon'; url: string };

/** One guess so far. A skipped guess has no name to show. */
export type GuessView = { name: string; correct: boolean; skipped: boolean };

export type Streak = { current: number; best: number };

export type WrongGuessBar = {
  name: string;
  count: number;
  /** Share of today's players who typed their guesses that made this one, 0 to 100. */
  percent: number;
};

export type RoundResult = {
  answer: string;
  /** What a cryptic name means and who the community is for, or null. */
  meaning: string | null;
  /** Every clue of the round, in reveal order. */
  clues: ClueView[];
  /** Clues used to solve, or null if the round was failed. */
  score: number | null;
  wrongGuesses: WrongGuessBar[];
  players: number;
  /** Where the Visit button goes. */
  visitUrl: string;
  shareText: string;
  /** The player's snoovatar, shown with their result, or null. */
  avatarUrl: string | null;
  /** The post the round was played in, for its comments, or null. */
  postUrl: string | null;
  /** The game's own community, linked so players can join for tomorrow's. */
  home: { community: string; url: string };
  /**
   * Where today's post and top comment came from, with who wrote them
   * (null when deleted or unknown). Null when the day's puzzle changed.
   */
  credit: {
    postUrl: string;
    postAuthor: string | null;
    commentUrl: string | null;
    commentAuthor: string | null;
    /**
     * The community's all-time top post, when the round showed it as a
     * clue; null otherwise, and for puzzles stored before it was kept.
     */
    topPostUrl: string | null;
    topPostAuthor: string | null;
  } | null;
};

export type PuzzleResponse = {
  type: 'puzzle';
  date: string;
  number: number;
  post: PostCard;
  /** The kinds of this round's clues, in order (contents stay hidden). */
  clueKinds: ClueKind[];
  /** The clues revealed so far. */
  clues: ClueView[];
  guesses: GuessView[];
  maxGuesses: number;
  guessesLeft: number;
  status: RoundStatus;
  streak: Streak;
  /** Null when the player is logged out; they can look but not guess. */
  username: string | null;
  result: RoundResult | null;
  /** The player has never finished a round: show them how to play. */
  firstTime: boolean;
  /**
   * This is the player's first typing round after picking from a list:
   * show them how typing a guess works.
   */
  typingIntro: boolean;
  /**
   * The options to pick from when this round is multiple choice (a new
   * player, or training wheels), or null when the player types a guess.
   */
  choices: string[] | null;
  /**
   * Offer this round some options ("Want some options?"), after a run of
   * losses. Answer with POST /api/choices before the first guess.
   */
  offer: boolean;
  /**
   * Set when this post is an earlier day's puzzle: it can still be played,
   * but not for the streak. `number` is today's puzzle, and `url` its post
   * once it's up.
   */
  today: { number: number; url: string | null } | null;
};

export type GuessRequest = {
  guess: string;
  /** The puzzle date the player is looking at (PuzzleResponse.date). */
  date: string;
};

/** The answer to the training-wheels offer (PuzzleResponse.offer). */
export type ChoicesRequest = {
  accept: boolean;
  /** The puzzle date the player is looking at (PuzzleResponse.date). */
  date: string;
};

export type SuggestResponse = {
  type: 'suggest';
  names: string[];
  /** How many names match in all; more than names.length when some are hidden. */
  total: number;
};

export type ErrorResponse = { type: 'error'; message: string };
