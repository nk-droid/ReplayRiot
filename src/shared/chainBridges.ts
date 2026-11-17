import type { LevelDef, PlatformDef, Point } from './levels';
import { crusherBox, crusherSlamming } from './machines';
import type { ActorState, SimulationState } from './simulation';

/**
 * Chain bridges (stage 74, `plans/mechanics/chain_system.md` §1.2 and
 * §3.4, `engine_dependencies.md` "Chain bridges"): an environmental span of
 * chain slung between two brass rings. Unlike a Gaol Chain it is a
 * platform: you walk its fixed sagging curve.
 *
 * - **Surface:** a parabola through its rings `a` and `b`, `sag` px low in
 *   the middle. The engine lays it as 8 px one-way strips (a body stands on
 *   the highest strip under it and steps up the far side, as onto any
 *   ledge), so arrows, hooks and chains pass through it.
 * - **Lowered:** with `liftSwitchId` it hangs from `a` down the chasm wall
 *   and swings level in 0.5 s while that circuit is on (a counterweight on
 *   its pan). It holds only once level, and drops again the moment the
 *   circuit does.
 * - **Collapse:** cut its anchor chain (`anchorChain`; a crusher slamming
 *   across it, jams aside) or unhook its anchor ring (any actor tapping
 *   CHAIN within 24 px of it with nothing held) and it drops, hanging from
 *   its far ring for the rest of the run or segment.
 *
 * Every rule is a pure function of the run's state, stepped once a tick, so
 * echoes and the server replay it exactly.
 */

export type ChainBridgeDef = {
  id: string;
  /** Its anchor ring (the near end) and its far ring, at walking height. */
  a: Point;
  b: Point;
  /** How far its middle hangs below the line a–b (px). */
  sag: number;
  /** Lowered until this circuit is on; level only while it stays on. */
  liftSwitchId?: string;
  /** Drawn only: its lift chain runs from `b` up over this wheel… */
  liftPulley?: Point;
  /** …down to this counterweight (`LevelDef.counterweights`). */
  liftWeightId?: string;
  /**
   * The chain from its anchor ring along the floor to the span. A crusher
   * slamming across it cuts it; tapping CHAIN at `from` unhooks it. Without
   * it, the anchor ring is `a`.
   */
  anchorChain?: { from: Point; to: Point };
};

export type ChainBridgeState = {
  /** Cut or unhooked: hanging from its far ring for good. */
  collapsed: boolean;
  /** A lowered bridge's swing: 0 hanging … 1 level. */
  lift: number;
};

/** Each strip of the walking surface is this wide (px). */
export const BRIDGE_STRIP = 8;
/** Each strip's thickness (drawn as the deck). */
export const BRIDGE_THICKNESS = 8;
/** A lowered bridge swings level in this many ticks (0.5 s). */
export const BRIDGE_LIFT_TICKS = 30;
/** A tap within this of the anchor ring unhooks it (the chain tie reach). */
export const BRIDGE_UNHOOK_RANGE = 24;
/** A crusher cuts an anchor chain this close to its column (its foot). */
const CUT_SLACK = 2;
/** A walker stays on a strip up to this far below its feet (down the sag). */
const BRIDGE_SNAP = 6;
const STRIP_PREFIX = 'chainbridge:';
const ACTOR_W = 28;
const ACTOR_H = 38;

/** Whether a chamber has chain bridges. */
export const levelHasChainBridges = (level: LevelDef): boolean =>
  Boolean(level.chainBridges?.length);

/** The walking surface's y at x (the parabola through a, b and the sag). */
export const bridgeSurfaceY = (def: ChainBridgeDef, x: number): number => {
  const span = def.b.x - def.a.x;
  const t = span !== 0 ? Math.max(0, Math.min(1, (x - def.a.x) / span)) : 0;
  return def.a.y + (def.b.y - def.a.y) * t + 4 * def.sag * t * (1 - t);
};

/** The ring that holds the bridge up: tap CHAIN here to unhook it. */
export const bridgeAnchorRing = (def: ChainBridgeDef): Point =>
  def.anchorChain?.from ?? def.a;

/** Every bridge's state (created on first use; all intact, lowered ones down). */
export const chainBridgeStates = (
  state: SimulationState
): Record<string, ChainBridgeState> => {
  if (!state.chainBridges) {
    const all: Record<string, ChainBridgeState> = {};
    for (const def of state.level.chainBridges ?? []) {
      all[def.id] = { collapsed: false, lift: def.liftSwitchId ? 0 : 1 };
    }
    state.chainBridges = all;
  }
  return state.chainBridges;
};

/** Whether a bridge can be walked on now (intact and, if lowered, level). */
export const chainBridgeSolid = (
  state: SimulationState,
  def: ChainBridgeDef
): boolean => {
  const st = chainBridgeStates(state)[def.id];
  return Boolean(st && !st.collapsed && st.lift >= 1);
};

