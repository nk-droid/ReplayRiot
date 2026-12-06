import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from './api';
import { turnCos } from './fields';
import type { LevelDef, PlatformDef, WaterDef } from './levels';
import type { ActorState, CrateState, SimulationState } from './simulation';

/**
 * Water (`plans/campaign/stages/stage_081.md`, `stage_082.md`): volumes
 * you swim in, tides, floating and sinking crates, and currents.
 *
 * - **In water** means the actor's centre is below the live surface. Inside,
 *   gravity is ×0.4 (sinking capped at 200 px/s), running ×0.65, and Jump
 *   is a stroke (vy −300, every fresh press). A stroke also works while
 *   airborne with the feet still under the surface, so a stroke taken as
 *   you breach lifts your feet ≈ 39 px over the waterline: water exits are
 *   at most 30 px high. No drowning.
 * - **Surfaces** are runtime state (`SimulationState.waterLevels`), one per
 *   volume: still, following a tide (a pure function of the tick), or driven
 *   toward a target level by another module (sluices, phases).
 * - **Crates:** wood floats with its top 20 px above the surface and rides
 *   it; iron and stone sink at water gravity. A floating crate in a current
 *   drifts until a wall or another crate pins it, carrying its riders.
 * - **Currents** push swimmers (added to their own speed) and floating
 *   crates. Nothing else (enemies, sunk iron, people standing on crates).
 * - Time-sand (`lethal: 'timesand'`) never swims. Still sand has no state;
 *   rising sand (`rise`, daily-037) keeps a surface like rising water, and
 *   kills whatever it reaches (`simulation.ts`).
 *
 * Everything is + − × ÷ on the state and the tick (`turnCos` for the tide),
 * so a replay on the server is exact.
 */

/** A tide: low at phase 0, high half a period later. */
export type TideDef = {
  /** The surface at low water (the larger y). */
  lowY: number;
  /** The surface at high water. */
  highY: number;
  periodTicks: number;
  /** Ticks added to the clock. */
  phaseTicks?: number;
  /**
   * daily-050: a stepped tide instead of the smooth swell. `periodTicks` is
   * then ignored (the steps set the cycle); `lowY` / `highY` still mark
   * the gauge.
   */
  steps?: TideStepsDef;
};

/**
 * A stepped tide (daily-050): the surface holds at each stop for its
 * `holdTicks`, then moves in a straight line to the next stop (the last
 * back to the first) over `moveTicks`, and repeats.
 */
export type TideStepsDef = {
  stops: Array<{ y: number; holdTicks: number }>;
  moveTicks: number;
};

/**
 * Rising water (stage 92): the surface climbs steadily from `startY`
 * (default: the bed, dry) once the segment's clock reaches `startTick`, at
 * `pxPerSec`, until `toY` (default: the rect's top). Every segment is a
 * fresh run from tick 0, so `startTick` counts from the segment's start.
 */
export type RiseDef = {
  /** Climb speed (px/s, > 0). */
  pxPerSec: number;
  /** The segment tick it starts climbing on. */
  startTick: number;
  /** Where it stops (default: the rect's top); clamped into the rect. */
  toY?: number;
  /** Client only: the warning look runs this long before it starts (120). */
  warnTicks?: number;
};

/** Default `RiseDef.warnTicks`. */
export const RISE_WARN_TICKS = 120;

/** A current: pushes whatever swims inside its rect along x. */
export type CurrentDef = {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** px/s; + pushes right. */
  vx: number;
  /**
   * A water id: the current pushes only on ticks that volume's surface rose
   * (a guide channel while a cistern fills, stage 94: `currentFlows`).
   */
  activeWhileFilling?: string;
  /**
   * daily-056: while this circuit is on (an engine's flywheel turning
   * forward), the current pushes at `vx` here instead (`currentVx`).
   */
  vxWhile?: { switchId: string; vx: number };
};

/** One volume's surface this tick. */
export type WaterLevel = {
  /** The live surface (between the rect's top and its bed; the bed = empty). */
  surfaceY: number;
  /** Last tick's surface. */
  prevY: number;
  /** Where something is driving the surface (a sluice), or null. */
  targetY: number | null;
  /** px per tick toward `targetY`. */
  rate: number;
};

/** What water does to one actor this tick (`stepActorPhysics`). */
export type SwimInfo = {
  waterId: string;
  /** Centre below the surface: swim physics. */
  swimming: boolean;
  /** Feet below the surface: an airborne Jump is a stroke. */
  wet: boolean;
  /** The current's push here (px/s), 0 unless swimming in one. */
  currentVx: number;
};

