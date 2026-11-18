import type { LaserDef, LevelDef, PlatformDef, Point } from './levels';
import {
  isMirrorBlock,
  MIRROR_SIZE,
  reflectDir,
  type MirrorDef,
} from './mirrors';
import type {
  ActorState,
  CloneFate,
  FailCause,
  SimulationState,
} from './simulation';

/**
 * Crystal prisms, ray lasers and beam receivers (stage 103,
 * `plans/mechanics/environment_objects.md` §3, `engine_dependencies.md`).
 *
 * - A **ray laser** (`LaserDef.ray`) is traced every tick from its emitter
 *   along one of 8 directions until it meets stone (not one-way ledges
 *   or glass), the world's edge, a receiver, or a prism.
 * - A **prism** re-emits whatever beam reaches it from its centre along
 *   its own facing (8 directions, degrees clockwise from east). A facing
 *   straight back along the incoming beam folds it (it ends there), and a
 *   prism already on the beam's path ends it.
 * - Any bow arrow that hits a prism snaps and turns it 45° clockwise
 *   (`sealed` prisms don't turn). A chain reel on its top collar ring
 *   turns it 45° toward the reeler's side (left: counter-clockwise,
 *   right: clockwise; nothing within 20 px of straight above or below)
 *   and pops the hook free.
 * - A **receiver** lit through its lens counts as a held switch.
 * - A live ray shatters an echo touching any segment (and the whole laser
 *   shorts out for 120 ticks); it fails your run.
 *
 * Every rule reads positions and prism angles only, so the server replays
 * it exactly.
 */

export type PrismDef = {
  id: string;
  /** Centre of the 32 × 32 crystal. */
  x: number;
  y: number;
  /** Facing: degrees clockwise from east, a multiple of 45 (0 E, 90 S, 270 N). */
  angle: number;
  /** A brass collar ring a chain can turn it by (default true). */
  hookable?: boolean;
  /** Where the collar ring sits (default 20 px above the centre). */
  collar?: Point;
  /** Sheathed: arrows snap on it without turning it (stage 109). */
  sealed?: boolean;
};

export type ReceiverFacing =
  'east' | 'west' | 'north' | 'south' | 'right' | 'left' | 'up' | 'down';

export type ReceiverDef = {
  id: string;
  /** Centre of the lens. */
  x: number;
  y: number;
  /** The side its lens looks out of (omitted: lit from any side). */
  facing?: ReceiverFacing;
  /** Circuits it powers while lit (the AND of every receiver feeding one). */
  targets?: string[];
};

/** A ray laser's emitter and first direction (`LaserDef.ray`). */
export type RayDef = { x: number; y: number; angle: number };

export type PrismWorldState = {
  /** Each prism's facing now (degrees, 0–315). */
  angles: Record<string, number>;
  /** Each receiver's lit state this tick. */
  lit: Record<string, boolean>;
  /** Each ray laser's traced path this tick (also while it's dark). */
  beams: Record<string, Point[]>;
};

export const PRISM_SIZE = 32;
const PRISM_HALF = PRISM_SIZE / 2;
/** A beam passing this close to a prism's centre enters it. */
export const PRISM_BEAM_RADIUS = 16;
export const RECEIVER_RADIUS = 16;
/** The default collar ring sits this far above the crystal's centre. */
export const PRISM_COLLAR_OFFSET = 20;
/** A reel from within this many px of straight above/below turns nothing. */
export const PRISM_REEL_DEADBAND = 20;
/** Prisms and mirrors a beam may pass through before it is cut off. */
const MAX_TURNS = 16;
const ACTOR_W = 28;
const ACTOR_H = 38;
const EPS = 1e-6;

/** An angle snapped to the 8 directions, in [0, 360). */
export const normAngle = (a: number): number =>
  (((Math.round(a / 45) * 45) % 360) + 360) % 360;

