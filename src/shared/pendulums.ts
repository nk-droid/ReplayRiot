import { turnCos, turnSin } from './fields';
import type { LevelDef, Point } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  SimulationState,
} from './simulation';

/**
 * Pendulum blades (`plans/campaign/stages/stage_031.md`): an arm of
 * `length` swinging from `pivot` with a scythe blade at its end.
 *
 * - **Swing:** θ = amplitude × sin(2π·(tick + phase)/period) degrees from
 *   straight down (+ swings toward +x). A pure function of the tick, built
 *   from + − × ÷ only (`turnSin`), so every replay sees the same blade.
 * - **Blade:** a circle of radius 30 px at the arm's end. It kills you and
 *   shoots echoes (no statue). The arm itself is harmless.
 * - **Halting:** blades pass through level geometry and arrows, but a
 *   stopper (a statue, a stalled echo, an iron or stone crate) in the arc
 *   halts the blade at the angle it first touches it, for as long as that
 *   body stays. A halted blade still kills whoever touches it.
 * - **Freed:** when its stopper goes (a statue shattered, a crate pulled
 *   away), the blade falls back toward the bottom from where it was held and
 *   picks up its own swing (same amplitude and period) from there.
 */

/** The blade's hit circle (world px). */
export const PENDULUM_BLADE_RADIUS = 30;
/** A halted blade stays held while its stopper is within this of touching it. */
const HOLD_SLACK = 2;
/** Halvings that find the angle of first contact within one tick's swing. */
const CONTACT_STEPS = 24;
/** Halvings that find where on its swing a freed blade picks up. */
const RESUME_STEPS = 48;

export type PendulumDef = {
  id: string;
  pivot: Point;
  /** Pivot to the blade's centre (px). */
  length: number;
  /** Degrees either side of straight down. */
  amplitude: number;
  /** Ticks for a full swing, there and back. */
  period: number;
  /** Ticks added to the run clock (0: at the bottom, swinging toward +x). */
  phase?: number;
  /**
   * Stage 149: the Sovereign's heartbeat (`sovereign.ts`): jammed in his
   * Frozen Hour it staggers him; it stops for good when he falls.
   */
  bossHeartbeat?: boolean;
};

export type PendulumState = {
  id: string;
  /** Degrees from straight down; positive puts the blade toward +x. */
  angle: number;
  /** The way it last swung (+1 toward +x); while halted, the way it struck. */
  dir: 1 | -1;
  /**
   * '' while it swings; else the body holding it: `g<i>` (clone i, a statue
   * or a stalled echo) or `c:<crate id>` (an iron or stone crate).
   */
  halted: string;
  /** Ticks added to its clock since it was last freed (0 until then). */
  offset: number;
  /** Stage 149: a boss holds it halted until this tick (it still kills). */
  heldUntil?: number;
  /** Stage 149: stopped for good (the Sovereign's heart): still and harmless. */
  still?: boolean;
  /** Stage 149: freed, it swings back the way it came (not on). */
  rebound?: boolean;
};