/** Gravity scale in water. */
export const WATER_GRAVITY_SCALE = 0.4;
/** Gravity in water (px/s²): 1150 × 0.4. */
export const WATER_GRAVITY = 460;
/** Run speed scale in water (235 → 153 px/s). */
export const WATER_RUN_SCALE = 0.65;
/** A stroke's upward speed (px/s). */
export const SWIM_STROKE_VELOCITY = -300;
/** Fastest sink in water (px/s), for swimmers and sinking crates. */
export const WATER_MAX_SINK = 200;
/** A floating crate's top stands this far above the surface. */
export const FLOAT_PROUD = 20;
/** How fast a crate held under comes back up (px/s). */
export const FLOAT_RISE_SPEED = 240;

const ACTOR_W = 28;
const ACTOR_H = 38;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;
/** Within this of last tick's float line, a crate rides the surface exactly. */
const AFLOAT_SLACK = 1;

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

/** The bed: the bottom of the volume's rect. */
export const waterBedY = (def: WaterDef): number => def.y + def.height;

/** Whether a volume has swim physics (time-sand and shallow films don't). */
export const waterSwims = (def: WaterDef): boolean =>
  def.lethal !== 'timesand' && !def.shallow;

/** Whether a volume has a runtime surface (everything but still time-sand). */
const hasLevel = (def: WaterDef): boolean =>
  def.lethal !== 'timesand' || def.rise !== undefined;

/** A stepped tide's surface at a (phased) tick (`TideStepsDef`). */
export const steppedTideY = (steps: TideStepsDef, tick: number): number => {
  const stops = steps.stops;
  const first = stops[0];
  if (!first) return 0;
  const move = Math.max(0, steps.moveTicks);
  let period = 0;
  for (const s of stops) period += Math.max(0, s.holdTicks) + move;
  if (period <= 0) return first.y;
  let t = ((tick % period) + period) % period;
  for (let i = 0; i < stops.length; i += 1) {
    const s = stops[i]!;
    const hold = Math.max(0, s.holdTicks);
    if (t < hold) return s.y;
    t -= hold;
    if (t < move) {
      const next = stops[(i + 1) % stops.length] ?? first;
      return s.y + ((next.y - s.y) * t) / move;
    }
    t -= move;
  }
  return first.y;
};

/** The tide's surface at a tick: low at phase 0. */
export const tideSurfaceY = (tide: TideDef, tick: number): number => {
  if (tide.steps && tide.steps.stops.length > 0) {
    return steppedTideY(tide.steps, tick + (tide.phaseTicks ?? 0));
  }
  const mid = (tide.lowY + tide.highY) / 2;
  const amp = (tide.lowY - tide.highY) / 2;
  const turns = (tick + (tide.phaseTicks ?? 0)) / Math.max(1, tide.periodTicks);
  return mid + amp * turnCos(turns);
};

const clampToRect = (def: WaterDef, y: number): number =>
  Math.max(def.y, Math.min(waterBedY(def), y));

/**
 * Whether a volume is wet in this segment (`WaterDef.segment`); in every
 * other segment it is dry and inert (its surface held at the bed).
 */
export const waterActive = (def: WaterDef, segment: number): boolean => {
  const only = def.segment;
  if (only === undefined) return true;
  return typeof only === 'number' ? only === segment : only.includes(segment);
};

/** Where a rising volume starts (its `startY`, else the bed: dry). */
export const riseBaseY = (def: WaterDef): number =>
  clampToRect(def, def.startY ?? waterBedY(def));

/** Where a rising volume stops (its `toY`, else the rect's top). */
export const riseStopY = (def: WaterDef): number =>
  Math.min(riseBaseY(def), clampToRect(def, def.rise?.toY ?? def.y));

/**
 * A rising volume's surface at a segment tick: `base` until `startTick`,
 * then `pxPerSec` higher each second, up to its stop. (No `rise`: `base`.)
 */
export const riseSurfaceY = (def: WaterDef, tick: number): number => {
  const base = riseBaseY(def);
  const rise = def.rise;
  if (!rise || rise.pxPerSec <= 0) return base;
  const climbed = (rise.pxPerSec * Math.max(0, tick - rise.startTick)) / 60;
  return Math.max(riseStopY(def), base - climbed);
};

/**
 * The first segment tick a rising volume's surface is at or above `y`
 * (y ≤ the surface), or null if it never gets there.
 */
export const riseTickAt = (def: WaterDef, y: number): number | null => {
  const rise = def.rise;
  if (riseSurfaceY(def, 0) <= y) return 0;
  if (!rise || rise.pxPerSec <= 0 || riseStopY(def) > y) return null;
  let t =
    rise.startTick + Math.ceil(((riseBaseY(def) - y) * 60) / rise.pxPerSec);
  while (t > 0 && riseSurfaceY(def, t - 1) <= y) t -= 1;
  while (riseSurfaceY(def, t) > y) t += 1;
  return t;
};

