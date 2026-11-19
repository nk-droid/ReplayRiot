import type { ChainState } from './chain';
import { chainTargetPoint } from './chain';
import { turnCos, turnSin } from './fields';
import type { LevelDef, Point } from './levels';
import { findWinch, WINCH_STRENGTH } from './lifts';
import type { SimulationState } from './simulation';

/**
 * Drive gears (stage 132, `plans/campaign/stages/stage_132.md`,
 * `DRIVEGEAR_API.md`): great brass wheels turning at a fixed rate on the
 * background layer (no collision), with brass rim rings that are Fixed hook
 * points riding the rim.
 *
 * A gear never turns backwards, and it turns only as far as the chains tied
 * to its rim allow: a tie-off (post, ring, socket or winch) or a bind with
 * one end on a rim ring stops it exactly where it goes taut. While stopped,
 * the chains its next step would stretch hold it, and their strengths add
 * as plain numbers (a tie or bind: the kit's strength; tied to a winch post
 * whose plate is held: 4). At its `strain` or more it is **halted**: still,
 * and nothing strains. Short of it, it is **held short**: still, but every
 * holding chain is over-tensioned and snaps on the kit's clock (120 ticks
 * Tempered), each counting from when it went taut; the count resets the
 * moment the sum reaches the strain. Hand-held chains never hold a gear:
 * a moving rim ring drags an unbraced holder (`chain.ts`).
 *
 * It publishes `activeSwitches[id]` for the doors it drives: while halted,
 * or for a `governor` while stopped at all (held short included).
 *
 * Pure functions of the run state with + − × ÷, Math.sqrt and `turnSin`,
 * so echoes and the server replay them exactly.
 */

/** Bisection steps for the partial turn that stops on a taut chain. */
const SOLVE_STEPS = 14;

// ---------------------------------------------------------------------------
// Level fields
// ---------------------------------------------------------------------------

export type DriveGearDef = {
  id: string;
  center: Point;
  radius: number;
  /** Degrees a second: + clockwise on screen (0° east, 90° down), − counterclockwise. */
  degPerSec: number;
  /** Summed taut-chain strength that halts it. */
  strain: number;
  /** Rim ring angles (degrees, same convention) at rotation 0. */
  rimRings: number[];
  /** Its rotation at tick 0 (added to every ring). Default 0. */
  startDeg?: number;
  /**
   * Platforms it drives (drawn as a linkage). Each sets
   * `controlledBySwitchId: <gear id>` (`behavior: 'retract'` for a door
   * that opens).
   */
  controls?: string[];
  /** The small governor: its controls switch while it is stopped at all. */
  governor?: boolean;
};

export type DriveGearState = {
  /** Rotation now (degrees, added to each ring's angle). */
  deg: number;
  /** It didn't make its full turn this tick (a taut chain holds it). */
  stopped: boolean;
  /** Stopped with the holding strength at its strain or more. */
  halted: boolean;
  /** The holding chains' summed strength this tick. */
  sum: number;
  /** The holding chains this tick (ids), with each one's strength. */
  holds: Array<{ chainId: number; strength: number }>;
};

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

const dist = (a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
};

export const levelUsesDriveGears = (level: LevelDef): boolean =>
  (level.driveGears?.length ?? 0) > 0;

export const findDriveGear = (
  level: LevelDef,
  id: string
): DriveGearDef | undefined =>
  (level.driveGears ?? []).find((g) => g.id === id);

/** A rim ring's chain-target id. */
export const gearRingId = (gearId: string, index: number): string =>
  `${gearId}#${index}`;

const parseRingId = (id: string): { gearId: string; index: number } | null => {
  const at = id.lastIndexOf('#');
  if (at < 0) return null;
  const index = Number(id.slice(at + 1));
  return Number.isInteger(index) ? { gearId: id.slice(0, at), index } : null;
};

/** A point on the rim at screen angle `deg`. */
export const rimPoint = (def: DriveGearDef, deg: number): Point => {
  const t = deg / 360;
  return {
    x: def.center.x + def.radius * turnCos(t),
    y: def.center.y + def.radius * turnSin(t),
  };
};