/** The walking surface as one-way strips (none while down or collapsed). */
export const chainBridgePlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (const def of state.level.chainBridges ?? []) {
    if (!chainBridgeSolid(state, def)) continue;
    const span = def.b.x - def.a.x;
    const n = Math.max(1, Math.ceil(Math.abs(span) / BRIDGE_STRIP));
    const w = span / n;
    for (let i = 0; i < n; i += 1) {
      const x0 = def.a.x + w * i;
      out.push({
        id: `${STRIP_PREFIX}${def.id}:${i}`,
        x: Math.min(x0, x0 + w),
        y: bridgeSurfaceY(def, x0 + w / 2),
        width: Math.abs(w),
        height: BRIDGE_THICKNESS,
        style: 'ledge',
      });
    }
  }
  return out;
};

/**
 * A body that walked (not jumped) off one strip onto a lower one keeps its
 * feet on the chain: gravity from rest is slower than the sag, so without
 * this it would hop down the slope. `simulation.ts` calls it from a body's
 * physics when it was grounded and isn't now.
 */
export const snapToChainBridge = (
  a: ActorState,
  platforms: readonly PlatformDef[]
): void => {
  if (a.vy < 0) return;
  const feet = a.y + ACTOR_H;
  let top = Infinity;
  let id = '';
  for (const p of platforms) {
    if (!p.id.startsWith(STRIP_PREFIX)) continue;
    if (a.x + ACTOR_W <= p.x + 2 || a.x >= p.x + p.width - 2) continue;
    if (p.y < feet - 0.01 || p.y > feet + BRIDGE_SNAP || p.y >= top) continue;
    top = p.y;
    id = p.id;
  }
  if (!id) return;
  a.y = top - ACTOR_H;
  a.vy = 0;
  a.onGround = true;
  a.groundId = id;
};

const collapse = (
  state: SimulationState,
  st: ChainBridgeState,
  why: string
): void => {
  st.collapsed = true;
  st.lift = 0;
  state.events.push(`bridge-${why}`);
};

/** Whether segment p–q passes within `pad` of a box. */
const segmentNearBox = (
  p: Point,
  q: Point,
  box: { x: number; y: number; w: number; h: number },
  pad: number
): boolean => {
  const x0 = box.x - pad;
  const x1 = box.x + box.w + pad;
  const y0 = box.y - pad;
  const y1 = box.y + box.h + pad;
  // Clip the segment to the box (Liang–Barsky).
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const edges: Array<[number, number]> = [
    [-dx, p.x - x0],
    [dx, x1 - p.x],
    [-dy, p.y - y0],
    [dy, y1 - p.y],
  ];
  for (const [den, num] of edges) {
    if (den === 0) {
      if (num < 0) return false;
      continue;
    }
    const t = num / den;
    if (den < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return t0 <= t1;
};

/**
 * The bridges' turn, after the crushers: a crusher slamming (not jammed)
 * across an anchor chain cuts it and its bridge collapses; lowered bridges
 * swing toward level while their circuit is on and drop when it's off.
 * Events: `bridge-cut:<id>:<crusher>`, `bridge-raised:<id>`,
 * `bridge-lowered:<id>`.
 */
export const stepChainBridges = (state: SimulationState): void => {
  const all = chainBridgeStates(state);
  for (const def of state.level.chainBridges ?? []) {
    const st = all[def.id];
    if (!st || st.collapsed) continue;
    if (def.anchorChain) {
      const { from, to } = def.anchorChain;
      const cutter = (state.level.crushers ?? []).find(
        (c) =>
          !state.jammedCrushers?.[c.id] &&
          crusherSlamming(c, state.tick, state.crusherStrokes?.[c.id]) &&
          segmentNearBox(from, to, crusherBox(c), CUT_SLACK)
      );
      if (cutter) {
        collapse(state, st, `cut:${def.id}:${cutter.id}`);
        continue;
      }
    }
    if (!def.liftSwitchId) continue;
    const on = Boolean(state.activeSwitches[def.liftSwitchId]);
    const was = st.lift;
    // Up in 0.5 s while its circuit holds; down at once when it drops.
    st.lift = on ? Math.min(1, was + 1 / BRIDGE_LIFT_TICKS) : 0;
    if (was < 1 && st.lift >= 1) state.events.push(`bridge-raised:${def.id}`);
    if (was > 0 && st.lift <= 0) state.events.push(`bridge-lowered:${def.id}`);
  }
};

/**
 * A CHAIN press with nothing held, at a bridge's anchor ring (`chain.ts`):
 * it unhooks the ring and the bridge drops. True when it did (the press is
 * spent). Event `bridge-unhooked:<id>:<owner>` (-1 for you).
 */
export const unhookChainBridge = (
  state: SimulationState,
  hand: Point,
  owner: number
): boolean => {
  if (!state.level.chainBridges?.length) return false;
  const all = chainBridgeStates(state);
  const r2 = BRIDGE_UNHOOK_RANGE * BRIDGE_UNHOOK_RANGE;
  for (const def of state.level.chainBridges) {
    const st = all[def.id];
    if (!st || st.collapsed) continue;
    const ring = bridgeAnchorRing(def);
    const dx = ring.x - hand.x;
    const dy = ring.y - hand.y;
    if (dx * dx + dy * dy > r2) continue;
    collapse(state, st, `unhooked:${def.id}:${owner}`);
    return true;
  }
  return false;
};