/** A volume's surface at a tick if nothing drives it. */
const restingSurface = (
  def: WaterDef,
  tick: number,
  segment: number
): number => {
  if (!waterActive(def, segment)) return waterBedY(def);
  if (def.rise) return riseSurfaceY(def, tick);
  return clampToRect(
    def,
    def.tide ? tideSurfaceY(def.tide, tick) : (def.startY ?? def.y)
  );
};

/** Whether a surface is at its bed (an empty volume touches nothing). */
const isDry = (def: WaterDef, surfaceY: number): boolean =>
  surfaceY >= waterBedY(def);

/** Whether water at `surfaceY` already reaches a crate's bottom. */
const wetsCrate = (
  def: WaterDef,
  surfaceY: number,
  crate: CrateState
): boolean => !isDry(def, surfaceY) && crate.y + crate.size > surfaceY;

/**
 * The surfaces at tick 0 (null without any non-time-sand water). Wooden
 * crates placed in water snap to their float line.
 */
export const createWaterLevels = (
  level: LevelDef,
  crates: CrateState[],
  segment = 0
): Record<string, WaterLevel> | null => {
  const defs = (level.water ?? []).filter(hasLevel);
  if (defs.length === 0) return null;
  const levels: Record<string, WaterLevel> = {};
  for (const def of defs) {
    const y = restingSurface(def, 0, segment);
    levels[def.id] = { surfaceY: y, prevY: y, targetY: null, rate: 0 };
  }
  for (const crate of crates) {
    if (crate.heavy || crate.hung) continue;
    // Placed anywhere in a volume's rect, it starts on its float line
    // (a rising or inactive volume's only once its water reaches it).
    const cx = crate.x + crate.size / 2;
    const def = defs.find(
      (d) =>
        waterSwims(d) &&
        cx >= d.x &&
        cx < d.x + d.width &&
        crate.y + crate.size > d.y &&
        crate.y < waterBedY(d) &&
        ((!d.rise && waterActive(d, segment)) ||
          wetsCrate(d, levels[d.id]?.surfaceY ?? d.y, crate))
    );
    const lv = def ? levels[def.id] : undefined;
    if (!def || !lv) continue;
    crate.y = Math.min(lv.surfaceY - FLOAT_PROUD, waterBedY(def) - crate.size);
    crate.afloat = true;
  }
  return levels;
};

/** Each surface for the coming tick: driven toward its target, or the tide. */
export const stepWaterLevels = (state: SimulationState): void => {
  const levels = state.waterLevels;
  if (!levels) return;
  const tick = state.tick + 1;
  for (const def of state.level.water ?? []) {
    const lv = levels[def.id];
    if (!lv) continue;
    lv.prevY = lv.surfaceY;
    // Out of its segment a volume stays dry, whatever drives it.
    if (!waterActive(def, state.segment)) continue;
    if (lv.targetY !== null) {
      const goal = clampToRect(def, lv.targetY);
      const d = goal - lv.surfaceY;
      lv.surfaceY =
        Math.abs(d) <= lv.rate ? goal : lv.surfaceY + Math.sign(d) * lv.rate;
    } else if (def.tide || def.rise) {
      lv.surfaceY = restingSurface(def, tick, state.segment);
    }
  }
};

/** A volume's live surface (null: no such volume, or still time-sand). */
export const waterSurfaceY = (
  state: SimulationState,
  id: string
): number | null => state.waterLevels?.[id]?.surfaceY ?? null;

/**
 * Drive a surface toward `y` (clamped to its rect) at `pxPerTick`, starting
 * next tick. It stops exactly on it and stays (a target overrides a tide).
 */
export const setWaterTarget = (
  state: SimulationState,
  id: string,
  y: number,
  pxPerTick: number
): void => {
  const lv = state.waterLevels?.[id];
  if (!lv) return;
  lv.targetY = y;
  lv.rate = Math.max(0, pxPerTick);
};

/** Put a surface at `y` now (clamped; clears any target). */
export const setWaterLevel = (
  state: SimulationState,
  id: string,
  y: number
): void => {
  const lv = state.waterLevels?.[id];
  const def = (state.level.water ?? []).find((w) => w.id === id);
  if (!lv || !def) return;
  lv.surfaceY = clampToRect(def, y);
  lv.targetY = null;
  lv.rate = 0;
};

