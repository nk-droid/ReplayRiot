import { INPUT_LEFT, INPUT_NONE, INPUT_RIGHT, type InputBitmask } from './api';
import type { PlatformDef } from './levels';
import type {
  ActorState,
  CrateState,
  PickupState,
  SimulationState,
} from './simulation';
import { actorInWater } from './water';

/**
 * Updraft vents (stage 120, `plans/campaign/stages/stage_120.md`,
 * `environment_objects.md` §3, `engine_dependencies.md` Vents row): iron
 * grates in the floor breathing a column of warm air.
 *
 * - **In the draft** = a body's centre-x is inside the column and its feet
 *   (bottom) are below the column's top edge and not below its grate. One
 *   point per body: the foot point.
 * - **Lift:** in the draft gravity is −0.6 g (690 px/s² upward) and the rise
 *   is capped at `force` (200 px/s by default); a body already rising faster
 *   slows to the cap under normal gravity. Above the top edge gravity is
 *   normal again, so riders bob around the top edge (feet from about 17 px
 *   above it to about 29 px below it at 200 px/s).
 * - **Who rises:** the runner and echoes (not ferals: Medium; not stalled
 *   echoes or statues: stone), wooden crates (not hanging, not bolted down)
 *   and loose arrows. Iron and stone crates and enemies stay down.
 * - **Water wins:** a swimming actor swims and a crate the water holds
 *   floats or sinks (`water.ts`); the draft acts only above the surface.
 * - **Chains (`chain.ts`):** a holder in a draft has no footing. Held or
 *   reeled from a draft, a target below your hand is an anchor: the draft
 *   never hoists a load, it holds you at the chain's length (a floating
 *   crate keeps the water's own footing rule).
 *
 * Every rule reads positions only (+ − × ÷), so the server replays it
 * exactly and an echo floats exactly as it was recorded.
 */

export type VentRect = { x: number; y: number; w: number; h: number };

export type VentDef = {
  /** For the renderer and events (default `vent-<index>`). */
  id?: string;
  /** The column: `y` is its top edge (riders bob there), `y + h` the grate. */
  rect: VentRect;
  /** The rise-speed cap, px/s (default 200). */
  force?: number;
  /** No grate and no shimmer: only a trickle of seed-fluff (secrets). */
  hidden?: boolean;
  /** Segments it blows in (default: every segment). */
  activeInSegments?: number[];
};

/** The default rise-speed cap (px/s). */
export const VENT_DEFAULT_FORCE = 200;
/** Net upward acceleration in a draft: gravity −0.6 (px/s²). */
export const VENT_LIFT = 690;

const GRAVITY = 1150;
const DT = 1 / 60;
const ACTOR_W = 28;
const ACTOR_H = 38;
/** A body resting on the grate (bottom = the rect's bottom) is in the draft. */
const GRATE_SLACK = 0.5;

/** Whether a vent blows in this segment. */
export const ventActive = (def: VentDef, segment: number): boolean =>
  !def.activeInSegments || def.activeInSegments.includes(segment);

/** A vent's rise-speed cap (px/s). */
export const ventForce = (def: VentDef): number =>
  def.force ?? VENT_DEFAULT_FORCE;

/** A vent's id (its index when it has none). */
export const ventId = (def: VentDef, index: number): string =>
  def.id ?? `vent-${index}`;

/** Whether a foot point (x, footY) is inside a column's draft. */
export const inColumn = (r: VentRect, x: number, footY: number): boolean =>
  x >= r.x && x < r.x + r.w && footY > r.y && footY <= r.y + r.h + GRATE_SLACK;

/** The live vent whose draft holds the foot point (x, footY), or null. */
export const ventAt = (
  state: SimulationState,
  x: number,
  footY: number
): VentDef | null => {
  for (const v of state.level.vents ?? []) {
    if (ventActive(v, state.segment) && inColumn(v.rect, x, footY)) return v;
  }
  return null;
};

/** Whether the draft can lift this actor at all (Light, moving, alive). */
const liftable = (a: ActorState): boolean =>
  a.alive &&
  a.strain !== 'feral' &&
  a.strain !== 'stall' &&
  a.fate !== 'petrified';

/**
 * The rise cap if a vent's draft lifts this actor this tick, else null.
 * (`stepActorPhysics` checks swimming first: water wins.)
 */
export const actorDraft = (
  state: SimulationState,
  a: ActorState
): number | null => {
  if (!state.level.vents || !liftable(a)) return null;
  const v = ventAt(state, a.x + ACTOR_W / 2, a.y + ACTOR_H);
  return v ? ventForce(v) : null;
};

/** Whether an actor floats in a draft now (not swimming): no footing. */
export const actorInDraft = (state: SimulationState, a: ActorState): boolean =>
  actorDraft(state, a) !== null && actorInWater(state, a) === null;