const DIRS: Record<number, readonly [number, number]> = {
  0: [1, 0],
  45: [1, 1],
  90: [0, 1],
  135: [-1, 1],
  180: [-1, 0],
  225: [-1, -1],
  270: [0, -1],
  315: [1, -1],
};

/** A facing as a step: each component is −1, 0 or 1. */
export const angleDir = (angle: number): { dx: number; dy: number } => {
  const d = DIRS[normAngle(angle)]!;
  return { dx: d[0], dy: d[1] };
};

/** A ray laser (`x1..y2` sit on the emitter; the trace draws the beam). */
export const rayLaser = (
  id: string,
  x: number,
  y: number,
  angle: number,
  opts: Partial<
    Pick<LaserDef, 'controlledBySwitchIds' | 'onWhileHeld' | 'pulse'>
  > = {}
): LaserDef => ({
  id,
  x1: x,
  y1: y,
  x2: x,
  y2: y,
  controlledBySwitchIds: [],
  ...opts,
  ray: { x, y, angle },
});

/** Whether a chamber has prisms, receivers or ray lasers. */
export const levelUsesPrisms = (level: LevelDef): boolean =>
  Boolean(level.prisms?.length) ||
  Boolean(level.receivers?.length) ||
  level.lasers.some((ls) => ls.ray);

export const createPrismState = (level: LevelDef): PrismWorldState | null => {
  if (!levelUsesPrisms(level)) return null;
  const angles: Record<string, number> = {};
  for (const p of level.prisms ?? []) angles[p.id] = normAngle(p.angle);
  const lit: Record<string, boolean> = {};
  for (const r of level.receivers ?? []) lit[r.id] = false;
  return { angles, lit, beams: {} };
};

/** A prism's facing now (its def's before the chamber starts). */
export const prismAngle = (state: SimulationState, p: PrismDef): number =>
  state.prisms?.angles[p.id] ?? normAngle(p.angle);

/** A prism's collar ring, or null if it has none. */
export const prismCollar = (p: PrismDef): Point | null =>
  p.hookable === false
    ? null
    : (p.collar ?? { x: p.x, y: p.y - PRISM_COLLAR_OFFSET });

/** Every collar ring a chain can bite (`chain.ts`). */
export const prismCollars = (
  level: LevelDef
): Array<Point & { id: string }> => {
  const out: Array<Point & { id: string }> = [];
  for (const p of level.prisms ?? []) {
    const c = prismCollar(p);
    if (c) out.push({ id: p.id, x: c.x, y: c.y });
  }
  return out;
};

/** Where prism `id`'s collar ring is (a chain's target end). */
export const prismCollarPoint = (level: LevelDef, id: string): Point | null => {
  const p = (level.prisms ?? []).find((x) => x.id === id);
  return p ? prismCollar(p) : null;
};

const turnPrism = (
  state: SimulationState,
  p: PrismDef,
  delta: number,
  by: 'arrow' | 'chain'
): void => {
  const w = state.prisms;
  if (!w) return;
  const next = normAngle((w.angles[p.id] ?? normAngle(p.angle)) + delta);
  w.angles[p.id] = next;
  state.events.push(`prism-turn:${p.id}:${next}:${by}`);
};

/**
 * A bow arrow whose point is inside a prism's box snaps there and turns
 * it 45° clockwise (a sealed one only snaps it). True if it stopped.
 */
export const prismShotHit = (
  state: SimulationState,
  x: number,
  y: number
): boolean => {
  for (const p of state.level.prisms ?? []) {
    if (Math.abs(x - p.x) > PRISM_HALF || Math.abs(y - p.y) > PRISM_HALF) {
      continue;
    }
    if (!p.sealed) turnPrism(state, p, 45, 'arrow');
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  }
  return false;
};

/**
 * A taut reel on prism `id`'s collar: it turns 45° toward the reelers'
 * side (their summed hand offsets from the collar: left counter-clockwise,
 * right clockwise). True if it turned (the caller pops the hooks free);
 * false within the dead band, where the collar is a Fixed ring.
 */
