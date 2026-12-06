/**
 * Joining the app's community from the result card, so tomorrow's puzzle
 * shows up in the player's feed. Reddit can't tell the app whether someone
 * already belongs to the community (that read runs as the app account), so
 * this only remembers who joined through the game; anyone else is offered
 * the button, and joining twice is a no-op on Reddit's side.
 */
import type { Deps, User } from './deps';

/** Long enough to outlast the hackathon season; a stale "no" only re-shows the button. */
const KEEP_SECONDS = 365 * 24 * 60 * 60;

const joinedKey = (userId: string) => `joined:${userId}`;

export async function hasJoined(deps: Deps, user: User): Promise<boolean> {
  return (await deps.store.get(joinedKey(user.id))) !== undefined;
}

export async function joinCommunity(deps: Deps, user: User): Promise<void> {
  await deps.joinCommunity();
  await deps.store.set(joinedKey(user.id), '1', {
    expiration: new Date(deps.now().getTime() + KEEP_SECONDS * 1000),
  });
}
