import { INPUT_NONE, type InputBitmask } from './api';
import type { CannonDef } from './chain';
import type { CrateDef, PlatformDef } from './levels';
import type { CrateState, SimulationState } from './simulation';

/**
 * The Belfry's iron (stages 45 and 47; `plans/mechanics/chain_system.md`
 * §3.1, `environment_objects.md` §3): the two-pusher rule for iron crates,
 * bolted crates, and the storm cannons' timing for scripted solutions and
 * the client. Pure functions of the run's state, stepped once per 60 Hz
 * tick, so echoes and the server replay them exactly.
 *
 * - **Two-pusher rule.** One body can't shove an iron crate: it stops you
 *   like a wall (`simulation.ts`). Two bodies walking into the same face at
 *   once (they overlap; actors pass through each other) move it their way
 *   at 120 px/s. Pushers on opposite faces cancel. Stone is never shoved
 *   (`heavyCrates.ts`). A shoved crate stops at walls, other crates
 *   and bodies in its way, carries whoever stands on it, and falls off
 *   edges like any crate.
 * - **Bolted crates** (`CrateDef.fixed`) never move: nobody can shove
 *   them and to a chain they're Fixed (cover crates in a cannon lane).
 */

/** Two pushers move an iron crate this fast (px/s). */
export const IRON_PUSH_SPEED = 120;
/** A storm cannon glows this long before each shot (the tell). */
export const CANNON_TELL_TICKS = 30;

const ACTOR_W = 28;
const ACTOR_H = 38;

type Box = { x: number; y: number; w: number; h: number };

/**
 * Bodies that must push a crate the same way at once to move it. A stone
 * block is Heavy and never shoved: only chains move it (`heavyCrates.ts`).
 */
export const pushersNeeded = (def: CrateDef | undefined): number =>
  def?.fixed
    ? Infinity
    : def?.material === 'stone'
      ? Infinity
      : def?.material === 'iron'
        ? 2
        : 1;

/** Who pushes this crate this tick: east-facing and west-facing pushers. */
const pushersOf = (
  state: SimulationState,
  crate: CrateState
): { east: number; west: number; keys: Set<number> } => {
  let east = 0;
  let west = 0;
  const keys = new Set<number>();
  const actors = [state.player, ...state.ghosts];
  actors.forEach((a, i) => {
    if (!a.alive || !a.onGround) return;
    // Beside it (not on top of it), flush against a face, walking into it.
    if (a.y + ACTOR_H <= crate.y + 4 || a.y >= crate.y + crate.size) return;
    if (a.vx > 0 && Math.abs(a.x + ACTOR_W - crate.x) < 0.01) {
      east += 1;
      keys.add(i);
    } else if (a.vx < 0 && Math.abs(a.x - crate.x - crate.size) < 0.01) {
      west += 1;
      keys.add(i);
    }
  });
  return { east, west, keys };
};

/**
 * Slides a shoved crate up to `dx`, stopping at walls, other crates and
 * bodies that aren't pushing it; whoever stands on it rides along.
 * Returns how far it went.
 */
const shoveCrate = (
  state: SimulationState,
  crate: CrateState,
  dx: number,
  pushers: Set<number>,
  platforms: readonly PlatformDef[]
): number => {
  const s = crate.size;
  const dir = dx > 0 ? 1 : -1;
  const actors = [state.player, ...state.ghosts];
  const blocks: Box[] = [];
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor) continue;
    // Floors it rests on don't stop it (4 px of slack, as for walls).
    if (crate.y + s - 4 <= p.y || crate.y + 4 >= p.y + p.height) continue;
    blocks.push({ x: p.x, y: p.y, w: p.width, h: p.height });
  }
  for (const c of state.crates) {
    if (c === crate) continue;
    if (crate.y + s - 4 <= c.y || crate.y + 4 >= c.y + c.size) continue;
    blocks.push({ x: c.x, y: c.y, w: c.size, h: c.size });
  }
  actors.forEach((a, i) => {
    if (pushers.has(i) || !(a.alive || a.fate === 'petrified')) return;
    if (crate.y + s - 4 <= a.y || crate.y + 4 >= a.y + ACTOR_H) return;
    blocks.push({ x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H });
  });
  let move = Math.abs(dx);
  for (const b of blocks) {
    // Only what lies ahead in the push direction can stop it.
    const gap = dir > 0 ? b.x - (crate.x + s) : crate.x - (b.x + b.w);
    if (gap < -0.01) continue;
    move = Math.min(move, Math.max(0, gap));
  }
  if (move <= 0) return 0;
  const riders = actors.filter(
    (a) =>
      a.alive &&
      a.onGround &&
      Math.abs(a.y + ACTOR_H - crate.y) <= 1 &&
      a.x + ACTOR_W > crate.x + 2 &&
      a.x < crate.x + s - 2
  );
  crate.x += dir * move;
  for (const a of riders) a.x += dir * move;
  return dir * move;
};

