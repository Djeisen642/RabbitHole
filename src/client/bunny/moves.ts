// The bunny's moves: their names, timings and easing, and the behaviour
// rules that pick and gate them, kept pure so they can be tested without a
// DOM.

// The dive is quick, it's a reward: a fixed time for each half.
export const DIVE_MS = { pour: 760, climb: 820 };
export const PEEK_MS = { eyes: 550, wary: 180, rise: 320, duck: 150 };

export const ease = {
  linear: (t: number) => t,
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  // Gentler curves for sliding the loose line, so it never whips past.
  glide: (t: number) => (1 - Math.cos(Math.PI * t)) / 2,
  glideIn: (t: number) => 1 - Math.cos((Math.PI * t) / 2),
  glideOut: (t: number) => Math.sin((Math.PI * t) / 2),
  // Quick but not abrupt: for the dive's pour and climb.
  snapIn: (t: number) => t * (0.4 + 0.6 * t),
  snapOut: (t: number) => 1 - (1 - t) ** 2 * (1.6 - 0.6 * (1 - t)),
  back: (t: number) => {
    const c = 1.7;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
  },
};
export type EaseName = keyof typeof ease;

export type MoveName =
  | 'twitch'
  | 'thump'
  | 'scratch'
  | 'perk'
  | 'droop'
  | 'travel'
  | 'dive'
  | 'climb';

/** Idle for this long and the bunny starts thumping. */
export const QUIET_MS = 15000;
/**
 * The chance of a rare reaction after `misses` tries without one: zero right
 * after it happens, then `step` higher with each try that misses, up to 1.
 * Plain coin flips cluster (two in a row, then a long dry spell); this
 * spaces them out. A bigger step means a higher long-run rate.
 */
export function rampChance(step: number, misses: number): number {
  return Math.min(1, step * Math.max(0, misses));
}

/** How much the scratch chance climbs per idle beat without one: about one
 * beat in five or six is a scratch, never two in a row, and never more than
 * 15 twitches between scratches. */
export const SCRATCH_STEP = 0.07;

/** Which idle move to play, given how long things have been quiet, how many
 * beats since the last scratch, and a random roll in [0, 1). Scratches are
 * occasional, twitches the norm. */
export function idleMove(
  quietFor: number,
  misses: number,
  roll: number
): 'thump' | 'scratch' | 'twitch' {
  if (quietFor > QUIET_MS) return 'thump';
  return roll < rampChance(SCRATCH_STEP, misses) ? 'scratch' : 'twitch';
}

/** After a lost round, how much the fumble chance climbs per plain tap:
 * about a third of taps heap the bunny on the hole instead of a perk, never
 * two in a row and never more than three plain taps apart. */
export const FUMBLE_STEP = 0.35;

/** Whether a tap is a fumbled dive: only after a loss, only out of the hole,
 * and more likely with each plain tap since the last one (`roll` in [0, 1)). */
export function fumbles(
  lost: boolean,
  inHole: boolean,
  misses: number,
  roll: number
): boolean {
  return lost && !inHole && roll < rampChance(FUMBLE_STEP, misses);
}

/** After a pet finishes, further taps are ignored for this long so that
 * repeated tapping can't spam the animation. */
export const PET_COOLDOWN_MS = 4000;

/** Whether a tap at `now` pets the bunny. `readyAt` is when the last pet's
 * cooldown ends; a tap mid-animation (`busy`) never counts. */
export function canPet(now: number, readyAt: number, busy: boolean): boolean {
  return !busy && now >= readyAt;
}

/** Whether a move plays from where the bunny is. Once it has dived it stays
 * in the hole: only climbing brings it out, and nothing else plays there
 * (petting has its own in-hole peek). */
export function movePlays(name: MoveName, inHole: boolean): boolean {
  return inHole ? name === 'climb' : name !== 'climb';
}

/** Whether the bunny is in the hole after a move. */
export function inHoleAfter(name: MoveName, inHole: boolean): boolean {
  if (name === 'dive') return true;
  if (name === 'climb') return false;
  return inHole;
}