/** A gear's rotation now. */
export const driveGearDeg = (state: SimulationState, id: string): number => {
  const st = state.chain?.driveGears?.[id];
  if (st) return st.deg;
  return findDriveGear(state.level, id)?.startDeg ?? 0;
};

/** Ring `index`'s screen angle now (0..360). */
export const gearRingDeg = (
  state: SimulationState,
  def: DriveGearDef,
  index: number
): number => {
  const a = driveGearDeg(state, def.id) + (def.rimRings[index] ?? 0);
  return a - Math.floor(a / 360) * 360;
};

/** A rim ring's point now (a chain's target point on it), or null. */
export const driveGearRingPoint = (
  state: SimulationState,
  ringId: string
): Point | null => {
  const r = parseRingId(ringId);
  const def = r ? findDriveGear(state.level, r.gearId) : undefined;
  if (!r || !def || r.index < 0 || r.index >= def.rimRings.length) return null;
  return rimPoint(def, driveGearDeg(state, def.id) + def.rimRings[r.index]!);
};

/** Every rim ring now (hook points). */
export const driveGearRings = (
  state: SimulationState
): Array<{ id: string; x: number; y: number }> =>
  (state.level.driveGears ?? []).flatMap((def) => {
    const deg = driveGearDeg(state, def.id);
    return def.rimRings.map((a, i) => ({
      id: gearRingId(def.id, i),
      ...rimPoint(def, deg + a),
    }));
  });

/** Whether a gear is still this tick (held by a taut chain). */
export const driveGearStopped = (state: SimulationState, id: string): boolean =>
  Boolean(state.chain?.driveGears?.[id]?.stopped);

/** Whether a gear is halted (holding strength at its strain). */
export const driveGearHalted = (state: SimulationState, id: string): boolean =>
  Boolean(state.chain?.driveGears?.[id]?.halted);

export const createDriveGearStates = (
  level: LevelDef
): Record<string, DriveGearState> => {
  const out: Record<string, DriveGearState> = {};
  for (const def of level.driveGears ?? []) {
    out[def.id] = {
      deg: def.startDeg ?? 0,
      stopped: false,
      halted: false,
      sum: 0,
      holds: [],
    };
  }
  return out;
};

// ---------------------------------------------------------------------------
// The gear's turn (called from chain.ts `stepChains`, before the reels)
// ---------------------------------------------------------------------------

/**
 * A tied chain with an end on this gear's rim: which ring, its far end, and
 * the winch it is tied to while that winch's plate is held ('' if none).
 */
type Hold = { c: ChainState; index: number; far: Point; winch: string };

const ringOn = (
  def: DriveGearDef,
  kind: string | undefined,
  id: string | undefined
): number => {
  if (kind !== 'gear' || id === undefined) return -1;
  const r = parseRingId(id);
  return r && r.gearId === def.id ? r.index : -1;
};

/** The tied chains and binds on a gear's rim, each with its far end now. */
const holdsOn = (state: SimulationState, def: DriveGearDef): Hold[] => {
  const w = state.chain;
  if (!w) return [];
  const out: Hold[] = [];
  for (const c of w.chains) {
    if (c.phase !== 'tied' || !c.target) continue;
    const a = ringOn(def, c.target.kind, c.target.id);
    const b = c.bind ? ringOn(def, c.bind.b.kind, c.bind.b.id) : -1;
    // Both ends on one rim: it turns with the gear and never holds it.
    if (a < 0 === b < 0) continue;
    const far =
      a >= 0
        ? c.tie
          ? { x: c.tie.x, y: c.tie.y }
          : null
        : chainTargetPoint(state, c.target);
    if (!far) continue;
    const winch =
      c.tie?.kind === 'winch' ? findWinch(state.level, c.tie.id) : undefined;
    // The winch reads its plate as of the end of last tick (`lifts.ts`).
    const treaded = Boolean(winch && state.activeSwitches[winch.plateId]);
    out.push({
      c,
      index: a >= 0 ? a : b,
      far,
      winch: treaded && winch ? winch.id : '',
    });
  }
  return out;
};

/**
 * The holding chains' strengths: a tie or bind counts the kit's strength;
 * a turning winch makes one chain tied to it worth 4 (its crank, once).
 */
