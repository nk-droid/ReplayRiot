import type { LevelDef } from './levels';
import type { SimulationState } from './simulation';

/**
 * A key that needs a living hand (`KeyDef.returnsIfCarrierDies`, stage
 * 144): the key counts for everyone only while whoever took it lives. If
 * its carrier dies (shot, eaten, shattered, lost, turned to stone), the key
 * flies back to its stand at the def's (x, y), uncollected, and the door
 * locks again. Anyone may take it again from there. The carrier is the
 * engine's `keyCarrier` (-1 you, i echo i), set when the key is touched.
 *
 * - Same rule for you and every echo, so recording matches replay.
 * - A stalled, feral or looping echo is alive: it keeps the key.
 * - Run once a tick after the key check, so a carrier killed this tick
 *   loses the key before the door is checked.
 */
export const stepKeyReturn = (state: SimulationState): void => {
  const def = state.level.key;
  const who = state.keyCarrier;
  if (!def?.returnsIfCarrierDies || !state.keyCollected) return;
  if (who === null || who === undefined) return;
  const carrier = who < 0 ? state.player : state.ghosts[who];
  if (carrier?.alive) return;
  state.keyCollected = false;
  state.keyCarrier = null;
  state.keyPosition = { x: def.x, y: def.y };
  state.events.push(`key-returned:${who}`);
};

// daily-053: the key carried across a beacon (`KeyDef.carried`).
/**
 * Whether this segment starts with the key in your hand: the key is
 * `carried` and an earlier segment's beacon required it. That beacon can't
 * light without the key held (by you, if it needs a living hand), so this
 * is exactly its snapshot.
 */
export const keyCarriedInto = (level: LevelDef, segment: number): boolean =>
  Boolean(level.key?.carried) &&
  (level.segments ?? [])
    .slice(0, Math.max(0, segment))
    .some((seg) => Boolean(seg.requires?.key));