export const reelPrism = (
  state: SimulationState,
  id: string,
  handXs: readonly number[]
): boolean => {
  const p = (state.level.prisms ?? []).find((x) => x.id === id);
  const collar = p ? prismCollar(p) : null;
  if (!p || !collar || !state.prisms) return false;
  let pull = 0;
  for (const hx of handXs) pull += hx - collar.x;
  if (Math.abs(pull) <= PRISM_REEL_DEADBAND) return false;
  turnPrism(state, p, pull < 0 ? -45 : 45, 'chain');
  return true;
};

// ---------------------------------------------------------------------------
// The trace
// ---------------------------------------------------------------------------

type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Where a ray from `o` along (dx, dy) enters an open box, in steps of
 * (dx, dy); Infinity if it misses, grazes, or starts inside or on it.
 */
const rayBox = (o: Point, dx: number, dy: number, b: Box): number => {
  let lo = -Infinity;
  let hi = Infinity;
  if (dx === 0) {
    if (o.x <= b.x0 || o.x >= b.x1) return Infinity;
  } else {
    const a = (b.x0 - o.x) / dx;
    const c = (b.x1 - o.x) / dx;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  }
  if (dy === 0) {
    if (o.y <= b.y0 || o.y >= b.y1) return Infinity;
  } else {
    const a = (b.y0 - o.y) / dy;
    const c = (b.y1 - o.y) / dy;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  }
  if (hi <= lo || lo <= EPS) return Infinity;
  return lo;
};

/** Steps along a ray to its nearest approach to `c`, if within `r` (ahead only). */
const rayPoint = (
  o: Point,
  dx: number,
  dy: number,
  c: Point,
  r: number
): number => {
  const t = ((c.x - o.x) * dx + (c.y - o.y) * dy) / (dx * dx + dy * dy);
  if (t <= EPS) return Infinity;
  const ex = o.x + dx * t - c.x;
  const ey = o.y + dy * t - c.y;
  return ex * ex + ey * ey <= r * r ? t : Infinity;
};

/** Steps to the world's edge. */
const rayEdge = (
  o: Point,
  dx: number,
  dy: number,
  worldW: number,
  worldH: number
): number => {
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (worldW - o.x) / dx);
  if (dx < 0) t = Math.min(t, (0 - o.x) / dx);
  if (dy > 0) t = Math.min(t, (worldH - o.y) / dy);
  if (dy < 0) t = Math.min(t, (0 - o.y) / dy);
  return Math.max(0, t);
};

const FACING: Record<ReceiverFacing, readonly [number, number]> = {
  east: [1, 0],
  right: [1, 0],
  west: [-1, 0],
  left: [-1, 0],
  north: [0, -1],
  up: [0, -1],
  south: [0, 1],
  down: [0, 1],
};

/** Whether a beam travelling (dx, dy) comes in through a receiver's lens. */
export const receiverTakes = (
  r: ReceiverDef,
  dx: number,
  dy: number
): boolean => {
  if (!r.facing) return true;
  const f = FACING[r.facing];
  return dx * f[0] + dy * f[1] < 0;
};

/**
 * The platforms that stop a beam: this tick's solid stone. One-way ledges
 * (and the steps stuck arrows, bats and mites make), glass, echo/now
 * glass and mirror blocks (they turn it) don't.
 */
export const beamStoppers = (solid: readonly PlatformDef[]): PlatformDef[] =>
  solid.filter(
    (p) =>
      p.style !== 'ledge' &&
      p.style !== 'glass' &&
      !p.solidFor &&
      !isMirrorBlock(p)
  );

export type RayTrace = {
  /** The beam's polyline from the emitter. */
  path: Point[];
  /** Receivers it lights (through their lens). */
  lit: string[];
  /** Prisms it passes through, in order. */
  prisms: string[];
};