/** Hand the surface back to its tide (or leave it where it is). */
export const clearWaterTarget = (state: SimulationState, id: string): void => {
  const lv = state.waterLevels?.[id];
  if (!lv) return;
  lv.targetY = null;
  lv.rate = 0;
};

// ---------------------------------------------------------------------------
// daily-051: pressure locks
// ---------------------------------------------------------------------------

/**
 * daily-051: a pressure lock (`LevelDef.pressureLocks`) between two volumes.
 * Its circuit (`activeSwitches[id]`) is on while their live surfaces are
 * within `tolerance` px of each other (both dry counts), so a door wired to
 * it (`controlledBySwitchId`, `behavior: 'retract'`) unseals only while the
 * water on both sides matches. It moves no water: each side stays its own
 * volume.
 */
export type PressureLockDef = {
  /** Also its circuit. */
  id: string;
  /** The two volumes it reads (`LevelDef.water`). */
  waters: [string, string];
  /** Open while the surfaces differ by at most this (px), default 4. */
  tolerance?: number;
};

/** Default `PressureLockDef.tolerance` (px). */
export const PRESSURE_LOCK_TOLERANCE = 4;

const lockMatches = (
  lock: PressureLockDef,
  surface: (id: string) => number | null
): boolean => {
  const a = surface(lock.waters[0]);
  const b = surface(lock.waters[1]);
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= (lock.tolerance ?? PRESSURE_LOCK_TOLERANCE) + 1e-9;
};

/** Each lock's circuit from the first tick (the resting surfaces). */
export const publishPressureLocks = (
  level: LevelDef,
  activeSwitches: Record<string, boolean>,
  segment = 0
): void => {
  for (const lock of level.pressureLocks ?? []) {
    activeSwitches[lock.id] = lockMatches(lock, (id) => {
      const def = (level.water ?? []).find((w) => w.id === id);
      return def && hasLevel(def) ? restingSurface(def, 0, segment) : null;
    });
  }
};

/** Once a tick, after the sluices: each lock opens or shuts with its water. */
export const stepPressureLocks = (state: SimulationState): void => {
  for (const lock of state.level.pressureLocks ?? []) {
    const open = lockMatches(lock, (id) => waterSurfaceY(state, id));
    if (open !== Boolean(state.activeSwitches[lock.id])) {
      state.events.push(`lock-${open ? 'open' : 'shut'}:${lock.id}`);
    }
    state.activeSwitches[lock.id] = open;
  }
};

// ---------------------------------------------------------------------------
// Who is in which water
// ---------------------------------------------------------------------------

type LiveVolume = { def: WaterDef; surfaceY: number };

/** The swim volume whose live water holds the point (below its surface), or null. */
export const pointInWater = (
  state: SimulationState,
  x: number,
  y: number
): WaterDef | null => {
  const levels = state.waterLevels;
  if (!levels) return null;
  for (const def of state.level.water ?? []) {
    const lv = levels[def.id];
    if (!lv || !waterSwims(def)) continue;
    if (x < def.x || x >= def.x + def.width) continue;
    if (y > lv.surfaceY && y < waterBedY(def)) return def;
  }
  return null;
};

/** The swim volume holding the actor's centre ("in water", swimming), or null. */
export const actorInWater = (
  state: SimulationState,
  a: Pick<ActorState, 'x' | 'y'>
): WaterDef | null => pointInWater(state, a.x + ACTOR_W / 2, a.y + ACTOR_H / 2);

/**
 * Whether any part of the box is in the volume below its live surface
 * (contact, e.g. for lethal water). Any volume with a surface, swimmable or not.
 */
export const boxTouchesWater = (
  state: SimulationState,
  def: WaterDef,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  const lv = state.waterLevels?.[def.id];
  if (!lv || isDry(def, lv.surfaceY)) return false;
  return (
    x + w > def.x &&
    x < def.x + def.width &&
    y + h > lv.surfaceY &&
    y < waterBedY(def)
  );
};

const insideCurrent = (c: CurrentDef, x: number, y: number): boolean =>
  x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height;

/**
 * Whether a current pushes this tick: always, or (`activeWhileFilling`)
 * only on ticks that volume's surface rose.
 */
export const currentFlows = (
  state: SimulationState,
  c: CurrentDef
): boolean => {
  const id = c.activeWhileFilling;
  if (id === undefined) return true;
  const lv = state.waterLevels?.[id];
  return lv !== undefined && lv.surfaceY < lv.prevY - 1e-9;
};

// daily-056: a current that turns with a circuit (`CurrentDef.vxWhile`).
/** A current's push now (px/s): its `vxWhile` speed while that circuit is on. */
export const currentVx = (state: SimulationState, c: CurrentDef): number =>
  c.vxWhile && state.activeSwitches[c.vxWhile.switchId] ? c.vxWhile.vx : c.vx;

