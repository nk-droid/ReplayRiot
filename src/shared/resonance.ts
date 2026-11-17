import type { LevelDef } from './levels';
import { RACK_PEGS, rackPeg, rackTouches } from './racks';
import type { ActorState, SimulationState } from './simulation';

/**
 * The Resonance Arrow (stage 72, `plans/mechanics/bow_and_arrow.md` §7,
 * `corrupted_clones.md` §5). Most of it was already in the engine for
 * stage 150: the `resonance` count in every quiver, SWAP (Q) between Stun
 * and Resonance, and the hit itself (`stepShots` in `simulation.ts`): a
 * Resonance Arrow that reaches a corrupted echo purifies it at once and is
 * spent; the echo resumes its recording from where it stands, late by as
 * long as it was corrupted (a recording that has run out leaves it standing
 * still). Added here and beside it:
 *
 * - **Motes:** a Resonance Arrow destroys a rift mote for the rest of the
 *   run and is spent (`moteShotHit` in `motes.ts`; a Stun Arrow only
 *   disperses it for 4 s).
 * - **Racks:** a quiver rack also refills Resonance to the chamber's cap,
 *   on the same once-per-actor peg as its Stun Arrows. A runner with a full
 *   Stun quiver who spent their Resonance Arrow still draws from it.
 * - **The tuning-fork shrine** (`LevelDef.resonanceShrine`): a story object.
 *   Every actor spawns with the chamber's quiver, so the shrine gates
 *   nothing and replays need no special case; the client plays the grant
 *   (title card, chime) when you first stand in its light for 30 ticks.
 *
 * Pure state, stepped once a tick, so the server replays it exactly.
 */

/** The tuning-fork shrine: x is the fork's centre, y the floor it stands on. */
export type ResonanceShrineDef = { x: number; y: number };

/** The shrine's light reaches this far either side of the fork. */
export const SHRINE_HALF_WIDTH = 40;
/** ...and this high above its floor. */
export const SHRINE_LIGHT_HEIGHT = 120;
/** Standing in the light this long plays the grant. */
export const SHRINE_GRANT_TICKS = 30;

/** Whether a body (top-left x, y, 28 × 38) stands in the shrine's light. */
export const inShrineLight = (
  def: ResonanceShrineDef,
  actor: Pick<ActorState, 'x' | 'y' | 'alive'>,
  width = 28,
  height = 38
): boolean => {
  const cx = actor.x + width / 2;
  const feet = actor.y + height;
  return (
    actor.alive &&
    Math.abs(cx - def.x) <= SHRINE_HALF_WIDTH &&
    feet <= def.y + 1 &&
    feet >= def.y - SHRINE_LIGHT_HEIGHT
  );
};

/** Whether a chamber hands out Resonance Arrows (outside stage 150). */
export const levelUsesResonance = (level: LevelDef): boolean =>
  !level.lastEcho &&
  ((level.quiver?.resonance ?? 0) > 0 || Boolean(level.resonanceShrine));

/**
 * Racks refill Resonance too: whoever touches a rack (you, then clean
 * echoes) with fewer than the chamber's Resonance Arrows is filled back up,
 * on the peg `stepRacks` uses. A peg that `stepRacks` lit this very tick
 * (it refilled Stun) also refills Resonance; one spent on an earlier tick
 * gives nothing. Call right after `stepRacks`.
 */
export const stepResonanceRacks = (
  state: SimulationState,
  box: { actorWidth: number; actorHeight: number }
): void => {
  const defs = state.level.racks ?? [];
  const cap = state.level.quiver?.resonance ?? 0;
  if (defs.length === 0 || cap <= 0) return;
  const actors = [
    state.player,
    ...state.ghosts.filter((g) => g.strain === 'none'),
  ];
  for (const def of defs) {
    for (const a of actors) {
      const bow = a.bow;
      if (!a.alive || !bow || bow.resonance >= cap) continue;
      const peg = rackPeg(a);
      if (peg < 0) continue;
      if (!rackTouches(def, a.x, a.y, box.actorWidth, box.actorHeight)) {
        continue;
      }
      state.racks ??= {};
      const pegs = (state.racks[def.id] ??= new Array<number>(RACK_PEGS).fill(
        -1
      ));
      const used = pegs[peg] ?? -1;
      if (used >= 0 && used !== state.tick) continue;
      if (used < 0) {
        pegs[peg] = state.tick;
        state.events.push(
          `rack-used:${def.id}:${a.isGhost ? a.ghostIndex : -1}`
        );
      }
      bow.resonance = cap;
    }
  }
};
