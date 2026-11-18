import type {
  HasteFieldDef,
  LeverDef,
  LevelDef,
  MoverDef,
  PlatformDef,
  Point,
  RiftFieldDef,
} from './levels';
import type {
  ActorState,
  CrateState,
  SimulationState,
  Strain,
} from './simulation';
import { pointAlongPath, stepSwitchMover } from './switchMovers';

/**
 * World fields and machines: haste fields, drifting rift wakes and lifts.
 * Pure functions of the run's state, stepped once per 60 Hz tick, so a
 * replay on the server lands on exactly the same frames.
 */

/** An actor inside a haste field runs on a clock this much faster. */
export const HASTE_MULTIPLIER = 1.5;

const TAU = 6.283185307179586;

/**
 * sin(2π·turns) from + − × ÷ only (a Taylor series after folding into
 * [−π/2, π/2]), so every JavaScript engine computes the same bits and
 * replays match the server exactly. Accurate to ~1e-9.
 */
export const turnSin = (turns: number): number => {
  let t = turns - Math.floor(turns); // [0, 1)
  if (t > 0.5) t -= 1; // (−0.5, 0.5]
  if (t > 0.25) t = 0.5 - t;
  else if (t < -0.25) t = -0.5 - t;
  const x = t * TAU;
  const x2 = x * x;
  return (
    x *
    (1 -
      (x2 / 6) *
        (1 -
          (x2 / 20) *
            (1 -
              (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - x2 / 156))))))
  );
};
export const turnCos = (turns: number): number => turnSin(turns + 0.25);

/**
 * Distance along a pingpong path for a mover that pauses `pauseTicks` at
 * each end and starts at `startTick` (sitting at its first point before
 * then, and pausing there first).
 */
export const pausedPingpongDistance = (
  def: MoverDef,
  tick: number,
  total: number
): number => {
  const t = tick - (def.startTick ?? 0);
  if (t <= 0) return 0;
  const perTick = (def.speed ?? 0) / 60;
  if (perTick <= 0) return 0;
  const travel = total / perTick;
  const pause = Math.max(0, def.pauseTicks ?? 0);
  const u = t % (2 * (pause + travel));
  if (u < pause) return 0;
  if (u < pause + travel) return (u - pause) * perTick;
  if (u < 2 * pause + travel) return total;
  return total - (u - 2 * pause - travel) * perTick;
};

/**
 * Where a mover's centre is at a given tick (a pure function of time). A
 * switch-driven mover's is run state (`switchMovers.ts`): this is its home.
 */
export const moverCenter = (def: MoverDef, tick: number): Point => {
  if (def.mode === 'onSwitch') return pointAlongPath(def.path ?? [], 0);
  if (def.mode === 'orbit') {
    const c = def.center ?? { x: 0, y: 0 };
    const r = def.radius ?? 0;
    const turns =
      (def.phaseDeg ?? 0) / 360 +
      ((def.dir ?? 1) * tick) / Math.max(1, def.periodTicks ?? 240);
    return { x: c.x + r * turnCos(turns), y: c.y + r * turnSin(turns) };
  }
  const path = def.path ?? [];
  const first = path[0] ?? { x: 0, y: 0 };
  if (path.length < 2) return first;
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = Math.sqrt(
      (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)
    );
    lens.push(len);
    total += len;
  }
  if (total <= 0) return first;
  let d = (((def.speed ?? 0) * tick) / 60) % (2 * total);
  if (d > total) d = 2 * total - d;
  if (def.pauseTicks !== undefined || def.startTick !== undefined) {
    d = pausedPingpongDistance(def, tick, total);
  }
  for (let i = 0; i < lens.length; i += 1) {
    const len = lens[i]!;
    if (d <= len || i === lens.length - 1) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const f = len > 0 ? Math.min(1, d / len) : 0;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    d -= len;
  }
  return first;
};

/** A mover's deck (top-left) at a given tick. */
export const moverTopLeft = (def: MoverDef, tick: number): Point => {
  const c = moverCenter(def, tick);
  return { x: c.x - def.width / 2, y: c.y - def.height / 2 };
};

export const createMoverStates = (level: LevelDef): Record<string, Point> => {
  const out: Record<string, Point> = {};
  for (const m of level.movers ?? []) out[m.id] = moverTopLeft(m, 0);
  return out;
};

/** Each mover's deck where it is now (solid like stone). */
export const moverPlatforms = (state: SimulationState): PlatformDef[] =>
  (state.level.movers ?? []).map((m) => {
    const p = state.movers[m.id] ?? moverTopLeft(m, 0);
    return {
      id: m.id,
      x: p.x,
      y: p.y,
      width: m.width,
      height: m.height,
      style: 'stone',
    };
  });

/** Movers advance one tick and carry whoever stands on them. */
export const stepMovers = (state: SimulationState): void => {
  for (const m of state.level.movers ?? []) {
    const from = state.movers[m.id] ?? moverTopLeft(m, state.tick);
    const to =
      m.mode === 'onSwitch'
        ? stepSwitchMover(state, m)
        : moverTopLeft(m, state.tick + 1);
    state.movers[m.id] = to;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    for (const a of [state.player, ...state.ghosts]) {
      if (a.alive && a.groundId === m.id) {
        a.x += dx;
        a.y += dy;
      }
    }
  }
};

/** A lever's trigger zone: 24 px wide, 40 px tall, standing on its y. */
export const LEVER_HALF_WIDTH = 12;
export const LEVER_HEIGHT = 40;