/** The currents' push at a point in swim water (px/s), else 0. */
export const currentAt = (
  state: SimulationState,
  x: number,
  y: number
): number => {
  const currents = state.level.currents;
  if (!currents?.length || !pointInWater(state, x, y)) return 0;
  let vx = 0;
  for (const c of currents) {
    if (insideCurrent(c, x, y) && currentFlows(state, c)) {
      vx += currentVx(state, c);
    }
  }
  return vx;
};

/** What water does to an actor this tick, or null if it's dry. */
export const swimInfo = (
  state: SimulationState,
  a: ActorState
): SwimInfo | null => {
  const levels = state.waterLevels;
  if (!levels || !a.alive) return null;
  const cx = a.x + ACTOR_W / 2;
  const cy = a.y + ACTOR_H / 2;
  const feet = a.y + ACTOR_H;
  let id = '';
  let swimming = false;
  let wet = false;
  for (const def of state.level.water ?? []) {
    const lv = levels[def.id];
    if (!lv || !waterSwims(def) || isDry(def, lv.surfaceY)) continue;
    if (cx < def.x || cx >= def.x + def.width) continue;
    const bed = waterBedY(def);
    if (cy > lv.surfaceY && cy < bed) {
      id = def.id;
      swimming = true;
      wet = true;
      break;
    }
    if (feet > lv.surfaceY && a.y < bed) {
      id = def.id;
      wet = true;
    }
  }
  if (!wet) return null;
  return {
    waterId: id,
    swimming,
    wet,
    currentVx: swimming ? currentAt(state, cx, cy) : 0,
  };
};

// ---------------------------------------------------------------------------
// Swimming (called from `stepActorPhysics`)
// ---------------------------------------------------------------------------

/** Horizontal speed in water: slowed, plus the current. */
export const swimVx = (vx: number, swim: SwimInfo): number =>
  swim.swimming ? vx * WATER_RUN_SCALE + swim.currentVx : vx;

/**
 * Jump in water is a stroke: swimming (from anywhere, the bed included), or
 * airborne with wet feet. Spends the jump press; true if it stroked. On dry
 * footing (a landing stage, the bed of shallow water) Jump stays a jump.
 */
export const swimStroke = (a: ActorState, swim: SwimInfo): boolean => {
  if (a.jumpBufferTicks <= 0) return false;
  if (!swim.swimming && (a.onGround || a.coyoteTicks > 0)) return false;
  a.vy = Math.min(a.vy, SWIM_STROKE_VELOCITY);
  a.onGround = false;
  a.coyoteTicks = 0;
  a.jumpBufferTicks = 0;
  // A stroke isn't cut short by letting go of Jump (like a spring launch).
  a.springLaunch = true;
  return true;
};

/** One tick of gravity in water (a fast fall is cut to the sink speed). */
export const swimFall = (vy: number): number =>
  Math.min(vy + WATER_GRAVITY * DT, WATER_MAX_SINK);

/**
 * Echo Vault in water: a mount swimming (and not standing on anything)
 * gives its rider no jump. Wraps the level's mount rule.
 */
export const waterMountRule = <
  R extends { lockIf?: (body: ActorState) => boolean },
>(
  state: SimulationState,
  rule: R
): R => {
  if (!state.waterLevels) return rule;
  const prev = rule.lockIf;
  return {
    ...rule,
    lockIf: (body: ActorState) =>
      Boolean(prev?.(body)) || actorInWater(state, body) !== null,
  };
};

// ---------------------------------------------------------------------------
// Crates
// ---------------------------------------------------------------------------

/** The swim volume under a crate's centre whose water it touches. */
const crateVolume = (
  level: LevelDef,
  levels: Record<string, WaterLevel>,
  crate: CrateState
): LiveVolume | null => {
  const cx = crate.x + crate.size / 2;
  for (const def of level.water ?? []) {
    const lv = levels[def.id];
    if (!lv || !waterSwims(def) || isDry(def, lv.surfaceY)) continue;
    if (cx < def.x || cx >= def.x + def.width) continue;
    if (crate.y + crate.size > lv.surfaceY && crate.y < waterBedY(def)) {
      return { def, surfaceY: lv.surfaceY };
    }
  }
  return null;
};

const overlapsX = (crate: CrateState, p: PlatformDef): boolean =>
  crate.x + crate.size > p.x && crate.x < p.x + p.width;

