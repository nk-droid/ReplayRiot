import { BAT_CONTACT_RADIUS, batHittable } from './bats';
import { moverTopLeft } from './fields';
import type { MoverDef, Point } from './levels';
import { MITE_HURT_HEIGHT, MITE_WIDTH } from './mites';
import type { SimulationState } from './simulation';

/**
 * The Storm-Engine Belfry's pieces (stages 46–50), on top of the Gaol
 * Chain's arc nodes, sockets and cannons (`chain.ts`):
 *
 * - Arc node lugs: a node's body (radius `r`) is lethal; its hook point is
 *   a brass lug on an insulated stub or drop-cable (`ArcNodeDef.lug`), safe
 *   to touch. `lug: null` is a bare sparking node nobody can hook.
 * - Powered lifts: a `pingpong` mover with a `switchId` (a socket, a plate,
 *   any circuit) runs its round only while that circuit is on. Its clock
 *   stops when the power dies, so it stops where it is, and picks up from
 *   there when the power comes back.
 * - Conduction: an enemy touching a live chain (one bridging a live node or
 *   charged by a bolt) is stunned while it touches and for 2 s after.
 *   Mites, chime bats (they drop, out of the world over a pit) and
 *   sentinels or hounds. No arrow diminishing returns. Actors are never
 *   hurt by a live chain.
 *
 * Everything is a pure function of the run's state, stepped once a tick.
 */

/** An enemy stays stunned this long after it last touched a live chain. */
export const SHOCK_STUN_TICKS = 120;
/** A bare arc node is lethal within this of its centre unless it sets `r`. */
export const ARC_NODE_BODY_RADIUS = 16;

// ---------------------------------------------------------------------------
// Arc node lugs
// ---------------------------------------------------------------------------

/** The parts of an arc node these rules read (`ArcNodeDef` in `chain.ts`). */
type NodeShape = { x: number; y: number; r?: number; lug?: Point | null };

/** Where a hook bites an arc node: its lug, its body (no lug), or nowhere. */
export const nodeHookPoint = (n: NodeShape): Point | null =>
  n.lug === null ? null : (n.lug ?? { x: n.x, y: n.y });

/** How close to its centre an arc node's body kills. */
export const nodeBodyRadius = (n: NodeShape): number =>
  n.r ?? ARC_NODE_BODY_RADIUS;

/**
 * Whether an arc node is live: its `switchId` circuit (if any) is on, and
 * none of its `cutBySwitchIds` is held (stage 84: a plate wired to a node
 * cuts it). A pure function of this tick's switches; chains, sockets, the
 * node's own body and electrified water (`electricWater.ts`) all read it.
 */
export const arcNodeLive = (state: SimulationState, id: string): boolean => {
  const n = (state.level.arcNodes ?? []).find((x) => x.id === id);
  if (!n) return false;
  if (n.switchId && !state.activeSwitches[n.switchId]) return false;
  return !(n.cutBySwitchIds ?? []).some((s) => state.activeSwitches[s]);
};

// ---------------------------------------------------------------------------
// Powered lifts
// ---------------------------------------------------------------------------

/** A pingpong mover wired to a circuit: it runs only while that is on. */
export const isPoweredMover = (m: MoverDef): boolean =>
  m.mode === 'pingpong' && m.switchId !== undefined;

/**
 * Powered lifts take their step. `stepMovers` (`fields.ts`) has just moved
 * every pingpong deck by the run clock and carried its riders; a powered
 * deck goes where its own clock (ticks powered) puts it instead, and its
 * riders are carried the difference. It reads last tick's switches, like
 * every lift.
 */