/** A body inside a lever's zone: where it came in, and what it flipped. */
export type LeverVisit = {
  key: string;
  /** The side it came in from (-1 west, 1 east). */
  side: -1 | 1;
  /** The state it left the lever in, if it knocked it over. */
  set: 'right' | 'left' | null;
};

export type LeverState = {
  state: 'right' | 'left';
  /** Bodies inside the zone last tick (standing in it doesn't flip it again). */
  inside: LeverVisit[];
};

/** A body that can knock a lever over. */
export type LeverBody = {
  key: string;
  x: number;
  prevX: number;
  y: number;
  w: number;
  h: number;
};

export const createLeverStates = (
  level: LevelDef
): Record<string, LeverState> => {
  const out: Record<string, LeverState> = {};
  for (const lv of level.levers ?? [])
    out[lv.id] = { state: lv.state, inside: [] };
  return out;
};

export const leverZoneHit = (
  lv: LeverDef,
  x: number,
  y: number,
  w: number,
  h: number
): boolean =>
  x + w > lv.x - LEVER_HALF_WIDTH &&
  x < lv.x + LEVER_HALF_WIDTH &&
  y + h > lv.y - LEVER_HEIGHT &&
  y < lv.y;

/** Knocks a lever over toward `dir` if it is armed that way. */
export const flipLever = (
  lv: LeverDef,
  st: LeverState,
  dir: 'right' | 'left',
  events: string[]
): boolean => {
  if (st.state !== dir) return false;
  st.state = dir === 'right' ? 'left' : 'right';
  events.push(`lever-flipped:${lv.id}:${st.state}`);
  return true;
};

/**
 * Bodies entering a lever's zone while moving its armed way knock it over.
 * One that turns back and leaves on the side it came in from never went
 * through, so its flip is undone (unless someone has flipped it since):
 * the last body *through* decides. Then each lever publishes its circuit
 * (on while armed right).
 */
export const stepLevers = (
  levers: readonly LeverDef[],
  states: Record<string, LeverState>,
  bodies: readonly LeverBody[],
  events: string[],
  activeSwitches: Record<string, boolean>
): void => {
  for (const lv of levers) {
    const st = states[lv.id];
    if (!st) continue;
    const inside: LeverVisit[] = [];
    for (const b of bodies) {
      if (!leverZoneHit(lv, b.x, b.y, b.w, b.h)) continue;
      const was = st.inside.find((v) => v.key === b.key);
      if (was) {
        inside.push(was);
        continue;
      }
      const dx = b.x - b.prevX;
      const centre = b.prevX + b.w / 2;
      const side: -1 | 1 = dx > 0 ? -1 : dx < 0 ? 1 : centre < lv.x ? -1 : 1;
      let set: 'right' | 'left' | null = null;
      if (dx > 0 && flipLever(lv, st, 'right', events)) set = st.state;
      else if (dx < 0 && flipLever(lv, st, 'left', events)) set = st.state;
      inside.push({ key: b.key, side, set });
    }
    // Bodies that left: a turn-back undoes its own flip.
    for (const v of st.inside) {
      if (inside.some((n) => n.key === v.key) || !v.set) continue;
      const b = bodies.find((x) => x.key === v.key);
      if (!b) continue;
      const exitSide = b.x + b.w / 2 < lv.x ? -1 : 1;
      if (exitSide === v.side && st.state === v.set) {
        st.state = v.set === 'right' ? 'left' : 'right';
        events.push(`lever-flipped:${lv.id}:${st.state}`);
      }
    }
    st.inside = inside;
    activeSwitches[lv.id] = st.state === 'right';
  }
};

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

/** Whether a haste field is running: always, or while its switch is on. */
export const hasteFieldOn = (
  state: SimulationState,
  f: HasteFieldDef
): boolean => !f.switchId || Boolean(state.activeSwitches[f.switchId]);

/**
 * The clock an actor runs on: that of the fastest running haste field its
 * centre is inside (1.5× unless `boost`, at most 3×), else 1.
 */
export const hasteScale = (
  state: SimulationState,
  actor: ActorState,
  actorWidth: number,
  actorHeight: number
): number => {
  const fields = state.level.hasteFields;
  if (!fields || fields.length === 0 || !actor.alive) return 1;
  const cx = actor.x + actorWidth / 2;
  const cy = actor.y + actorHeight / 2;
  let scale = 1;
  for (const f of fields) {
    if (cx < f.x || cx >= f.x + f.width) continue;
    if (cy < f.y || cy >= f.y + f.height) continue;
    if (!hasteFieldOn(state, f)) continue;
    scale = Math.max(scale, Math.min(3, f.boost ?? HASTE_MULTIPLIER));
  }
  return scale;
};

/**
 * Haste fields (stage 129): how many steps an actor takes this tick on its
 * one input. Its clock `k` is the recording index it plays (`state.tick`
 * for you, `ghostClocks[i]` for an echo); at scale s it takes
 * ⌊(k+1)s⌋ − ⌊ks⌋ steps, so 1.5× is an extra step every other tick. Jump
 * arcs keep their shape (only faster), so haste never adds reach. You and
 * the echo you become count the same clock in the same place, so a
 * recording replays on exactly the same steps; an echo hasted where its
 * recording wasn't runs ahead of its memory (the paradox snag still counts
 * world ticks, so it covers half again the ground before it snags).
 */
export const hasteSteps = (
  state: SimulationState,
  actor: ActorState,
  clock: number,
  actorWidth: number,
  actorHeight: number
): number => {
  const s = hasteScale(state, actor, actorWidth, actorHeight);
  if (s <= 1) return 1;
  return Math.floor((clock + 1) * s) - Math.floor(clock * s);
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