/** Where a crate moving down from `y0` to `y1` comes to rest (ledges only from above). */
const landCrate = (
  crate: CrateState,
  y0: number,
  y1: number,
  platforms: readonly PlatformDef[]
): { y: number; landed: boolean } => {
  const s = crate.size;
  let y = y1;
  let landed = false;
  for (const p of platforms) {
    if (!overlapsX(crate, p)) continue;
    const slack = p.style === 'ledge' ? 0.01 : 12;
    if (y0 + s <= p.y + slack && y + s >= p.y) {
      y = p.y - s;
      landed = true;
    }
  }
  return { y, landed };
};

/** A crate rising from `y0` to `y1` stops under stone (never under a ledge). */
const ceilCrate = (
  crate: CrateState,
  y0: number,
  y1: number,
  platforms: readonly PlatformDef[]
): number => {
  let y = y1;
  for (const p of platforms) {
    if (p.style === 'ledge' || !overlapsX(crate, p)) continue;
    const underside = p.y + p.height;
    if (y0 >= underside - 0.01 && y < underside) y = underside;
  }
  return y;
};

type Rider = ActorState;

/** Alive actors standing on the crate (and whoever rides them). */
const ridersOf = (state: SimulationState, crate: CrateState): Rider[] => {
  const out: Rider[] = [];
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive || !a.onGround || a.rideIdx >= 0) continue;
    if (Math.abs(a.y + ACTOR_H - crate.y) > 1) continue;
    if (a.x + ACTOR_W <= crate.x + 2 || a.x >= crate.x + crate.size - 2)
      continue;
    out.push(a);
  }
  for (let i = 0; i < out.length; i += 1) {
    const mount = out[i]!;
    if (!mount.isGhost) continue;
    for (const a of [state.player, ...state.ghosts]) {
      if (a.alive && a.rideIdx === mount.ghostIndex && !out.includes(a)) {
        out.push(a);
      }
    }
  }
  return out;
};

/** Moves a carried actor; walls (not ledges) stop it sideways. */
const carryActor = (
  a: ActorState,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): void => {
  if (dx !== 0) {
    a.x += dx;
    for (const p of platforms) {
      if (p.style === 'ledge') continue;
      if (
        a.x + ACTOR_W > p.x &&
        a.x < p.x + p.width &&
        a.y + ACTOR_H > p.y + 4 &&
        a.y < p.y + p.height - 4
      ) {
        a.x = dx > 0 ? p.x - ACTOR_W : p.x + p.width;
      }
    }
  }
  a.y += dy;
};

/** One wooden crate in water: ride the float line, fall to it, or come up. */
const floatCrate = (
  state: SimulationState,
  crate: CrateState,
  w: LiveVolume,
  prevSurface: number,
  platforms: readonly PlatformDef[]
): void => {
  const target = w.surfaceY - FLOAT_PROUD;
  const y0 = crate.y;
  let y1: number;
  if (Math.abs(y0 - (prevSurface - FLOAT_PROUD)) <= AFLOAT_SLACK) {
    // Afloat: it rides the surface exactly.
    y1 = target;
    crate.vy = 0;
  } else if (y0 < target) {
    // Falling in (or set down by a falling surface): never past the float line.
    const g = crate.y + crate.size / 2 > w.surfaceY ? WATER_GRAVITY : GRAVITY;
    crate.vy = Math.min(crate.vy + g * DT, MAX_FALL);
    y1 = Math.min(target, y0 + crate.vy * DT);
    if (y1 >= target) crate.vy = 0;
  } else {
    // Held under: it comes back up.
    y1 = Math.max(target, y0 - FLOAT_RISE_SPEED * DT);
    crate.vy = 0;
  }
  if (y1 > y0) {
    const land = landCrate(crate, y0, y1, platforms);
    y1 = land.y;
    if (land.landed) crate.vy = 0;
  } else if (y1 < y0) {
    y1 = ceilCrate(crate, y0, y1, platforms);
  }
  const dy = y1 - y0;
  if (dy !== 0) {
    for (const a of ridersOf(state, crate)) carryActor(a, 0, dy, platforms);
  }
  crate.y = y1;
};

/** One iron or stone crate in water: it sinks at water gravity. */
const sinkCrate = (
  crate: CrateState,
  platforms: readonly PlatformDef[]
): void => {
  const y0 = crate.y;
  crate.vy = swimFall(crate.vy);
  const land = landCrate(crate, y0, y0 + crate.vy * DT, platforms);
  crate.y = land.y;
  if (land.landed) crate.vy = 0;
};

/** The currents' push on a floating crate (at its centre; the surface counts). */
const crateCurrent = (state: SimulationState, crate: CrateState): number => {
  const cx = crate.x + crate.size / 2;
  const cy = crate.y + crate.size / 2;
  let vx = 0;
  for (const c of state.level.currents ?? []) {
    if (insideCurrent(c, cx, cy) && currentFlows(state, c)) {
      vx += currentVx(state, c);
    }
  }
  return vx;
};

