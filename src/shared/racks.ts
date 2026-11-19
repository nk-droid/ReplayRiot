import type { LevelDef } from './levels';
import { quiverCap, quiverHeld, refillQuiverCap } from './quiverCap';
import type { ActorState, SimulationState } from './simulation';

/**
 * Quiver racks (`plans/campaign/stages/stage_024.md`): a post on the floor
 * with three pegs, one per actor. You take peg 0, echo 1 peg 1, echo 2
 * peg 2. Touching the rack refills your Stun Arrows to its cap (the
 * chamber's quiver unless it sets its own), once per run, and your peg goes
 * dark. A peg is only spent when it adds arrows: brushing past with a full
 * quiver keeps it lit. Corrupted echoes can't use a rack (as with pickups).
 * Pure state, stepped once a tick, so every replay sees the same pegs.
 */
export type RackDef = {
  id: string;
  /** The rack's centre; it stands 80 px tall on the floor at y + 40. */
  x: number;
  y: number;
  /** Stun Arrows it refills you to (default: the chamber's `quiver.stun`). */
  arrows?: number;
};

export const RACK_PEGS = 3;
/** You touch it when your box overlaps this one (centred on x, y). */
export const RACK_HALF_WIDTH = 16;
export const RACK_HALF_HEIGHT = 40;

/** Each rack's pegs: the tick each one was used, or -1 while it's lit. */
export type RackPegs = number[];

/** The peg an actor uses (you: 0, echo i: i + 1), or -1 if it has none. */
export const rackPeg = (
  actor: Pick<ActorState, 'isGhost' | 'ghostIndex'>
): number => {
  const peg = actor.isGhost ? actor.ghostIndex + 1 : 0;
  return peg >= 0 && peg < RACK_PEGS ? peg : -1;
};

/**
 * How many Stun Arrows a rack fills a quiver to. Under a quiver cap
 * (stage 145, `quiverCap.ts`): arrows of any owned kind, at most the cap.
 */
export const rackCap = (level: LevelDef, rackId: string): number => {
  const def = (level.racks ?? []).find((r) => r.id === rackId);
  const total = quiverCap(level);
  if (total !== null) return Math.min(total, Math.max(0, def?.arrows ?? total));
  return Math.max(0, def?.arrows ?? level.quiver?.stun ?? 3);
};

/** A rack's pegs this tick (all lit before anyone has touched it). */
export const rackPegs = (
  state: Pick<SimulationState, 'racks'>,
  rackId: string
): RackPegs => state.racks?.[rackId] ?? new Array<number>(RACK_PEGS).fill(-1);

/** Whether a box (top-left x, y) touches a rack. */
export const rackTouches = (
  def: RackDef,
  x: number,
  y: number,
  w: number,
  h: number
): boolean =>
  x + w > def.x - RACK_HALF_WIDTH &&
  x < def.x + RACK_HALF_WIDTH &&
  y + h > def.y - RACK_HALF_HEIGHT &&
  y < def.y + RACK_HALF_HEIGHT;

/**
 * Refills whoever touches a rack: you first, then clean echoes in order.
 * Each actor gets its own peg once per run; the event is
 * `rack-used:<rackId>:<owner>` (owner -1 for you, else the echo's index).
 */
export const stepRacks = (
  state: SimulationState,
  box: { actorWidth: number; actorHeight: number }
): void => {
  const defs = state.level.racks ?? [];
  if (defs.length === 0) return;
  const actors = [
    state.player,
    ...state.ghosts.filter((g) => g.strain === 'none'),
  ];
  for (const def of defs) {
    const cap = rackCap(state.level, def.id);
    const capped = quiverCap(state.level) !== null;
    for (const a of actors) {
      const bow = a.bow;
      if (!a.alive || !bow) continue;
      if ((capped ? quiverHeld(state.level, bow) : bow.stun) >= cap) continue;
      const peg = rackPeg(a);
      if (peg < 0) continue;
      if (!rackTouches(def, a.x, a.y, box.actorWidth, box.actorHeight))
        continue;
      state.racks ??= {};
      const pegs = (state.racks[def.id] ??= new Array<number>(RACK_PEGS).fill(
        -1
      ));
      if ((pegs[peg] ?? -1) >= 0) continue;
      pegs[peg] = state.tick;
      if (capped) refillQuiverCap(state.level, bow, cap);
      else bow.stun = cap;
      state.events.push(`rack-used:${def.id}:${a.isGhost ? a.ghostIndex : -1}`);
    }
  }
};
