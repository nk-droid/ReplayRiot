import type { LevelDef } from './levels';
import type { SimulationState } from './simulation';

/**
 * Flywheels (daily-056, `plans/daily/challenges/daily_056.md`): an engine's
 * great wheel, turned by the water a sluice lets through.
 *
 * - **Flow turns it.** While the sluice's water rises (water pouring in
 *   through it) the wheel turns **forward**; while it falls, **backward**.
 *   Once the flow stops it keeps its direction for `spinDownTicks` (4 s),
 *   then idles. A flow the other way turns it round at once.
 * - **A brake.** While the `brakeId` circuit is on (a lever armed right),
 *   the wheel is held still: no flow turns it.
 * - **Its circuit** (`activeSwitches[id]`) is on while it turns forward:
 *   doors wired to it open (`behavior: 'retract'`), and currents with a
 *   `vxWhile` on it turn round (`water.ts`).
 *
 * It steps once a tick after the sluices (`sluices.ts`) and reads the
 * surface the water reached this tick, so it is a pure function of the
 * run's state with + − only: echoes and the server replay it exactly.
 */

/** Default spin-down: the wheel keeps turning this long after the flow stops. */
export const FLYWHEEL_SPIN_DOWN_TICKS = 240;
/** How far the drawn spokes turn a tick while it spins (degrees). */
const DEG_PER_TICK = 4;

export type FlywheelDef = {
  /** Also its circuit: on while it turns forward. */
  id: string;
  /** The sluice whose flow turns it (its `waterId` is the water watched). */
  sluiceId: string;
  /** Drawn only (no collision): the wheel's centre and radius. */
  x: number;
  y: number;
  radius: number;
  /** Held still while this circuit is on (a brake lever armed right). */
  brakeId?: string;
  /** Ticks it keeps its direction once the flow stops (default 240). */
  spinDownTicks?: number;
};

/** -1 backward, 0 idle, 1 forward. */
export type FlywheelDir = -1 | 0 | 1;

export type FlywheelState = {
  dir: FlywheelDir;
  /** Ticks of spin left since the flow stopped (counts down while turning). */
  coast: number;
  /** The water's flow this tick: 1 in, -1 out, 0 still. */
  flow: FlywheelDir;
  braked: boolean;
  /** Drawn spoke angle (degrees). */
  deg: number;
};

export type FlywheelWorldState = Record<string, FlywheelState>;

/** Flywheel state (null without any); each circuit starts off. */
export const createFlywheelState = (
  level: LevelDef,
  activeSwitches: Record<string, boolean>
): FlywheelWorldState | null => {
  if (!level.flywheels?.length) return null;
  const out: FlywheelWorldState = {};
  for (const def of level.flywheels) {
    const braked = def.brakeId ? Boolean(activeSwitches[def.brakeId]) : false;
    out[def.id] = { dir: 0, coast: 0, flow: 0, braked, deg: 0 };
    activeSwitches[def.id] = false;
  }
  return out;
};

/** The way a sluice's water moved this tick: 1 rising, -1 falling, 0 still. */
const flowOf = (state: SimulationState, def: FlywheelDef): FlywheelDir => {
  const sluice = (state.level.sluices ?? []).find((s) => s.id === def.sluiceId);
  const lv = sluice ? state.waterLevels?.[sluice.waterId] : undefined;
  if (!lv) return 0;
  if (lv.surfaceY < lv.prevY - 1e-9) return 1;
  if (lv.surfaceY > lv.prevY + 1e-9) return -1;
  return 0;
};

const dirName = (dir: FlywheelDir): string =>
  dir > 0 ? 'forward' : dir < 0 ? 'backward' : 'idle';

/** Once a tick, after the sluices: each wheel turns with its flow. */
export const stepFlywheels = (state: SimulationState): void => {
  const world = state.flywheels;
  if (!world) return;
  for (const def of state.level.flywheels ?? []) {
    const st = world[def.id];
    if (!st) continue;
    const braked = def.brakeId
      ? Boolean(state.activeSwitches[def.brakeId])
      : false;
    if (st.braked !== braked) {
      state.events.push(`flywheel-${braked ? 'braked' : 'released'}:${def.id}`);
    }
    st.braked = braked;
    st.flow = flowOf(state, def);
    const was = st.dir;
    if (braked) {
      st.dir = 0;
      st.coast = 0;
    } else if (st.flow !== 0) {
      st.dir = st.flow;
      st.coast = def.spinDownTicks ?? FLYWHEEL_SPIN_DOWN_TICKS;
    } else if (st.coast > 0) {
      st.coast -= 1;
      if (st.coast === 0) st.dir = 0;
    } else {
      st.dir = 0;
    }
    if (st.dir !== was) {
      state.events.push(`flywheel-${dirName(st.dir)}:${def.id}`);
    }
    st.deg = (st.deg + st.dir * DEG_PER_TICK + 360) % 360;
    state.activeSwitches[def.id] = st.dir === 1;
  }
};
