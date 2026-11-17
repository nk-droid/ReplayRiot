import type { ChainState } from './chain';
import type { LevelDef, PlatformDef, Point, SwitchDef } from './levels';
import type { CrateState, SimulationState } from './simulation';

/**
 * Pulleys and the loads they lift (`plans/mechanics/chain_system.md` §5;
 * stage 43 defines the rule for the region).
 *
 * A wheel is a hook point you throw *through*. A hook that meets a wheel
 * (16 px catch radius, like a ring) wraps over it and drops to its load's
 * brass ring on the far side, if both segments fit in the chain together:
 * (hand → wheel) + (wheel → ring) ≤ the chain's length. One chain per wheel.
 *
 * The chain's target is the wheel (`ChainTarget` kind `'pulley'`), so its
 * length `L` is the near segment and every holder-side rule (tie, untie,
 * haul, hang, swing, over-tension) is the ordinary one. The far segment
 * (wheel → ring, `far`) is kept here, one per wheel. Each tick, before the
 * reels resolve (`stepPulleys`):
 * - Reeling a liftable load (weight ≤ chain strength) shortens the far
 *   segment: the load rises 4 px a tick (6 with the Ratchet) and the holder
 *   stays put. It stops 24 px under the wheel; reeling on then hauls the
 *   holder to the wheel (the ordinary rule for a Fixed target).
 * - While held (not tied), the total length is fixed: walking away from the
 *   wheel raises the load, walking toward it lowers it. A tie is rigid.
 * - Unheld, a gate falls back at 360 px/s and a crate drops by gravity.
 *
 * Loads: a portcullis (`gates`, `liftedBy` the wheel), a crate (its top
 * centre is the ring; it hangs while lifted, solid and unpushable, so it is
 * a step) or a Fixed ring (reeling it hauls you; tie it to hold the line).
 * Gates can also be lifted 1:1 by a counterweight's descent (`liftedBy` the
 * counterweight). Counterweights resting on a pressure plate weigh it.
 *
 * Pure function of the run state; + − × ÷ and Math.sqrt only.
 */

/** A load never rises closer than this to its wheel. */
export const PULLEY_MIN_FAR = 24;
/** An unheld portcullis falls back this fast (px/s). */
export const GATE_DROP_SPEED = 360;
/** A crate's ring must be within this of the wheel's x to be latched. */
export const PULLEY_RING_SLOP = 12;
/** Half a counterweight block (chain.ts `COUNTERWEIGHT_SIZE`; a module cycle to import). */
const WEIGHT_HALF = 20;
const ACTOR_W = 28;
const HAND_Y = 19;

// ---------------------------------------------------------------------------
// Level fields
// ---------------------------------------------------------------------------

/** What hangs on the far side of a wheel. */
export type PulleyLoadDef =
  /** A portcullis (`LevelDef.gates`); `ring` is its lift ring at rest. */
  | { kind: 'gate'; id: string; ring: Point }
  /** A crate (`LevelDef.crates`): its top centre is the ring. */
  | { kind: 'crate'; id: string }
  /** A Fixed ring on a bracket: reeling hauls you, tying holds the line. */
  | { kind: 'ring'; ring: Point };

/** A pulley wheel (centre x, y) and its load. */
export type PulleyDef = {
  id: string;
  x: number;
  y: number;
  load: PulleyLoadDef;
  /**
   * Crate hoists: the brass band painted on the wall behind the crate, as
   * the y range its bottom should hang in (drawn only).
   */
  mark?: { top: number; bottom: number };
  /** Post id where a keepers' world-owned chain is pre-tied at stage start. */
  preTied?: string;
};

/**
 * A portcullis: a solid slab at rest at (x, y), raised by the wheel or
 * counterweight named in `liftedBy` (1 px of lift per px the far segment
 * shortens, or per px the counterweight sinks below rest).
 */
export type GateDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  liftedBy: string;
};

export type PulleyState = {
  /** Wheel to load ring now (px): the far segment. */
  far: number;
  /** This wheel holds its crate up (so it lets it go again). */
  hoisting: boolean;
};

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

const dist = (a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
};

export const findPulley = (
  level: LevelDef,
  id: string
): PulleyDef | undefined => (level.pulleys ?? []).find((p) => p.id === id);

/** A wheel's centre (a chain's target point while it runs over the wheel). */
export const pulleyWheel = (level: LevelDef, id: string): Point | null => {
  const p = findPulley(level, id);
  return p ? { x: p.x, y: p.y } : null;
};

