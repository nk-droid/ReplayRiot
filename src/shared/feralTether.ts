import type { ChainState, ChainTarget } from './chain';
import { ESCAPE_TICKS } from './enemyChain';
import type { PlatformDef, Point } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * A feral echo on the Gaol Chain (stage 76, `plans/mechanics/
 * chain_system.md` §4, `corrupted_clones.md` §4.4). Any echo is a chain
 * target (an older one, for an echo's hook); once it turns feral it is an
 * enemy on the chain instead of a Fixed anchor:
 *
 * - **Medium** (weight 2) while it hunts, **Light** (1) while a Stun Arrow
 *   holds it: one Chain I reels it only stunned (stun, reel, tie). A reel
 *   drags it along the floor, never lifts it, and stops it 44 px from the
 *   hand, out of reach.
 * - **Tether:** tied to a post (or held), it keeps hunting but its centre
 *   never gets farther from the knot than the chain's length. It strains
 *   there, pulled back along the floor, and weighs whatever plate it stands
 *   on. Toward the knot it is free: slack is danger.
 * - **Wrench free:** 180 ticks after it first strains taut (not from the
 *   tie) it tears loose: the chain breaks (`feral-gnawed-free:<i>`) and its
 *   owner reforges in 3 s (`chain.ts`).
 * - **Tether plates** (`SwitchDef.tetherPlate`): only a restrained beast
 *   (tethered or stunned) and crates weigh them, not you, clean echoes or a
 *   feral running loose.
 *
 * Every rule reads positions only (+ − × ÷ and Math.sqrt), so echoes and
 * the server replay it exactly.
 */

/** A tethered feral wrenches free this long after it first goes taut (3 s). */
export const FERAL_WRENCH_TICKS = ESCAPE_TICKS.feral;
/** A reeled feral stops this far (hand to centre) from the reeler. */
export const FERAL_STOP_LENGTH = 44;

const ACTOR_W = 28;
const ACTOR_H = 38;

/** The live feral echo a chain target is, or null (any other target). */
export const chainedFeral = (
  state: SimulationState,
  t: ChainTarget
): ActorState | null => {
  if (t.kind !== 'echo') return null;
  const g = state.ghosts[Number(t.id)];
  return g?.alive && g.strain === 'feral' ? g : null;
};

/**
 * A hook never bites what it was thrown from inside, but a body that runs
 * onto it in flight (a charging feral) is bitten: it is inside the body now
 * and more than a body's width from where it was thrown (`chain.ts`).
 */
export const bodyRanOntoHook = (
  hook: Point,
  box: { x: number; y: number; w: number; h: number },
  thrownFrom: Point
): boolean => {
  const inside =
    hook.x > box.x &&
    hook.x < box.x + box.w &&
    hook.y > box.y &&
    hook.y < box.y + box.h;
  if (!inside) return false;
  const dx = hook.x - thrownFrom.x;
  const dy = hook.y - thrownFrom.y;
  return dx * dx + dy * dy > ACTOR_W * ACTOR_W;
};

/** Medium awake, Light stunned; any other echo is a Fixed anchor. */
export const feralChainWeight = (
  state: SimulationState,
  t: ChainTarget
): number => {
  const g = chainedFeral(state, t);
  if (!g) return Infinity;
  return g.stunTicks > 0 ? 1 : 2;
};

/** Moves a feral along x, stopped by stone (as its own walk would be). */
const moveFeralX = (
  state: SimulationState,
  g: ActorState,
  dx: number,
  platforms: readonly PlatformDef[]
): void => {
  if (Math.abs(dx) < 1e-9) return;
  const worldW = Math.max(960, state.level.width ?? 960);
  g.x = Math.max(32, Math.min(worldW - 32 - ACTOR_W, g.x + dx));
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor === 'runner') continue;
    if (
      g.x + ACTOR_W > p.x &&
      g.x < p.x + p.width &&
      g.y + ACTOR_H > p.y + 4 &&
      g.y < p.y + p.height - 4
    ) {
      g.x = dx > 0 ? p.x - ACTOR_W : p.x + p.width;
    }
  }
};

/** A reel drags a (stunned) feral along the floor: across only. */
export const dragFeral = (
  state: SimulationState,
  t: ChainTarget,
  dx: number,
  platforms: readonly PlatformDef[]
): void => {
  const g = chainedFeral(state, t);
  if (g) moveFeralX(state, g, dx, platforms);
};

/**
 * Holds a feral's centre within `length` of the holder end `h`: it is pulled
 * back along the floor to the end of the chain (it strains there).
 */
export const leashFeral = (
  state: SimulationState,
  t: ChainTarget,
  h: Point,
  length: number,
  platforms: readonly PlatformDef[]
): void => {
  const g = chainedFeral(state, t);
  if (!g) return;
  const cx = g.x + ACTOR_W / 2;
  const dy = g.y + ACTOR_H / 2 - h.y;
  const room = length * length - dy * dy;
  const half = room > 0 ? Math.sqrt(room) : 0;
  const goal = Math.max(h.x - half, Math.min(h.x + half, cx));
  if (goal === cx) return;
  moveFeralX(state, g, goal - cx, platforms);
  g.vx = 0;
};

/**
 * Whether a body is a restrained beast: a feral echo tethered (a tied
 * chain on it) or held by a Stun Arrow. Only these weigh a tether plate.
 */
export const feralRestrained = (
  state: SimulationState,
  a: ActorState
): boolean => {
  if (!a.isGhost || !a.alive || a.strain !== 'feral') return false;
  if (a.stunTicks > 0) return true;
  const id = String(a.ghostIndex);
  return (state.chain?.chains ?? []).some(
    (c) => c.phase === 'tied' && c.target?.kind === 'echo' && c.target.id === id
  );
};

/**
 * Whether a tied enemy's escape clock runs this tick: always for mites and
 * sentinels (from the tie); for a feral only once it has strained, i.e.
 * walked out to the end of its chain (tied while charging at the knot, it
 * isn't straining yet).
 */
export const escapeClockRuns = (
  state: SimulationState,
  c: ChainState
): boolean => {
  if (c.chewTicks > 0 || !c.target || !c.tie) return true;
  const g = chainedFeral(state, c.target);
  if (!g) return true;
  const dx = g.x + ACTOR_W / 2 - c.tie.x;
  const dy = g.y + ACTOR_H / 2 - c.tie.y;
  const reach = c.length - 1;
  if (dx * dx + dy * dy < reach * reach) return false;
  // It came out to the chain's end this tick (away from the knot).
  const was = Math.abs(g.prevX + ACTOR_W / 2 - c.tie.x);
  return Math.abs(dx) > was + 1e-6;
};