/**
 * The two-pusher rule, after every body moved this tick (and before crates
 * fall). Events: `iron-strain:<crateId>:<needed>` when a push too weak to
 * move it starts, `iron-shove:<crateId>` when a shove gets it moving.
 */
export const stepIronPushes = (
  state: SimulationState,
  platforms: readonly PlatformDef[]
): void => {
  for (const crate of state.crates) {
    if (!crate.heavy || crate.hung) {
      crate.push = 0;
      continue;
    }
    const def = state.level.crates.find((c) => c.id === crate.id);
    const need = pushersNeeded(def);
    const prev = crate.push ?? 0;
    const { east, west, keys } = pushersOf(state, crate);
    if (east + west === 0) {
      crate.push = 0;
      continue;
    }
    const net = east - west;
    let moved = 0;
    if (Math.abs(net) >= need) {
      const step = ((net > 0 ? 1 : -1) * IRON_PUSH_SPEED) / 60;
      moved = shoveCrate(state, crate, step, keys, platforms);
    }
    if (moved !== 0) {
      if (prev <= 0) state.events.push(`iron-shove:${crate.id}`);
      crate.push = Math.max(1, prev + 1);
    } else {
      if (prev >= 0 && Math.abs(net) < need) {
        state.events.push(
          `iron-strain:${crate.id}:${Number.isFinite(need) ? need : 0}`
        );
      }
      crate.push = Math.min(-1, prev - 1);
    }
  }
};

// ---------------------------------------------------------------------------
// Storm cannons: timing (the rules are in `chain.ts`)
// ---------------------------------------------------------------------------

/** Ticks until a cannon's next shot (0 on the tick it fires). */
export const cannonTicksToShot = (def: CannonDef, tick: number): number => {
  const off = def.offsetTicks ?? 0;
  if (tick < off) return off - tick;
  const period = Math.max(1, def.periodTicks);
  const k = (tick - off) % period;
  return k === 0 ? 0 : period - k;
};

/** Whether a cannon is glowing before a shot (its last 30 ticks). */
export const cannonCharging = (def: CannonDef, tick: number): boolean => {
  const left = cannonTicksToShot(def, tick);
  return left > 0 && left <= CANNON_TELL_TICKS;
};

/** Scripted-solution waypoints for the Belfry's cannons (`presets.ts`). */
export type IronWaypoint = {
  /**
   * Idle until cannon `id` fires its next shot (`fired`, the default), or
   * until none of its bolts is in flight (`clear`: the last one snapped).
   */
  kind: 'waitForCannon';
  id: string;
  until?: 'fired' | 'clear';
  maxTicks?: number;
};

export const isIronWaypoint = (a: { kind: string }): a is IronWaypoint =>
  a.kind === 'waitForCannon';

/**
 * Plays one cannon waypoint as the live actor. `advance` steps the run one
 * tick with an input and says whether it is still going.
 */
export const runIronWaypoint = (
  sim: SimulationState,
  a: IronWaypoint,
  advance: (input: InputBitmask) => boolean
): boolean => {
  const limit = a.maxTicks ?? 600;
  if (a.until === 'clear') {
    for (let i = 0; i < limit; i += 1) {
      const flying = (sim.chain?.bolts ?? []).some((b) => b.cannonId === a.id);
      if (!flying) return true;
      if (!advance(INPUT_NONE)) return false;
    }
    return sim.status === 'running';
  }
  for (let i = 0; i < limit; i += 1) {
    if (!advance(INPUT_NONE)) return false;
    if (sim.events.includes(`cannon-fired:${a.id}`)) return true;
  }
  return sim.status === 'running';
};