/** The far segment of a gate or ring load at rest. */
const restFar = (def: PulleyDef): number => {
  if (def.load.kind === 'gate') return def.load.ring.y - def.y;
  if (def.load.kind === 'ring') return dist(def, def.load.ring);
  return 0;
};

const loadCrate = (
  state: SimulationState,
  def: PulleyDef
): CrateState | undefined => {
  const load = def.load;
  return load.kind === 'crate'
    ? state.crates.find((c) => c.id === load.id)
    : undefined;
};

const crateWeight = (state: SimulationState, id: string): number => {
  const mat = state.level.crates.find((c) => c.id === id)?.material;
  return mat === 'stone' ? 4 : mat === 'iron' ? 2 : 1;
};

/** The load's weight to a chain (a gate is Light; a ring is Fixed). */
const loadWeight = (state: SimulationState, def: PulleyDef): number => {
  if (def.load.kind === 'ring') return Infinity;
  if (def.load.kind === 'crate') return crateWeight(state, def.load.id);
  return 1;
};

/** The chain running over this wheel (attached or tied), if any. */
export const pulleyChainOn = (
  state: SimulationState,
  id: string
): ChainState | undefined =>
  state.chain?.chains.find(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.target?.kind === 'pulley' &&
      c.target.id === id
  );

/** Where a chain's holder end is: its knot, or its owner's hand. */
const holderPoint = (state: SimulationState, c: ChainState): Point | null => {
  if (c.tie) return { x: c.tie.x, y: c.tie.y };
  const a = c.owner < 0 ? state.player : state.ghosts[c.owner];
  return a ? { x: a.x + ACTOR_W / 2, y: a.y + HAND_Y } : null;
};

export const createPulleyStates = (
  level: LevelDef
): Record<string, PulleyState> => {
  const out: Record<string, PulleyState> = {};
  for (const def of level.pulleys ?? []) {
    const load = def.load;
    let far = restFar(def);
    if (load.kind === 'crate') {
      const c = level.crates.find((x) => x.id === load.id);
      far = c ? c.y - def.y : 0;
    }
    const preTied = Boolean(
      def.preTied && (level.posts ?? []).some((p) => p.id === def.preTied)
    );
    out[def.id] = { far, hoisting: preTied };
  }
  return out;
};

// ---------------------------------------------------------------------------
// Chain hooks (called from chain.ts)
// ---------------------------------------------------------------------------

/**
 * The far segment a hook meeting this wheel would add (wheel → ring), or
 * Infinity when it can't latch: another chain runs over the wheel, or its
 * crate isn't hanging under it.
 */
export const pulleyFarReach = (state: SimulationState, id: string): number => {
  const def = findPulley(state.level, id);
  const st = state.chain?.pulleys?.[id];
  if (!def || !st || pulleyChainOn(state, id)) return Infinity;
  if (def.load.kind !== 'crate') return st.far;
  const crate = loadCrate(state, def);
  if (!crate || (crate.hung && !st.hoisting)) return Infinity;
  const off = crate.x + crate.size / 2 - def.x;
  if (Math.abs(off) > PULLEY_RING_SLOP || crate.y <= def.y) return Infinity;
  return crate.y - def.y;
};

/**
 * What the wheel weighs to the chain on it: the load's weight while it can
 * still rise, Fixed (Infinity) once it's up against the wheel or if it's a
 * ring. Light loads therefore never haul or swing their holder until they
 * jam; then the ordinary Fixed rules take over.
 */
export const pulleyWeight = (state: SimulationState, id: string): number => {
  const def = findPulley(state.level, id);
  const st = state.chain?.pulleys?.[id];
  if (!def || !st || def.load.kind === 'ring') return Infinity;
  if (st.far <= PULLEY_MIN_FAR + 0.01) return Infinity;
  return loadWeight(state, def);
};

/** The load's ring: where the far segment ends. */
export const pulleyRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const def = findPulley(state.level, id);
  const st = state.chain?.pulleys?.[id];
  if (!def || !st) return null;
  if (def.load.kind === 'ring') return { ...def.load.ring };
  if (def.load.kind === 'crate') {
    const crate = loadCrate(state, def);
    return crate ? { x: crate.x + crate.size / 2, y: crate.y } : null;
  }
  return { x: def.load.ring.x, y: def.y + st.far };
};

/** A chain over a wheel runs in two straight segments: holder → wheel → ring. */
export const pulleySegments = (
  state: SimulationState,
  c: ChainState,
  holder: Point
): Array<[Point, Point]> | null => {
  if (c.target?.kind !== 'pulley') return null;
  if (c.phase !== 'attached' && c.phase !== 'tied') return null;
  const wheel = pulleyWheel(state.level, c.target.id);
  const ring = pulleyRingPoint(state, c.target.id);
  if (!wheel || !ring) return null;
  return [
    [holder, wheel],
    [wheel, ring],
  ];
};