/** A body that stops blades, as a box. */
export type PendulumStopper = {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

/** The arm's angle at a tick on its own swing (degrees from straight down). */
export const pendulumSwingAngle = (
  def: PendulumDef,
  tick: number,
  offset = 0
): number =>
  def.amplitude *
  turnSin((tick + (def.phase ?? 0) + offset) / Math.max(1, def.period));

/** The blade's centre (its hit circle's) with the arm at `angle`. */
export const bladeCenter = (def: PendulumDef, angle: number): Point => ({
  x: def.pivot.x + def.length * turnSin(angle / 360),
  y: def.pivot.y + def.length * turnCos(angle / 360),
});

/** Squared distance from a point to a box (0 inside it). */
const boxDist2 = (
  p: Point,
  x: number,
  y: number,
  w: number,
  h: number
): number => {
  const nx = p.x < x ? x : p.x > x + w ? x + w : p.x;
  const ny = p.y < y ? y : p.y > y + h ? y + h : p.y;
  return (p.x - nx) * (p.x - nx) + (p.y - ny) * (p.y - ny);
};

/** Whether a blade centred at `c` overlaps a box. */
export const bladeHitsBox = (
  c: Point,
  x: number,
  y: number,
  w: number,
  h: number
): boolean =>
  boxDist2(c, x, y, w, h) < PENDULUM_BLADE_RADIUS * PENDULUM_BLADE_RADIUS;

/** A pendulum's definition and its state this tick, or null. */
export const findPendulum = (
  state: SimulationState,
  id: string
): { def: PendulumDef; st: PendulumState; center: Point } | null => {
  const def = (state.level.pendulums ?? []).find((d) => d.id === id);
  const st = state.pendulums.find((p) => p.id === id);
  if (!def || !st) return null;
  return { def, st, center: bladeCenter(def, st.angle) };
};

/** Whether pendulum `id`'s blade, where it hangs now, overlaps a box. */
export const pendulumHitsBox = (
  state: SimulationState,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  const p = findPendulum(state, id);
  return p !== null && bladeHitsBox(p.center, x, y, w, h);
};

export const createPendulumStates = (level: LevelDef): PendulumState[] =>
  (level.pendulums ?? []).map((def) => {
    const a0 = pendulumSwingAngle(def, 0);
    const a1 = pendulumSwingAngle(def, 1);
    return {
      id: def.id,
      angle: a0,
      dir: a1 >= a0 ? 1 : -1,
      halted: '',
      offset: 0,
    };
  });

/** Every body that stops blades this tick: statues, stalled echoes, iron and stone crates. */
export const pendulumStoppers = (
  state: SimulationState,
  actorWidth: number,
  actorHeight: number
): PendulumStopper[] => {
  const out: PendulumStopper[] = [];
  for (const g of state.ghosts) {
    // Stage 149: an echo frozen by the Sovereign is immovable too.
    const frozen = g.alive && Boolean(state.sovereign?.frozen[g.ghostIndex]);
    if (g.fate === 'petrified' || (g.alive && g.strain === 'stall') || frozen) {
      out.push({
        key: `g${g.ghostIndex}`,
        x: g.x,
        y: g.y,
        w: actorWidth,
        h: actorHeight,
      });
    }
  }
  for (const c of state.crates) {
    if (c.heavy)
      out.push({ key: `c:${c.id}`, x: c.x, y: c.y, w: c.size, h: c.size });
  }
  return out;
};

/**
 * Frees a halted pendulum at `tick` (normally automatic once its stopper is
 * gone). It falls back toward the bottom from the angle it held and joins
 * its own swing there: same amplitude and period, a new offset.
 */
export const freePendulum = (
  def: PendulumDef,
  st: PendulumState,
  tick: number,
  events: string[]
): void => {
  st.halted = '';
  const amp = def.amplitude;
  const s = amp > 0 ? Math.max(-1, Math.min(1, st.angle / amp)) : 0;
  // The point on the rising quarter (−¼ … ¼ turn) whose sine is s.
  let lo = -0.25;
  let hi = 0.25;
  for (let i = 0; i < RESUME_STEPS; i += 1) {
    const mid = (lo + hi) / 2;
    if (turnSin(mid) < s) lo = mid;
    else hi = mid;
  }
  const rising = (lo + hi) / 2;
  // Toward the bottom: rising (+x) from the left, falling from the right.
  const down: 1 | -1 = st.rebound
    ? st.dir > 0
      ? -1
      : 1
    : st.angle < 0
      ? 1
      : st.angle > 0
        ? -1
        : st.dir;
  if (st.rebound) delete st.rebound;
  const turns = down > 0 ? rising : 0.5 - rising;
  st.offset = turns * Math.max(1, def.period) - tick - (def.phase ?? 0);
  st.dir = down;
  events.push(`pendulum-freed:${st.id}`);
};

/** One tick of swing; halts at first contact with a stopper. */
const swing = (
  def: PendulumDef,
  st: PendulumState,
  tick: number,
  stoppers: PendulumStopper[],
  events: string[]
): void => {
  const r2 = PENDULUM_BLADE_RADIUS * PENDULUM_BLADE_RADIUS;
  const touching = (angle: number): PendulumStopper | null => {
    const c = bladeCenter(def, angle);
    let best: PendulumStopper | null = null;
    let bestD = r2;
    for (const s of stoppers) {
      const d = boxDist2(c, s.x, s.y, s.w, s.h);
      if (d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  };
  const from = st.angle;
  const to = pendulumSwingAngle(def, tick + 1, st.offset);
  if (to !== from) st.dir = to > from ? 1 : -1;
  // A body that turned to stone inside the blade's reach holds it where it is.
  let by = touching(from);
  if (!by) {
    by = touching(to);
    if (!by) {
      st.angle = to;
      return;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < CONTACT_STEPS; i += 1) {
      const mid = (lo + hi) / 2;
      if (touching(from + (to - from) * mid)) hi = mid;
      else lo = mid;
    }
    by = touching(from + (to - from) * hi) ?? by;
    st.angle = from + (to - from) * lo;
  }
  st.halted = by.key;
  events.push(`pendulum-halted:${st.id}:${by.key}`);
};

export type PendulumHooks = {
  actorWidth: number;
  actorHeight: number;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/**
 * Pendulums swing (or stay halted, or are freed), then their blades cut
 * down whoever they touch: echoes are shot, you die.
 */
export const stepPendulums = (
  state: SimulationState,
  hooks: PendulumHooks
): void => {
  const defs = state.level.pendulums ?? [];
  const stoppers = pendulumStoppers(state, hooks.actorWidth, hooks.actorHeight);
  const hold = (PENDULUM_BLADE_RADIUS + HOLD_SLACK) ** 2;
  for (const st of state.pendulums) {
    const def = defs.find((d) => d.id === st.id);
    if (!def || st.still) continue;
    if (st.halted && (st.heldUntil ?? -1) > state.tick) continue;
    if (st.halted) {
      const s = stoppers.find((b) => b.key === st.halted);
      const c = bladeCenter(def, st.angle);
      if (s && boxDist2(c, s.x, s.y, s.w, s.h) <= hold) continue;
      freePendulum(def, st, state.tick, state.events);
    }
    swing(def, st, state.tick, stoppers, state.events);
  }
  for (const st of state.pendulums) {
    const def = defs.find((d) => d.id === st.id);
    if (!def || st.still) continue;
    const c = bladeCenter(def, st.angle);
    for (const g of state.ghosts) {
      // A stalled (or frozen, stage 149) echo is a stopper, not a victim.
      if (!g.alive || g.strain === 'stall') continue;
      if (state.sovereign?.frozen[g.ghostIndex]) continue;
      if (bladeHitsBox(c, g.x, g.y, hooks.actorWidth, hooks.actorHeight)) {
        hooks.endClone(g, 'shot');
        if (!g.alive) {
          state.events.push(`clone-shot:${g.ghostIndex}:pendulum-${st.id}`);
        }
      }
    }
    const p = state.player;
    if (
      p.alive &&
      bladeHitsBox(c, p.x, p.y, hooks.actorWidth, hooks.actorHeight)
    ) {
      hooks.failRun('pendulum', 'Cut down by a pendulum blade!');
      // Unless an Aegis took it: then the other blades still swing.
      if (state.status !== 'running') return;
    }
  }
};
