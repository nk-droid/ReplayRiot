import { turnCos, turnSin } from './fields';
import type { LampDef, LevelDef } from './levels';
import type { SimulationState } from './simulation';

/**
 * The eclipse cycle (stage 135, `plans/campaign/stages/stage_135.md`): a
 * stage-wide sky clock. Each cycle of `period` ticks ends in `darkTicks`
 * of dark. In the dark a rift field's exposure ring fills twice as fast
 * (a whole-dark fracture takes 30 ticks, not 60) and every clarity lamp is
 * out, whatever its plate says. Light ticks are normal. Corruption already
 * in place is untouched by a phase change: a stalled echo stays stalled
 * through the dark, and at the next light a lamp covering it purifies it
 * after its usual 30 lit ticks.
 *
 * The sky reads only `state.tick` (each segment's own clock), never an
 * echo's recording clock, so the runner and every echo live under the same
 * sky and a recording replays exactly. The runner is immune to static as
 * ever; its preview ring follows the same gain.
 */
export type EclipseDef = {
  /** Ticks per cycle (e.g. 480 = 8 s). */
  period: number;
  /** The dark part, at the end of each cycle. */
  darkTicks: number;
  /** Shifts the cycle: dark is `(t + phaseOffset) % period >= period - darkTicks`. */
  phaseOffset?: number;
  /**
   * daily-088: the sky ignores beacons. Each segment's sky runs on from the
   * tick its beacon was committed (`SimulationState.skyStartTick`, the
   * earlier segments' lengths summed), not from its own tick 0. Machines
   * still count from the segment's tick 0.
   */
  persistAcrossBeacons?: boolean;
};

/** What one dark tick inside a live rift field adds to an echo's ring. */
export const ECLIPSE_EXPOSURE_GAIN = 2;

const periodOf = (def: EclipseDef): number => Math.max(1, def.period);

const darkOf = (def: EclipseDef): number =>
  Math.min(periodOf(def), Math.max(0, def.darkTicks));

/** Where a tick falls in its cycle (0 … period − 1). */
const cycleTickOf = (def: EclipseDef, tick: number): number => {
  const period = periodOf(def);
  const t = (tick + (def.phaseOffset ?? 0)) % period;
  return t < 0 ? t + period : t;
};

/** Whether this tick of the chamber is dark (false without an eclipse). */
export const isEclipseDark = (
  level: Pick<LevelDef, 'eclipse'>,
  tick: number
): boolean => {
  const def = level.eclipse;
  if (!def) return false;
  return cycleTickOf(def, tick) >= periodOf(def) - darkOf(def);
};

/**
 * The sky's clock this tick: the segment's own tick, or with
 * `persistAcrossBeacons` (daily-088) the chamber's absolute tick.
 */
export const skyTick = (
  state: Pick<SimulationState, 'level' | 'tick' | 'skyStartTick'>
): number =>
  state.level.eclipse?.persistAcrossBeacons
    ? state.tick + (state.skyStartTick ?? 0)
    : state.tick;

/** Whether the tick being stepped is dark. */
export const eclipseDark = (state: SimulationState): boolean =>
  isEclipseDark(state.level, skyTick(state));

export type EclipseCycleInfo = {
  /** This tick is dark. */
  dark: boolean;
  /** `(tick + phaseOffset) % period`. */
  cycleTick: number;
  /** Ticks until the phase flips (at least 1). */
  ticksToChange: number;
  /** How far through the current phase (light or dark) this tick is, 0 … 1. */
  phaseFrac: number;
  /** The phase lengths, for dials. */
  lightTicks: number;
  darkTicks: number;
};

/** The sky at a tick, for dials and scripts (null without an eclipse). */
export const eclipseCycle = (
  level: Pick<LevelDef, 'eclipse'>,
  tick: number
): EclipseCycleInfo | null => {
  const def = level.eclipse;
  if (!def) return null;
  const period = periodOf(def);
  const darkTicks = darkOf(def);
  const lightTicks = period - darkTicks;
  const cycleTick = cycleTickOf(def, tick);
  const dark = cycleTick >= lightTicks;
  const into = dark ? cycleTick - lightTicks : cycleTick;
  const len = Math.max(1, dark ? darkTicks : lightTicks);
  return {
    dark,
    cycleTick,
    ticksToChange: dark ? period - cycleTick : lightTicks - cycleTick,
    phaseFrac: into / len,
    lightTicks,
    darkTicks,
  };
};

/** The first tick at or after `tick` in that phase (null if it never comes). */
export const nextEclipseFlip = (
  level: Pick<LevelDef, 'eclipse'>,
  tick: number,
  to: 'dark' | 'light'
): number | null => {
  const def = level.eclipse;
  if (!def) return to === 'light' ? tick : null;
  const darkTicks = darkOf(def);
  if (to === 'dark' && darkTicks === 0) return null;
  if (to === 'light' && darkTicks >= periodOf(def)) return null;
  for (let t = tick; t < tick + periodOf(def) + 1; t += 1) {
    if (isEclipseDark(level, t) === (to === 'dark')) return t;
  }
  return null;
};

/** What one tick inside a live rift field adds to a ring: 2 in the dark. */
export const riftExposureGain = (state: SimulationState): number =>
  eclipseDark(state) ? ECLIPSE_EXPOSURE_GAIN : 1;

/** Every clarity lamp is out on a dark tick. */
export const eclipseLampsOut = (state: SimulationState): boolean =>
  eclipseDark(state);

/**
 * Phase-change events, once a step: `eclipse-dark` on the first dark tick
 * of each dark (tick 0 too, if the run starts dark) and `eclipse-light` on
 * the first light tick after it. Changes no state a rule reads.
 */
export const stepEclipse = (state: SimulationState): void => {
  const level = state.level;
  if (!level.eclipse) return;
  const sky = skyTick(state);
  const dark = isEclipseDark(level, sky);
  if (state.tick === 0) {
    if (dark) state.events.push('eclipse-dark');
    return;
  }
  if (dark === isEclipseDark(level, sky - 1)) return;
  state.events.push(dark ? 'eclipse-dark' : 'eclipse-light');
};

/**
 * A clarity lamp aimed at a fixed angle (engine angles: 0° = right, 90° =
 * straight down, y down). Doc cones written `{ dirDeg, widthDeg, range }`
 * in maths angles convert as `deg = 360 − dirDeg`, `halfAngleDeg =
 * widthDeg / 2`, `lengthPx = range`. It is `sweepLamp`'s angle form
 * (`corruption.ts`) with no sweep, so every lamp rule (and the eclipse)
 * applies.
 */
export const fixedLamp = (def: {
  id: string;
  x: number;
  y: number;
  deg: number;
  halfAngleDeg: number;
  lengthPx: number;
  switchId?: string;
  offWhileHeld?: boolean;
}): LampDef => {
  const half = def.halfAngleDeg / 360;
  return {
    id: def.id,
    x: def.x,
    y: def.y,
    length: def.lengthPx,
    halfWidthRatio: turnSin(half) / turnCos(half),
    aimY: def.y + def.lengthPx,
    arc: { fromDeg: def.deg, toDeg: def.deg, periodTicks: 2 },
    cone: { lengthPx: def.lengthPx, halfAngleDeg: def.halfAngleDeg },
    ...(def.switchId ? { switchId: def.switchId } : {}),
    ...(def.offWhileHeld ? { offWhileHeld: true } : {}),
  };
};

/** A fixed lamp (an angle-form lamp that doesn't move). */
export const lampIsFixed = (lamp: LampDef): boolean =>
  Boolean(lamp.arc && lamp.arc.fromDeg === lamp.arc.toDeg);