/**
 * Each wheel's load for this tick, before the reels resolve: a reel on a
 * liftable load lifts it (and is used up); a held chain keeps its total
 * length as its holder moves; an unheld load falls back.
 */
export const stepPulleys = (state: SimulationState): void => {
  const w = state.chain;
  if (!w?.pulleys) return;
  for (const def of state.level.pulleys ?? []) {
    const st = w.pulleys[def.id];
    if (!st || def.load.kind === 'ring') continue;
    const crate = loadCrate(state, def);
    if (def.load.kind === 'crate' && !crate) continue;
    // Where the load is with nothing holding it: a gate falls toward rest;
    // a crate already fell (or didn't) under gravity this tick.
    const free = crate
      ? crate.y - def.y
      : Math.min(restFar(def), st.far + GATE_DROP_SPEED / 60);
    let far = free;
    let held = false;
    const c = pulleyChainOn(state, def.id);
    const H = c ? holderPoint(state, c) : null;
    if (c && H) {
      const d = dist(H, def);
      const liftable = loadWeight(state, def) <= w.kit.strength + 1e-9;
      let total = c.length + st.far;
      if (
        c.phase === 'attached' &&
        c.reeling &&
        liftable &&
        st.far > PULLEY_MIN_FAR + 1e-6
      ) {
        // The load rises; the holder stays where they are.
        total = Math.max(total - w.kit.reelPx, d + PULLEY_MIN_FAR);
        c.reeling = false;
      }
      const hold = total - d;
      if (liftable && free >= hold - 0.01) {
        far = Math.max(PULLEY_MIN_FAR, Math.min(free, hold));
        held = true;
      }
      c.length = Math.max(1, total - far);
    }
    if (crate) {
      if (held) {
        crate.y = def.y + far;
        crate.vy = 0;
        crate.hung = true;
        st.hoisting = true;
      } else if (st.hoisting) {
        crate.hung = false;
        st.hoisting = false;
      }
    }
    if (far !== st.far && def.load.kind === 'gate') {
      const rest = restFar(def);
      if (st.far >= rest - 0.01 && far < rest - 0.01) {
        state.events.push(`gate-lift:${def.load.id}`);
      } else if (st.far < rest - 0.01 && far >= rest - 0.01) {
        state.events.push(`gate-shut:${def.load.id}`);
      }
    }
    st.far = far;
  }
};

// ---------------------------------------------------------------------------
// Gates and plates
// ---------------------------------------------------------------------------

/** How far a portcullis is raised above its rest (px). */
export const gateLift = (state: SimulationState, g: GateDef): number => {
  const w = state.chain;
  if (!w) return 0;
  const pl = findPulley(state.level, g.liftedBy);
  if (pl) {
    const st = w.pulleys?.[pl.id];
    return st && pl.load.kind === 'gate'
      ? Math.max(0, restFar(pl) - st.far)
      : 0;
  }
  const cw = (state.level.counterweights ?? []).find(
    (x) => x.id === g.liftedBy
  );
  const ws = cw ? w.weights[cw.id] : undefined;
  return cw && ws ? Math.max(0, ws.y - cw.rest) : 0;
};

/** A gate's lift by id (0 if there's no such gate). */
export const gateLiftById = (state: SimulationState, id: string): number => {
  const g = (state.level.gates ?? []).find((x) => x.id === id);
  return g ? gateLift(state, g) : 0;
};

/** Every portcullis where it hangs now (solid stone). */
export const gatePlatforms = (state: SimulationState): PlatformDef[] =>
  (state.level.gates ?? []).map((g) => ({
    id: g.id,
    x: g.x,
    y: g.y - gateLift(state, g),
    width: g.width,
    height: g.height,
    style: 'stone' as const,
  }));

/** Counterweights resting on a pressure plate weigh it (one body each). */
export const counterweightsOnSwitch = (
  state: SimulationState,
  sw: SwitchDef
): number => {
  const w = state.chain;
  if (!w) return 0;
  let n = 0;
  for (const def of state.level.counterweights ?? []) {
    const st = w.weights[def.id];
    if (!st) continue;
    const bottom = st.y + WEIGHT_HALF;
    if (
      Math.abs(bottom - sw.y) <= 4 &&
      def.x >= sw.x - 10 &&
      def.x <= sw.x + sw.width + 10
    ) {
      n += 1;
    }
  }
  return n;
};