/** Standing on something and not in water: footing to pull a chain from. */
export const actorHasFooting = (
  state: SimulationState,
  a: ActorState
): boolean => a.onGround && actorInWater(state, a) === null;

/**
 * How a floating wooden crate answers chains whose holders all lack footing
 * (swimming, or in the air): you can't pull against water you're floating
 * in. In a current it's an `'anchor'` (it never moves for them: a reel
 * hauls them to it, a hold lets it tow them); in still water a reel only
 * `'slide's it along the surface (it never rises). Null: no such crate,
 * it isn't afloat, or someone has footing.
 */
export const floatPull = (
  state: SimulationState,
  crateId: string,
  holders: readonly ActorState[]
): 'anchor' | 'slide' | null => {
  const levels = state.waterLevels;
  if (!levels || holders.length === 0) return null;
  if (holders.some((a) => actorHasFooting(state, a))) return null;
  const crate = state.crates.find((c) => c.id === crateId);
  if (!crate || crate.heavy || crate.hung) return null;
  if (!crateVolume(state.level, levels, crate)) return null;
  return crateCurrent(state, crate) !== 0 ? 'anchor' : 'slide';
};

/**
 * A floating crate pushed by a body (`stepActorPhysics`) stops flush at the
 * next crate ahead of it, as a drifting one does; the pusher then stops at
 * it. (`dir`: the way it's pushed.)
 */
export const stopFloatAtCrates = (
  crate: CrateState,
  crates: readonly CrateState[],
  dir: 1 | -1
): void => {
  const s = crate.size;
  const from = crate.prevX ?? crate.x;
  for (const o of crates) {
    if (o === crate) continue;
    if (crate.y + s - 4 <= o.y || crate.y + 4 >= o.y + o.size) continue;
    if (dir > 0 && o.x >= from + s - 0.5 && crate.x + s > o.x) {
      crate.x = o.x - s;
    } else if (
      dir < 0 &&
      o.x + o.size <= from + 0.5 &&
      crate.x < o.x + o.size
    ) {
      crate.x = o.x + o.size;
    }
  }
};

/** A drifting crate stops at walls (not ledges) and at other crates. */
const driftCrate = (
  state: SimulationState,
  crate: CrateState,
  dx: number,
  platforms: readonly PlatformDef[]
): number => {
  const x0 = crate.x;
  const s = crate.size;
  const worldW = Math.max(960, state.level.width ?? 960);
  let x = Math.max(40, Math.min(worldW - 60 - s, x0 + dx));
  const blocks: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const p of platforms) {
    if (p.style !== 'ledge') {
      blocks.push({ x: p.x, y: p.y, w: p.width, h: p.height });
    }
  }
  for (const o of state.crates) {
    if (o !== crate) blocks.push({ x: o.x, y: o.y, w: o.size, h: o.size });
  }
  for (const b of blocks) {
    const overY = crate.y + s - 4 > b.y && crate.y + 4 < b.y + b.h;
    if (!overY) continue;
    if (dx > 0 && x0 + s <= b.x + 0.01 && x + s > b.x) x = b.x - s;
    if (dx < 0 && x0 >= b.x + b.w - 0.01 && x < b.x + b.w) x = b.x + b.w;
  }
  crate.x = x;
  return x - x0;
};

/**
 * Crates in water, before the ordinary crate step: wood floats (riding the
 * tide with its riders), iron and stone sink, and floating crates drift on
 * currents (downstream ones first, so a raft stays together). Returns the
 * ids handled here; the ordinary step skips them.
 */
export const stepWaterCrates = (
  state: SimulationState,
  platforms: readonly PlatformDef[]
): Set<string> | null => {
  const levels = state.waterLevels;
  if (!levels) return null;
  const done = new Set<string>();
  const drifting: Array<{ crate: CrateState; vx: number }> = [];
  for (const crate of state.crates) {
    if (crate.afloat) delete crate.afloat;
    if (crate.hung || crate.vy < 0) continue;
    const w = crateVolume(state.level, levels, crate);
    if (!w) continue;
    if (crate.heavy) {
      // Iron and stone sink once their centre is under.
      if (crate.y + crate.size / 2 <= w.surfaceY) continue;
      done.add(crate.id);
      sinkCrate(crate, platforms);
      continue;
    }
    done.add(crate.id);
    const prev = levels[w.def.id]?.prevY ?? w.surfaceY;
    floatCrate(state, crate, w, prev, platforms);
    crate.afloat = true;
    // Afloat (not resting on the bed or a ledge above its float line).
    if (crate.y >= w.surfaceY - FLOAT_PROUD - AFLOAT_SLACK) {
      const vx = crateCurrent(state, crate);
      if (vx !== 0) drifting.push({ crate, vx });
    }
  }
  drifting.sort((a, b) => {
    const ka = a.vx > 0 ? -a.crate.x : a.crate.x;
    const kb = b.vx > 0 ? -b.crate.x : b.crate.x;
    return ka - kb;
  });
  for (const { crate, vx } of drifting) {
    const riders = ridersOf(state, crate);
    const dx = driftCrate(state, crate, vx * DT, platforms);
    if (dx !== 0) for (const a of riders) carryActor(a, dx, 0, platforms);
  }
  return done;
};

