import type { LevelDef, PlatformDef, RiftFieldDef } from './levels';
import type {
  ActorState,
  CrateState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * World fields and machines: haste fields, drifting rift wakes and lifts.
 * Pure functions of the run's state, stepped once per 60 Hz tick, so a
 * replay on the server lands on exactly the same frames.
 */

/** Anyone moving inside a haste field runs this much faster. */
export const HASTE_MULTIPLIER = 1.5;

const DT = 1 / 60;
/** A lift's deck is this thick. */
export const LIFT_THICKNESS = 20;

export type RiftState = {
  /** Centre of the carriage. */
  x: number;
  dir: 1 | -1;
  /** Ticks left resting at a rail end. */
  dwell: number;
  /** Halted against a crate: gone for good. */
  smothered: boolean;
};

export const createRiftStates = (
  level: LevelDef
): Record<string, RiftState> => {
  const out: Record<string, RiftState> = {};
  for (const r of level.rifts ?? []) {
    out[r.id] = {
      x: r.fromX,
      dir: r.toX >= r.fromX ? 1 : -1,
      dwell: 0,
      smothered: false,
    };
  }
  return out;
};

export const createLiftStates = (level: LevelDef): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const l of level.lifts ?? []) out[l.id] = l.bottomY;
  return out;
};

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Where a rift's carriage is now. */
export const riftBox = (def: RiftFieldDef, st: RiftState): Box => ({
  x: st.x - def.width / 2,
  y: def.y,
  w: def.width,
  h: def.height,
});

/** An actor's top speed: half again inside a haste field. */
export const hastedSpeed = (
  level: LevelDef,
  actor: ActorState,
  base: number,
  actorWidth: number,
  actorHeight: number
): number => {
  const fields = level.hasteFields;
  if (!fields || fields.length === 0) return base;
  const body = { x: actor.x, y: actor.y, w: actorWidth, h: actorHeight };
  let boost = 1;
  for (const f of fields) {
    if (overlaps(body, { x: f.x, y: f.y, w: f.width, h: f.height })) {
      boost = Math.max(boost, f.boost ?? HASTE_MULTIPLIER);
    }
  }
  return base * boost;
};

/** Each lift's deck at its current height (solid like stone). */
export const liftPlatforms = (state: SimulationState): PlatformDef[] =>
  (state.level.lifts ?? []).map((l) => ({
    id: l.id,
    x: l.x,
    y: state.lifts[l.id] ?? l.bottomY,
    width: l.width,
    height: LIFT_THICKNESS,
    style: 'stone',
  }));

/**
 * Lifts move toward the top while their plate is held, back down when it
 * isn't. Whoever stands on a deck rides it.
 */
export const stepLifts = (state: SimulationState): void => {
  for (const l of state.level.lifts ?? []) {
    const y0 = state.lifts[l.id] ?? l.bottomY;
    const goal = state.activeSwitches[l.switchId] ? l.topY : l.bottomY;
    const step = l.speed * DT;
    const y1 =
      Math.abs(goal - y0) <= step ? goal : y0 + (goal > y0 ? step : -step);
    if (y1 === y0) continue;
    if (y1 === l.topY && y0 !== l.topY) state.events.push(`lift-top:${l.id}`);
    state.lifts[l.id] = y1;
    const dy = y1 - y0;
    for (const a of [state.player, ...state.ghosts]) {
      if (a.alive && a.groundId === l.id) a.y += dy;
    }
  }
};

/**
 * Rift wakes drift along their rails. One that runs into a resting crate
 * is smothered; any clean echo it touches is corrupted with its strain.
 */
export const stepRifts = (
  state: SimulationState,
  crates: readonly CrateState[],
  fracture: (ghostIndex: number, strain: Strain) => void,
  actorWidth: number,
  actorHeight: number
): void => {
  for (const def of state.level.rifts ?? []) {
    const st = state.rifts[def.id];
    if (!st || st.smothered) continue;
    if (st.dwell > 0) {
      st.dwell -= 1;
    } else {
      st.x += st.dir * def.speed * DT;
      const lo = Math.min(def.fromX, def.toX);
      const hi = Math.max(def.fromX, def.toX);
      if (st.x >= hi && st.dir > 0) {
        st.x = hi;
        st.dir = -1;
        st.dwell = def.dwellTicks;
      } else if (st.x <= lo && st.dir < 0) {
        st.x = lo;
        st.dir = 1;
        st.dwell = def.dwellTicks;
      }
    }
    const box = riftBox(def, st);
    const crate = crates.find(
      (c) =>
        !c.hung &&
        c.vy === 0 &&
        overlaps(box, { x: c.x, y: c.y, w: c.size, h: c.size })
    );
    if (crate) {
      st.smothered = true;
      state.events.push(`rift-smothered:${def.id}`);
      continue;
    }
    state.ghosts.forEach((g, i) => {
      if (!g.alive || g.strain !== 'none') return;
      if (overlaps(box, { x: g.x, y: g.y, w: actorWidth, h: actorHeight })) {
        fracture(i, def.strain);
        state.events.push(`rift-touch:${def.id}:${i}`);
      }
    });
  }
};