const strengths = (
  state: SimulationState,
  holds: Hold[]
): Array<{ chainId: number; strength: number }> => {
  const S = state.chain?.kit.strength ?? 2;
  const cranked = new Set<string>();
  return holds.map((h) => {
    if (h.winch && !cranked.has(h.winch)) {
      cranked.add(h.winch);
      return { chainId: h.c.id, strength: WINCH_STRENGTH };
    }
    return { chainId: h.c.id, strength: S };
  });
};

/** The holds a rotation to `deg` would stretch past their length. */
const stretched = (def: DriveGearDef, holds: Hold[], deg: number): Hold[] =>
  holds.filter(
    (h) =>
      dist(rimPoint(def, deg + def.rimRings[h.index]!), h.far) >
      h.c.length + 1e-6
  );

/**
 * Each gear's turn: it turns its step, or as far as its tied chains allow;
 * stopped, the chains the next step would stretch hold it (red while their
 * strength is short of its strain), and its doors follow.
 */
export const stepDriveGears = (state: SimulationState): void => {
  const gears = state.chain?.driveGears;
  if (!gears) return;
  for (const def of state.level.driveGears ?? []) {
    const st = gears[def.id];
    if (!st) continue;
    const step = def.degPerSec / 60;
    const holds = holdsOn(state, def);
    let blockers = stretched(def, holds, st.deg + step);
    const wasStopped = st.stopped;
    const wasHalted = st.halted;
    if (blockers.length === 0) {
      st.deg += step;
      st.stopped = false;
      st.halted = false;
      st.sum = 0;
      st.holds = [];
    } else {
      // Turn as far as the chains allow (it stops where one goes taut).
      let lo = 0;
      if (stretched(def, holds, st.deg).length === 0) {
        let hi = 1;
        for (let k = 0; k < SOLVE_STEPS; k += 1) {
          const mid = (lo + hi) / 2;
          if (stretched(def, holds, st.deg + mid * step).length === 0) lo = mid;
          else hi = mid;
        }
      }
      st.deg += lo * step;
      // What holds it: every chain its next step would stretch.
      const next = stretched(def, holds, st.deg + step);
      if (next.length > 0) blockers = next;
      const held = strengths(state, blockers);
      let sum = 0;
      for (const h of held) sum += h.strength;
      st.stopped = true;
      st.halted = sum >= def.strain - 1e-9;
      st.sum = sum;
      st.holds = held;
      // Short of its strain: every holding chain is out-pulled.
      if (!st.halted) for (const h of blockers) h.c.strained = true;
    }
    // Keep the angle small (the rings repeat every turn).
    if (st.deg >= 360 || st.deg < 0) st.deg -= Math.floor(st.deg / 360) * 360;
    if (st.stopped && !wasStopped) state.events.push(`gear-held:${def.id}`);
    if (!st.stopped && wasStopped) state.events.push(`gear-turn:${def.id}`);
    if (st.halted && !wasHalted) state.events.push(`gear-halted:${def.id}`);
    if (!st.halted && wasHalted) state.events.push(`gear-slipped:${def.id}`);
    state.activeSwitches[def.id] = def.governor ? st.stopped : st.halted;
  }
};

// ---------------------------------------------------------------------------
// Scripted solutions (`waitForGear`, played by chain.ts `runChainWaypoint`)
// ---------------------------------------------------------------------------

export type GearWait = {
  id: string;
  /**
   * ring: a rim ring is at screen angle `deg` (within one tick's turn).
   * stopped / halted / turning: the gear is in that state.
   */
  until: 'ring' | 'stopped' | 'halted' | 'turning';
  deg?: number;
};

/** Whether a `waitForGear` is satisfied now. */
export const gearWaitDone = (state: SimulationState, w: GearWait): boolean => {
  const def = findDriveGear(state.level, w.id);
  const st = state.chain?.driveGears?.[w.id];
  if (!def || !st) return true;
  if (w.until === 'stopped') return st.stopped;
  if (w.until === 'halted') return st.halted;
  if (w.until === 'turning') return !st.stopped;
  const tol = Math.abs(def.degPerSec / 60) / 2 + 1e-6;
  const target = w.deg ?? 90;
  return def.rimRings.some((_, i) => {
    let d = gearRingDeg(state, def, i) - target;
    d -= Math.floor((d + 180) / 360) * 360;
    return Math.abs(d) <= tol;
  });
};