export const stepPoweredMovers = (state: SimulationState): void => {
  for (const m of state.level.movers ?? []) {
    if (!isPoweredMover(m)) continue;
    const clocks = (state.moverClocks ??= {});
    const was = clocks[m.id] ?? 0;
    const now = state.activeSwitches[m.switchId ?? ''] ? was + 1 : was;
    clocks[m.id] = now;
    const naive = state.movers[m.id] ?? moverTopLeft(m, state.tick + 1);
    const to = moverTopLeft(m, now);
    state.movers[m.id] = to;
    const dx = to.x - naive.x;
    const dy = to.y - naive.y;
    if (dx === 0 && dy === 0) continue;
    for (const a of [state.player, ...state.ghosts]) {
      if (a.alive && a.groundId === m.id) {
        a.x += dx;
        a.y += dy;
      }
    }
  }
};

// ---------------------------------------------------------------------------
// Conduction
// ---------------------------------------------------------------------------

type Segment = [Point, Point];

/** Squared distance from (x, y) to the segment a–b. */
const segDist2 = (x: number, y: number, a: Point, b: Point): number => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  let f = l2 > 0 ? ((x - a.x) * vx + (y - a.y) * vy) / l2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - x;
  const dy = a.y + vy * f - y;
  return dx * dx + dy * dy;
};

/** Whether the segment a–b touches a box (an end inside, or an edge crossed). */
const segTouchesBox = (
  a: Point,
  b: Point,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean => {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const axes: Array<[number, number, number, number]> = [
    [a.x, dx, x0, x1],
    [a.y, dy, y0, y1],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (d === 0) {
      if (p < lo || p > hi) return false;
      continue;
    }
    let ta = (lo - p) / d;
    let tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return true;
};

/**
 * Enemies touching a live chain (`segments`: every live chain's straight
 * runs this tick) are stunned while they touch and for 2 s after. The first
 * shock of a mite is `chain.ts`'s; this keeps it down while it touches.
 * Flying or rising chime bats drop (one lying on a live line stays down);
 * sentinels and hounds fall asleep.
 */
export const shockEnemies = (
  state: SimulationState,
  segments: readonly Segment[],
  stunFreshMites = false
): void => {
  if (segments.length === 0) return;
  const touches = (hit: (a: Point, b: Point) => boolean): boolean =>
    segments.some(([a, b]) => hit(a, b));
  for (const m of state.mites) {
    if (!stunFreshMites && m.mode !== 'stunned') continue;
    const x0 = m.x - MITE_WIDTH / 2;
    const y0 = m.y - MITE_HURT_HEIGHT;
    const hit = touches((a, b) =>
      segTouchesBox(a, b, x0, y0, x0 + MITE_WIDTH, m.y)
    );
    if (hit) {
      const wasStunned = m.mode === 'stunned';
      m.mode = 'stunned';
      m.stunTicks = Math.max(m.stunTicks, SHOCK_STUN_TICKS);
      m.airVx = 0;
      if (!wasStunned) state.events.push(`mite-stunned:${m.id}`);
    }
  }
  const r2 = BAT_CONTACT_RADIUS * BAT_CONTACT_RADIUS;
  for (const b of state.bats) {
    const lying = b.mode === 'lie';
    if (!lying && !batHittable(b)) continue;
    if (!touches((p, q) => segDist2(b.x, b.y, p, q) <= r2)) continue;
    if (lying) {
      // Kept down: its stun counts from now.
      b.hitTick = state.tick;
      b.stunTicks = Math.max(b.stunTicks, SHOCK_STUN_TICKS);
      continue;
    }
    b.mode = 'fall';
    b.vy = 0;
    b.hitTick = state.tick;
    b.stunTicks = SHOCK_STUN_TICKS;
    b.swoopTarget = -1;
    b.swoopTicks = 0;
    state.events.push(`bat-stunned:${b.id}`);
  }
  for (const sen of state.sentinels) {
    if (sen.leap) continue;
    const rr = sen.radius * sen.radius;
    if (!touches((p, q) => segDist2(sen.x, sen.y, p, q) <= rr)) continue;
    if (sen.stunTicks <= 0) state.events.push(`sentinel-stunned:${sen.id}`);
    sen.stunTicks = Math.max(sen.stunTicks, SHOCK_STUN_TICKS);
    sen.vx = 0;
    sen.alerted = false;
  }
};