/**
 * Held or reeled from a draft by holders who all float in one, a chain
 * target below every holder's hand is an anchor: the draft never hoists a
 * load on a chain, it holds you at the chain's length.
 */
export const draftAnchors = (
  state: SimulationState,
  holders: ReadonlyArray<{ actor: ActorState; handY: number }>,
  targetY: number
): boolean =>
  holders.length > 0 &&
  holders.every((h) => targetY > h.handY && actorInDraft(state, h.actor));

/**
 * The rise cap if a vent's draft lifts this crate, else null. Wooden crates
 * only (iron and stone are too heavy), not hanging, not bolted down. The
 * crate step skips crates the water holds, so water wins.
 */
export const crateDraft = (
  state: SimulationState,
  c: CrateState
): number | null => {
  if (!state.level.vents || c.hung || c.heavy) return null;
  const v = ventAt(state, c.x + c.size / 2, c.y + c.size);
  if (!v) return null;
  const def = state.level.crates.find((d) => d.id === c.id);
  return def?.fixed ? null : ventForce(v);
};

/** One tick of vertical speed in a draft with this rise cap. */
export const draftVy = (vy: number, cap: number): number =>
  vy < -cap
    ? Math.min(vy + GRAVITY * DT, -cap)
    : Math.max(vy - VENT_LIFT * DT, -cap);

/**
 * A loose arrow in a draft rises (stopped by stone undersides). Returns
 * false when it isn't in one (it falls as usual).
 */
export const liftPickup = (
  state: SimulationState,
  pk: PickupState,
  platforms: readonly PlatformDef[]
): boolean => {
  if (!state.level.vents) return false;
  const v = ventAt(state, pk.x, pk.y);
  if (!v) return false;
  const y0 = pk.y;
  pk.vy = draftVy(pk.vy, ventForce(v));
  pk.y += pk.vy * DT;
  if (pk.vy < 0) {
    for (const p of platforms) {
      if (p.style === 'ledge' || pk.x < p.x || pk.x > p.x + p.width) continue;
      const under = p.y + p.height;
      if (y0 >= under && pk.y < under) {
        pk.y = under;
        pk.vy = 0;
      }
    }
    if (pk.y < 0) {
      pk.y = 0;
      pk.vy = 0;
    }
  }
  return true;
};

/**
 * Bodies standing in a live column that the draft can't lift (iron and
 * stone crates, ferals): the renderer tags them "too heavy for the draft".
 */
export const heavyInDrafts = (
  state: SimulationState
): Array<{ x: number; y: number }> => {
  const out: Array<{ x: number; y: number }> = [];
  if (!state.level.vents) return out;
  for (const c of state.crates) {
    if (c.heavy && ventAt(state, c.x + c.size / 2, c.y + c.size)) {
      out.push({ x: c.x + c.size / 2, y: c.y });
    }
  }
  for (const g of state.ghosts) {
    if (
      g.alive &&
      g.strain === 'feral' &&
      ventAt(state, g.x + ACTOR_W / 2, g.y + ACTOR_H)
    ) {
      out.push({ x: g.x + ACTOR_W / 2, y: g.y });
    }
  }
  return out;
};

// ---------------------------------------------------------------------------
// Scripted solutions (`presets.ts`)
// ---------------------------------------------------------------------------

/**
 * Ride a vent: steer toward x (stopping within 2 px) and float until you're
 * in the column at x with your feet at or above `feetY` (default: its top
 * edge). It walks you there first, so it also works from a shelf away.
 */
export type VentWaypoint = {
  kind: 'rideVent';
  x: number;
  feetY?: number;
  maxTicks?: number;
};

export const isVentWaypoint = (a: { kind: string }): a is VentWaypoint =>
  a.kind === 'rideVent';

export const runVentWaypoint = (
  sim: SimulationState,
  a: VentWaypoint,
  advance: (input: InputBitmask) => boolean
): boolean => {
  const limit = a.maxTicks ?? 300;
  const vent = (sim.level.vents ?? []).find(
    (v) =>
      ventActive(v, sim.segment) && a.x >= v.rect.x && a.x < v.rect.x + v.rect.w
  );
  const goal = a.feetY ?? (vent ? vent.rect.y : -Infinity);
  for (let i = 0; i < limit; i += 1) {
    const p = sim.player;
    const cx = p.x + ACTOR_W / 2;
    // Done once floating that high in this column (not on the way to it).
    const inside =
      !vent || (cx >= vent.rect.x && cx < vent.rect.x + vent.rect.w);
    if (i > 0 && inside && p.y + ACTOR_H <= goal) return true;
    const inp: InputBitmask =
      cx < a.x - 2 ? INPUT_RIGHT : cx > a.x + 2 ? INPUT_LEFT : INPUT_NONE;
    if (!advance(inp)) return false;
  }
  return sim.status === 'running';
};
