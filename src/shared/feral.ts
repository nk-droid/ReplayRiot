import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from './api';
import type { PlatformDef } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * The Feral strain's hunt (stage 70, `plans/mechanics/corrupted_clones.md`
 * §4.4, `enemies.md` §10). The strain itself, its 180 px/s pace, the kill
 * on touch, the bite that spreads it and the stun are in `simulation.ts`
 * (built with the drifting wakes of stage 131); this module is how a feral
 * chooses its moves, plus the tear telegraph.
 *
 * - It tears for 45 ticks after it breaks (the tell): still and harmless.
 * - It hunts the nearest uncorrupted actor, you or a clean echo, centre to
 *   centre (ties go to you), and stops within 8 px of its target's x.
 * - It hops a wall or a step it can clear (≤ 106 px, a runner's jump) and
 *   stops against a taller one. It jumps a gap ≤ 120 px and stops at the
 *   brink of a wider one; a drop with a floor below it takes.
 * - A target higher than it can jump (a perch 130 px up) it can't reach:
 *   it walks under it and waits, feet on the floor (it holds a plate).
 *
 * Every rule reads positions only, so the server replays it exactly.
 */

/** A feral tears (still, harmless) this long after it breaks (0.75 s). */
export const FERAL_TEAR_TICKS = 45;
/** The tallest wall or step a feral hops (a runner's full jump). */
export const FERAL_CLIMB = 106;
/** The widest gap a feral jumps; it stops at the brink of a wider one. */
export const FERAL_GAP = 120;
/** It stops this close to its target's x. */
const FERAL_STOP_DX = 8;

const ACTOR_W = 28;
const ACTOR_H = 38;

/** Whether a feral is still tearing (its 0.75 s tell): it can't hurt yet. */
export const feralTearing = (g: ActorState): boolean =>
  g.strain === 'feral' && g.strainTicks < FERAL_TEAR_TICKS;

/** Whom a feral hunts: the nearest uncorrupted actor (you win ties). */
export const feralTarget = (
  state: SimulationState,
  feral: ActorState
): ActorState | null => {
  const cx = feral.x + ACTOR_W / 2;
  const cy = feral.y + ACTOR_H / 2;
  let target: ActorState | null = null;
  let bestD = Infinity;
  const candidates = [
    state.player,
    ...state.ghosts.filter((g) => g.strain === 'none'),
  ];
  for (const c of candidates) {
    if (!c.alive || c === feral) continue;
    const dx = c.x + ACTOR_W / 2 - cx;
    const dy = c.y + ACTOR_H / 2 - cy;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      target = c;
    }
  }
  return target;
};

/** Stone (not one-way ledges) in a box. */
const wallIn = (
  platforms: readonly PlatformDef[],
  x: number,
  y: number,
  w: number,
  h: number
): boolean =>
  platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      x + w > p.x &&
      x < p.x + p.width &&
      y + h > p.y &&
      y < p.y + p.height
  );

/** A surface (ledges too) whose top crosses column x between y0 and y1. */
const surfaceIn = (
  platforms: readonly PlatformDef[],
  x: number,
  y0: number,
  y1: number
): boolean =>
  platforms.some(
    (p) => x >= p.x && x <= p.x + p.width && p.y >= y0 && p.y <= y1
  );

/**
 * At a brink: whether the feral goes on. A drop with anything below it is
 * taken (hopping, as before); over a pit it jumps only if the far side is
 * within 120 px of the lip.
 */
const brinkCrossable = (
  state: SimulationState,
  feral: ActorState,
  dir: -1 | 1,
  platforms: readonly PlatformDef[]
): boolean => {
  const worldH = Math.max(540, state.level.height ?? 540);
  const cx = feral.x + ACTOR_W / 2;
  const feet = feral.y + ACTOR_H;
  let lip = cx + dir * 24;
  for (let d = 0; d <= 24; d += 2) {
    if (!surfaceIn(platforms, cx + dir * d, feet - 2, feet + 40)) {
      lip = cx + dir * d;
      break;
    }
  }
  if (surfaceIn(platforms, lip + dir * 4, feet - 2, worldH + 40)) return true;
  for (let d = 8; d <= FERAL_GAP; d += 4) {
    if (surfaceIn(platforms, lip + dir * d, feet - FERAL_CLIMB, worldH)) {
      return true;
    }
  }
  return false;
};

/**
 * What a feral does this tick: hunt its target (`feralTarget`) at a run,
 * hop what it can clear, stop at what it can't (a tall wall, a wide pit,
 * a perch out of reach), and wait out its tear first.
 */
export const feralHuntInput = (
  state: SimulationState,
  feral: ActorState,
  platforms: readonly PlatformDef[]
): InputBitmask => {
  if (feralTearing(feral)) return INPUT_NONE;
  const target = feralTarget(state, feral);
  if (!target) return INPUT_NONE;
  const dx = target.x - feral.x;
  const dir: -1 | 0 | 1 = dx > FERAL_STOP_DX ? 1 : dx < -FERAL_STOP_DX ? -1 : 0;
  const run =
    dir > 0 ? INPUT_RIGHT : dir < 0 ? INPUT_LEFT : (INPUT_NONE as number);
  // In the air it keeps Jump held while rising: a full runner's jump.
  if (!feral.onGround) return feral.vy < 0 ? run | INPUT_JUMP : run;
  const feet = feral.y + ACTOR_H;
  const above = target.y < feral.y - 40 && Math.abs(dx) < 100;
  // Up at a target it can reach; one it can't, it waits under.
  if (above && target.y + ACTOR_H >= feet - FERAL_CLIMB)
    return run | INPUT_JUMP;
  if (dir === 0) return run;
  const ahead = feral.x + dir * 10;
  if (wallIn(platforms, ahead, feral.y + 4, ACTOR_W, ACTOR_H - 8)) {
    const clear = !wallIn(
      platforms,
      ahead,
      feet - FERAL_CLIMB - ACTOR_H,
      ACTOR_W,
      ACTOR_H
    );
    return clear ? run | INPUT_JUMP : INPUT_NONE;
  }
  const cx = feral.x + ACTOR_W / 2;
  if (!surfaceIn(platforms, cx + dir * 24, feet - 2, feet + 40)) {
    return brinkCrossable(state, feral, dir, platforms)
      ? run | INPUT_JUMP
      : INPUT_NONE;
  }
  return run;
};