// ---------------------------------------------------------------------------
// Scripted solutions (`presets.ts`)
// ---------------------------------------------------------------------------

export type WaterWaypoint =
  /** Idle until the surface is at least as high as `above` (y ≤ above), or as low as `below`. */
  | {
      kind: 'waitForWater';
      id: string;
      above?: number;
      below?: number;
      maxTicks?: number;
    }
  /**
   * Swim toward x, stroking whenever the feet sink below `feetY` (default
   * 30 px above the surface, i.e. keep breaching). A floating crate in the
   * way is climbed, not pushed: you stroke up and only then steer onto it.
   * Ends standing at x (`until: 'there'`: as soon as you're over x).
   */
  | {
      kind: 'swimTo';
      x: number;
      feetY?: number;
      until?: 'ground' | 'there';
      maxTicks?: number;
    };

export const isWaterWaypoint = (a: { kind: string }): a is WaterWaypoint =>
  a.kind === 'waitForWater' || a.kind === 'swimTo';

/** Whether a `waitForWater` wait is over. */
export const waterWaitDone = (
  state: SimulationState,
  a: Extract<WaterWaypoint, { kind: 'waitForWater' }>
): boolean => {
  const y = waterSurfaceY(state, a.id);
  if (y === null) return true;
  if (a.above !== undefined && y <= a.above) return true;
  if (a.below !== undefined && y >= a.below) return true;
  return a.above === undefined && a.below === undefined;
};

/**
 * Plays one water waypoint as the live actor. `advance` steps the run one
 * tick with an input and says whether it is still going.
 */
export const runWaterWaypoint = (
  sim: SimulationState,
  a: WaterWaypoint,
  advance: (input: InputBitmask) => boolean
): boolean => {
  if (a.kind === 'waitForWater') {
    const limit = a.maxTicks ?? 900;
    for (let i = 0; i < limit; i += 1) {
      if (waterWaitDone(sim, a)) return true;
      if (!advance(INPUT_NONE)) return false;
    }
    return sim.status === 'running';
  }
  const limit = a.maxTicks ?? 600;
  let pressed = false;
  for (let i = 0; i < limit; i += 1) {
    const p = sim.player;
    const cx = p.x + ACTOR_W / 2;
    const there = Math.abs(cx - a.x) <= 4;
    if (there && i > 0 && (a.until === 'there' || p.onGround)) return true;
    const dir = cx < a.x - 2 ? 1 : cx > a.x + 2 ? -1 : 0;
    const swim = swimInfo(sim, p);
    const feet = p.y + ACTOR_H;
    let goal = Infinity;
    if (swim) {
      const surface = waterSurfaceY(sim, swim.waterId) ?? p.y;
      goal = a.feetY ?? surface - 30;
    }
    // A crate just ahead that we're not yet above: rise first, then steer.
    const ahead =
      dir === 0
        ? undefined
        : sim.crates.find(
            (c) =>
              !c.heavy &&
              feet > c.y - 1 &&
              p.y < c.y + c.size &&
              (dir > 0
                ? c.x >= p.x + ACTOR_W - 1 && c.x <= p.x + ACTOR_W + 8
                : c.x + c.size <= p.x + 1 && c.x + c.size >= p.x - 8)
          );
    const climbing = ahead !== undefined && (swim !== null || !p.onGround);
    if (climbing) goal = Math.min(goal, ahead.y - 2);
    let inp: InputBitmask = INPUT_NONE;
    if (dir > 0 && !climbing) inp = INPUT_RIGHT;
    if (dir < 0 && !climbing) inp = INPUT_LEFT;
    if (swim && !pressed && feet > goal && p.vy >= 0) inp |= INPUT_JUMP;
    pressed = (inp & INPUT_JUMP) !== 0;
    if (!advance(inp)) return false;
  }
  return sim.status === 'running';
};
