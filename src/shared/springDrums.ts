import {
  chainHolderPoint,
  type ChainContext,
  type ChainTarget,
  type CounterweightDef,
  type CounterweightState,
} from './chain';
import type { PlatformDef, Point } from './levels';
import type { SimulationState } from './simulation';

/**
 * Spring-drum hanging weights (stage 133, `SPRINGDRUM_API.md`): a Light
 * counterweight (`CounterweightDef.return: 'springDrum'`) whose
 * environmental chain runs over a gantry pulley to a spring drum instead of
 * down a track. It is the stage-43 counterweight with its far side
 * spring-loaded instead of weighted:
 *
 * - it hangs free at its rest point `(x, rest)`; a reel brings it straight
 *   to the reeler (it stops beside them), a held chain drags it like a
 *   Light crate, and floors and walls stop it;
 * - each tick nothing reels it, the drum winds it straight back toward rest
 *   at reel speed, but never so far that a chain on it (held, tied or a
 *   bind) would be over-long: the drum (strength 1) can't stretch a link,
 *   so a taut one holds it where it is and a slack one is wound taut first;
 * - it isn't a platform (bodies pass it) and weighs a plate as one body.
 *
 * Same rules for the runner and every echo. Hooked from `chain.ts`
 * (target point, hook box, reel, drag, return, platforms, stop length) and
 * `pulleys.ts` (plates).
 */

/** A reeled spring weight stops with its centre this far from the hand. */
export const SPRING_WEIGHT_STOP = 36;
/** Half the weight's 40 px block (`COUNTERWEIGHT_SIZE`; no import cycle). */
const HALF = 20;
const EPS = 1e-6;

export const isSpringDrum = (def: CounterweightDef | undefined): boolean =>
  def?.return === 'springDrum';

const findDef = (
  state: SimulationState,
  id: string
): CounterweightDef | undefined =>
  (state.level.counterweights ?? []).find((c) => c.id === id);

/** Whether a chain target is a spring-drum weight. */
export const isSpringWeight = (
  state: SimulationState,
  t: ChainTarget
): boolean => t.kind === 'weight' && isSpringDrum(findDef(state, t.id));

/** A counterweight's centre now (a track weight's x never moves). */
export const weightCentre = (
  state: SimulationState,
  def: CounterweightDef
): Point | null => {
  const st = state.chain?.weights[def.id];
  return st ? { x: st.x ?? def.x, y: st.y } : null;
};

/**
 * A reel's turn on a spring weight: it comes straight (at most `step` px)
 * toward the reelers' side at hand height, the point `SPRING_WEIGHT_STOP`
 * from each hand on the side it hangs (1 px up, so on a floor it rests on
 * the floor beside you). Floors and walls stop it.
 */
export const reelSpringWeight = (
  state: SimulationState,
  id: string,
  hands: readonly Point[],
  step: number,
  platforms: readonly PlatformDef[]
): void => {
  const def = findDef(state, id);
  const st = state.chain?.weights[id];
  if (!def || !st || hands.length === 0) return;
  const x0 = st.x ?? def.x;
  const side = Math.sqrt(SPRING_WEIGHT_STOP * SPRING_WEIGHT_STOP - 1);
  let gx = 0;
  let gy = 0;
  for (const h of hands) {
    gx += h.x + (x0 >= h.x ? side : -side);
    gy += h.y - 1;
  }
  gx /= hands.length;
  gy /= hands.length;
  const d = Math.sqrt((gx - x0) * (gx - x0) + (gy - st.y) * (gy - st.y));
  st.reeledTick = state.tick;
  if (d < EPS) return;
  const k = Math.min(1, step / d);
  moveSpringWeight(def, st, (gx - x0) * k, (gy - st.y) * k, platforms);
};

/** Whether a platform stops the weight (echo/now glass and ledges sideways don't). */
const stops = (p: PlatformDef): boolean =>
  p.solid !== false && !p.solidFor && !p.id.startsWith('cw-');

const overlaps = (cx: number, cy: number, p: PlatformDef): boolean =>
  cx - HALF < p.x + p.width - EPS &&
  cx + HALF > p.x + EPS &&
  cy - HALF < p.y + p.height - EPS &&
  cy + HALF > p.y + EPS;

/**
 * Moves a spring weight by (dx, dy): x first, then y, each stopped at the
 * first solid face in its way (a ledge only from above), within its
 * `top`/`bottom` range. A platform it already overlaps never stops it.
 */
export const moveSpringWeight = (
  def: CounterweightDef,
  st: CounterweightState,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): void => {
  const x0 = st.x ?? def.x;
  const y0 = st.y;
  let nx = x0 + dx;
  for (const p of platforms) {
    if (!stops(p) || p.style === 'ledge' || overlaps(x0, y0, p)) continue;
    if (!overlaps(nx, y0, p)) continue;
    nx = dx > 0 ? Math.min(nx, p.x - HALF) : Math.max(nx, p.x + p.width + HALF);
  }
  let ny = Math.max(def.top, Math.min(def.bottom, y0 + dy));
  for (const p of platforms) {
    if (!stops(p) || overlaps(nx, y0, p)) continue;
    if (!overlaps(nx, ny, p)) continue;
    if (ny > y0 && y0 + HALF <= p.y + EPS) ny = Math.min(ny, p.y - HALF);
    else if (ny < y0 && p.style !== 'ledge') {
      ny = Math.max(ny, p.y + p.height + HALF);
    }
  }
  st.x = nx;
  st.y = ny;
};

/**
 * The largest s in [0, t] that keeps (r + s v) within L of the holder (r is
 * the weight minus the holder). Already over-long: only inward steps.
 */
const stepWithin = (
  rx: number,
  ry: number,
  vx: number,
  vy: number,
  L: number,
  t: number
): number => {
  const a = vx * vx + vy * vy;
  const b = 2 * (rx * vx + ry * vy);
  const c = rx * rx + ry * ry - L * L;
  if (a < EPS) return t;
  if (c > 0) return b < 0 ? t : 0;
  const s = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  return Math.max(0, Math.min(t, s));
};

/** The drums wind free weights home (after reels and drags this tick). */
export const stepSpringDrums = (
  state: SimulationState,
  ctx: ChainContext
): void => {
  const w = state.chain;
  if (!w) return;
  for (const def of state.level.counterweights ?? []) {
    if (!isSpringDrum(def)) continue;
    const st = w.weights[def.id];
    if (!st || st.reeledTick === state.tick) continue;
    const x0 = st.x ?? def.x;
    const vx = def.x - x0;
    const vy = def.rest - st.y;
    const d = Math.sqrt(vx * vx + vy * vy);
    if (d < EPS) continue;
    const speed =
      def.returnSpeed !== undefined ? def.returnSpeed / 60 : w.kit.reelPx;
    let t = Math.min(1, speed / d);
    for (const c of w.chains) {
      if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
      if (c.target.kind !== 'weight' || c.target.id !== def.id) continue;
      const H = chainHolderPoint(state, c);
      if (!H) continue;
      t = stepWithin(x0 - H.x, st.y - H.y, vx, vy, c.length, t);
    }
    if (t <= 0) continue;
    if (t >= 1) {
      // Home: land exactly on the rest point (no float drift).
      moveSpringWeight(def, st, vx, vy, ctx.platforms);
      if (Math.abs(st.x! - def.x) < EPS && Math.abs(st.y - def.rest) < EPS) {
        st.x = def.x;
        st.y = def.rest;
        state.events.push(`spring-drum-home:${def.id}`);
      }
      continue;
    }
    moveSpringWeight(def, st, vx * t, vy * t, ctx.platforms);
  }
};