type RayHit =
  | { kind: 'end' }
  | { kind: 'prism'; prism: PrismDef }
  | { kind: 'receiver'; receiver: ReceiverDef }
  | { kind: 'mirror'; mirror: MirrorDef };

/**
 * A ray's path this tick: from its emitter, through every prism (each at
 * its `angles` facing) and mirror it meets, until stone, the world's edge,
 * a receiver, a fold or a repeat visit ends it. `stone` is
 * `beamStoppers(...)`.
 */
export const traceRay = (
  level: LevelDef,
  ray: RayDef,
  angles: Readonly<Record<string, number>>,
  stone: readonly PlatformDef[],
  worldW: number,
  worldH: number
): RayTrace => {
  let o: Point = { x: ray.x, y: ray.y };
  let { dx, dy } = angleDir(ray.angle);
  const path: Point[] = [o];
  const lit: string[] = [];
  const passed: string[] = [];
  const prisms = level.prisms ?? [];
  const receivers = level.receivers ?? [];
  const mirrors = level.mirrors ?? [];
  for (let turn = 0; turn <= MAX_TURNS; turn += 1) {
    let best = rayEdge(o, dx, dy, worldW, worldH);
    let hit: RayHit = { kind: 'end' };
    for (const p of stone) {
      const t = rayBox(o, dx, dy, {
        x0: p.x,
        y0: p.y,
        x1: p.x + p.width,
        y1: p.y + p.height,
      });
      if (t < best) {
        best = t;
        hit = { kind: 'end' };
      }
    }
    const diagonal = dx !== 0 && dy !== 0;
    for (const m of mirrors) {
      const cx = m.x + MIRROR_SIZE / 2;
      const cy = m.y + MIRROR_SIZE / 2;
      if (diagonal) {
        // A diagonal beam stops on the block.
        const t = rayBox(o, dx, dy, {
          x0: m.x,
          y0: m.y,
          x1: m.x + MIRROR_SIZE,
          y1: m.y + MIRROR_SIZE,
        });
        if (t < best) {
          best = t;
          hit = { kind: 'end' };
        }
        continue;
      }
      const across =
        dx !== 0
          ? o.y > m.y && o.y < m.y + MIRROR_SIZE
          : o.x > m.x && o.x < m.x + MIRROR_SIZE;
      if (!across) continue;
      const t = dx !== 0 ? (cx - o.x) * dx : (cy - o.y) * dy;
      if (t > EPS && t < best) {
        best = t;
        hit = { kind: 'mirror', mirror: m };
      }
    }
    for (const p of prisms) {
      const t = rayPoint(o, dx, dy, p, PRISM_BEAM_RADIUS);
      if (t < best) {
        best = t;
        hit = { kind: 'prism', prism: p };
      }
    }
    for (const r of receivers) {
      const t = rayPoint(o, dx, dy, r, RECEIVER_RADIUS);
      if (t < best) {
        best = t;
        hit = { kind: 'receiver', receiver: r };
      }
    }
    const end = { x: o.x + dx * best, y: o.y + dy * best };
    path.push(end);
    if (hit.kind === 'prism') {
      const p = hit.prism;
      const c = { x: p.x, y: p.y };
      if (end.x !== c.x || end.y !== c.y) path.push(c);
      // A prism already on the path ends it (no loops).
      if (passed.includes(p.id)) break;
      passed.push(p.id);
      const out = angleDir(angles[p.id] ?? p.angle);
      // Pointed straight back along the beam, it folds.
      if (out.dx === -dx && out.dy === -dy) break;
      dx = out.dx;
      dy = out.dy;
      o = c;
      continue;
    }
    if (hit.kind === 'mirror') {
      const m = hit.mirror;
      const c = { x: m.x + MIRROR_SIZE / 2, y: m.y + MIRROR_SIZE / 2 };
      if (end.x !== c.x || end.y !== c.y) path.push(c);
      const turned = reflectDir(dx, dy, m.angle);
      dx = turned.vx;
      dy = turned.vy;
      o = c;
      continue;
    }
    if (hit.kind === 'receiver' && receiverTakes(hit.receiver, dx, dy)) {
      lit.push(hit.receiver.id);
    }
    break;
  }
  return { path, lit, prisms: passed };
};

