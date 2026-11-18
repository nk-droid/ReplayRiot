import { tearChainOff } from './chain';
import type { LevelDef, PlatformDef } from './levels';
import type { CrateState, SimulationState } from './simulation';

/**
 * Heavy stone crates (stage 91; `plans/mechanics/chain_system.md` §3.1–3.2,
 * `HEAVY_API.md`). A `material: 'stone'` crate is a stone block, Heavy (4):
 *
 * - **Unpushable.** No number of bodies shoves it (`ironCrates.ts`).
 * - **Weight 4 to a chain.** Only reels whose summed strength reaches 4
 *   move it: two Chain II reels from the same side (`chain.ts`). One reel
 *   hauls its reeler to the block, or just goes taut on a brace.
 * - **Slides only.** A chain drags it along the floor, never up, and it
 *   stops at walls, crates and bodies in its way (it bulldozes nobody):
 *   reeled to you, it stops flush against the nearest body ahead of it.
 * - **Topples free.** Once it has nothing under it, every chain on it, held
 *   or tied, is torn off: no chain holds a Heavy block up. Reeled over an
 *   edge, it drops straight down off that edge.
 * - **Sinks** in water (`water.ts`) and **counts as two bodies on a
 *   plate**, so one block holds a heavy plate (`weight: 2`) alone.
 *
 * Pure functions of the run's state, stepped once per 60 Hz tick, so echoes
 * and the server replay them exactly.
 */

/** A stone block's weight class to a chain. */
export const HEAVY_WEIGHT = 4;

const ACTOR_W = 28;
const ACTOR_H = 38;
/** Floors it rests on and ceilings over it don't stop a slide. */
const SLACK = 4;

/** A stone block a chain can move (stone, not bolted down). */
export const isHeavyCrate = (level: LevelDef, crateId: string): boolean => {
  const def = level.crates.find((c) => c.id === crateId);
  return def?.material === 'stone' && !def.fixed;
};

/** Bodies a crate counts as on a pressure plate: stone weighs two. */
export const plateBodiesOf = (level: LevelDef, crateId: string): number =>
  level.crates.find((c) => c.id === crateId)?.material === 'stone' ? 2 : 1;

/** Whether a box overlaps the crate's height band (with the slack). */
const besideCrate = (crate: CrateState, y: number, h: number): boolean =>
  crate.y + crate.size - SLACK > y && crate.y + SLACK < y + h;

/**
 * How far a chain can slide a Heavy block of `dx`: up to the first wall,
 * crate or body (a live actor or a statue) ahead of it, flush.
 */
export const heavySlideDx = (
  state: SimulationState,
  crateId: string,
  dx: number,
  platforms: readonly PlatformDef[]
): number => {
  const crate = state.crates.find((c) => c.id === crateId);
  if (!crate || dx === 0) return 0;
  const s = crate.size;
  const dir = dx > 0 ? 1 : -1;
  let move = Math.abs(dx);
  const stopAt = (x: number, w: number): void => {
    const gap = dir > 0 ? x - (crate.x + s) : crate.x - (x + w);
    if (gap < -0.01) return;
    move = Math.min(move, Math.max(0, gap));
  };
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor) continue;
    if (besideCrate(crate, p.y, p.height)) stopAt(p.x, p.width);
  }
  for (const c of state.crates) {
    if (c !== crate && besideCrate(crate, c.y, c.size)) stopAt(c.x, c.size);
  }
  for (const a of [state.player, ...state.ghosts]) {
    if (!(a.alive || a.fate === 'petrified')) continue;
    if (besideCrate(crate, a.y, ACTOR_H)) stopAt(a.x, ACTOR_W);
  }
  return dir * move;
};

/**
 * Before the chain step: a Heavy block with nothing under it (falling or
 * sinking) tears off every chain on it, held or tied. Each zips home.
 * Event: `heavy-topple:<crateId>`, once per fall.
 */
export const stepHeavyCrates = (state: SimulationState): void => {
  const w = state.chain;
  if (!w) return;
  for (const crate of state.crates) {
    if (crate.hung || crate.vy <= 0) continue;
    if (!isHeavyCrate(state.level, crate.id)) continue;
    const on = w.chains.filter(
      (c) =>
        (c.phase === 'attached' || c.phase === 'tied') &&
        c.target?.kind === 'crate' &&
        c.target.id === crate.id
    );
    if (on.length === 0) continue;
    for (const c of on) tearChainOff(state, c);
    state.events.push(`heavy-topple:${crate.id}`);
  }
};