/** Whether a segment crosses an open box (any direction, zero length too). */
const segmentInBox = (p: Point, q: Point, b: Box): boolean => {
  let lo = 0;
  let hi = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  if (dx === 0) {
    if (p.x <= b.x0 || p.x >= b.x1) return false;
  } else {
    const a = (b.x0 - p.x) / dx;
    const c = (b.x1 - p.x) / dx;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  }
  if (dy === 0) {
    if (p.y <= b.y0 || p.y >= b.y1) return false;
  } else {
    const a = (b.y0 - p.y) / dy;
    const c = (b.y1 - p.y) / dy;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  }
  return lo < hi;
};

/**
 * Whether an actor's box touches a beam path (the plain-laser margins: a
 * beam 3 px either side across x, 2 px across y).
 */
export const beamTouches = (
  a: { x: number; y: number },
  path: readonly Point[]
): boolean => {
  const b = {
    x0: a.x - 3,
    y0: a.y - 2,
    x1: a.x + ACTOR_W + 3,
    y1: a.y + ACTOR_H + 2,
  };
  for (let i = 1; i < path.length; i += 1) {
    if (segmentInBox(path[i - 1]!, path[i]!, b)) return true;
  }
  return false;
};

export type RayLaserContext = {
  shortTicks: number;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/**
 * Traces every ray laser through the prisms (after this tick's arrow and
 * chain turns), then, for each live one: the first echo touching it
 * shatters and shorts the whole beam; you touching it fail the run.
 * Receivers lit by a live beam publish their switch and targets.
 */
export const stepRayLasers = (
  state: SimulationState,
  solid: readonly PlatformDef[],
  worldW: number,
  worldH: number,
  ctx: RayLaserContext
): void => {
  const w = state.prisms;
  if (!w) return;
  const { level } = state;
  const stone = beamStoppers(solid);
  const litNow: Record<string, boolean> = {};
  for (const ls of level.lasers) {
    if (!ls.ray) continue;
    const trace = traceRay(level, ls.ray, w.angles, stone, worldW, worldH);
    w.beams[ls.id] = trace.path;
    if (!state.activeLasers[ls.id]) continue;
    const ghost = state.ghosts.find(
      (g) => g.alive && beamTouches(g, trace.path)
    );
    if (ghost) {
      ctx.endClone(ghost, 'shattered');
      // An Aegis took it: the echo walks on through a live beam, as you did.
      if (!ghost.alive) {
        state.laserShorts[ls.id] = ctx.shortTicks;
        state.activeLasers[ls.id] = false;
        state.events.push(`clone-shorted:${ghost.ghostIndex}:${ls.id}`);
        continue;
      }
    }
    if (state.player.alive && beamTouches(state.player, trace.path)) {
      ctx.failRun('laser', 'Vaporized by Security Laser!');
      if (state.status !== 'running') return;
    }
    for (const id of trace.lit) litNow[id] = true;
  }
  const receivers = level.receivers ?? [];
  const targets = new Map<string, boolean>();
  for (const r of receivers) {
    const now = Boolean(litNow[r.id]);
    if (now !== Boolean(w.lit[r.id])) {
      state.events.push(`${now ? 'receiver-lit' : 'receiver-out'}:${r.id}`);
    }
    w.lit[r.id] = now;
    state.activeSwitches[r.id] = now;
    for (const t of r.targets ?? []) {
      targets.set(t, (targets.get(t) ?? true) && now);
    }
  }
  for (const [t, on] of targets) state.activeSwitches[t] = on;
};
