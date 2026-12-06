import { turnCos, turnSin } from './fields';
import {
  crateRope,
  levelHeight,
  levelWidth,
  type LevelDef,
  type PlatformDef,
  type Point,
  type TargetDef,
} from './levels';
import type {
  ActorState,
  ArrowKind,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';
import { targetEncased } from './ice';
import { cutGoldFragmentRope, cutKeyRope } from './vault';

/**
 * Bolt turrets (`plans/mechanics/enemies.md` §6, stage 107). A brass
 * crossbow on a swivel tracks the nearest body it can see within its range,
 * holds its aim a second, fires a bolt and reloads. A Stun Arrow on its
 * housing darkens it 2.5 s (it droops). Its tail ring, opposite the muzzle,
 * takes a chain hook; tied off, the turret locks along the line from the
 * knot through its pivot and fires down that line every 2.5 s, forever.
 *
 * Every rule here is a pure function of the run's state (+ − × ÷ and
 * Math.sqrt only), and treats you and your echoes alike, so a recording
 * replays exactly. See `TURRET_API.md` (scratchpad) for the contract.
 */

export type TurretMount = 'wall' | 'pedestal' | 'ceiling';

export type TurretDef = {
  id: string;
  /** The pivot (lens centre). */
  x: number;
  y: number;
  mount: TurretMount;
  /** Wall: the way the wall faces (default -1, left). Also the rest aim. */
  face?: 1 | -1;
  /** Sight range (px, default 400). */
  range?: number;
  /** Ticks its aim must hold on one body before it fires (default 60). */
  lockTicks?: number;
  /** Ticks after a shot before it locks again (default 90). */
  reloadTicks?: number;
  /** Bolt speed (px/s, default 520). */
  boltSpeed?: number;
  /** A tracked bolt steers toward its mark this much a tick (default 8°). */
  boltTurnDeg?: number;
  /** Its tail ring takes a chain (default true). */
  ring?: boolean;
  /**
   * A tail ring fixed on its bracket (daily-024): it stays at this point
   * whatever the aim, stunned too. Default: it rides opposite the muzzle.
   */
  tailRing?: Point;
  /** Tied, it locks at any angle: no mount clamp (daily-024). */
  freeSwivel?: boolean;
};

export const TURRET_RANGE = 400;
export const TURRET_LOCK_TICKS = 60;
export const TURRET_RELOAD_TICKS = 90;
export const TURRET_BOLT_SPEED = 520;
export const TURRET_BOLT_TURN_DEG = 8;
/** A Stun Arrow darkens it this long (2.5 s)… */
export const TURRET_STUN_TICKS = 150;
/** …half as long within 2 s of its last wake; a third is shrugged off. */
export const TURRET_STUN_CHAIN_WINDOW = 120;
/** Tied off, its first shot comes this long after the tie… */
export const TURRET_TIED_FIRST_TICKS = 150;
/** …and one every this long after that. */
export const TURRET_TIED_PERIOD_TICKS = 150;
/** The tail ring sits this far behind the pivot. */
export const TURRET_RING_OFFSET = 16;
/** Bolts leave the muzzle this far ahead of the pivot. */
export const TURRET_MUZZLE = 22;
/** A wall mount tracks within ±60° of its face (cos 60°). */
const WALL_ARC_COS = 0.5;
const SIN_60 = 0.8660254037844386;
/** A bolt lodging this close to a lodged bolt replaces it. */
const LODGE_REPLACE = 8;
/** Stuck bolts are one-way steps this wide (as arrows: `ARROW_STEP_WIDTH`). */
const STEP_WIDTH = 40;
/** A lodged bolt stays this long unless its panel says otherwise. */
const LODGE_TICKS = 300;
/** A bolt gives up after this long in the air (6 s). */
const BOLT_MAX_AGE = 360;
const TARGET_HALF = 20;
const ROPE_HALF = 5;
/** A bolt's half thickness: it hits a body this close to its path. */
const BOLT_HALF = 4;
const ACTOR_W = 28;
const ACTOR_H = 38;
const HAND_Y = 19;

export type TurretUnit = {
  /** Unit aim (where the muzzle points). */
  ax: number;
  ay: number;
  /** Who it tracks: -1 you, i echo i, null nobody. */
  target: number | null;
  /** Ticks its aim has held on `target` (since its reload). */
  lock: number;
  /** Ticks left reloading. */
  reload: number;
  /** Ticks left stunned (dark, drooping). */
  stun: number;
  /** When it last woke, and how many stuns chained on that wake. */
  wokeAt: number;
  stunChain: number;
  /** Tied off by this chain: the aim is fixed; `clock` counts its ticks. */
  locked: { chainId: number; clock: number } | null;
};

export type TurretBolt = {
  id: number;
  turretId: string;
  x: number;
  y: number;
  /** px per tick. */
  vx: number;
  vy: number;
  /** The body it was fired at (-1 you, i echo i), or null (tied). */
  mark: number | null;
  age: number;
};

export type TurretWorldState = {
  units: Record<string, TurretUnit>;
  bolts: TurretBolt[];
  nextBoltId: number;
  /** The tick a bolt last lit each bullseye (`gateSeals.ts` `by: 'bolt'`). */
  boltLit?: Record<string, number>;
};

type Box = { x: number; y: number; w: number; h: number };

export type TurretContext = {
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
};

const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** A turret's numbers with the defaults filled in. */
export const turretDefaults = (def: TurretDef) => ({
  range: def.range ?? TURRET_RANGE,
  lockTicks: def.lockTicks ?? TURRET_LOCK_TICKS,
  reloadTicks: def.reloadTicks ?? TURRET_RELOAD_TICKS,
  boltSpeed: def.boltSpeed ?? TURRET_BOLT_SPEED,
  boltTurnDeg: def.boltTurnDeg ?? TURRET_BOLT_TURN_DEG,
  face: def.face ?? -1,
  ring: def.ring !== false,
});

/** Its solid metal housing. */
export const turretHousing = (def: TurretDef): Box => {
  if (def.mount === 'wall') {
    return { x: def.x - 17, y: def.y - 22, w: 35, h: 44 };
  }
  if (def.mount === 'ceiling') {
    return { x: def.x - 20, y: def.y - 16, w: 40, h: 32 };
  }
  return { x: def.x - 20, y: def.y - 32, w: 40, h: 64 };
};

export const turretPlatformId = (id: string): string => `turret-${id}`;

/** Every housing, solid like metal (`dynamicPlatforms`). */
export const turretPlatforms = (level: LevelDef): PlatformDef[] =>
  (level.turrets ?? []).map((def) => {
    const b = turretHousing(def);
    return {
      id: turretPlatformId(def.id),
      x: b.x,
      y: b.y,
      width: b.w,
      height: b.h,
      style: 'stone',
      material: 'metal',
    };
  });

/** Where it points with nobody in sight (its first aim). */
const restAim = (def: TurretDef): Point =>
  def.mount === 'ceiling' ? { x: 0, y: 1 } : { x: def.face ?? -1, y: 0 };

/** Stunned, the swivel goes slack and the muzzle droops. */
const droopAim = (def: TurretDef): Point =>
  def.mount === 'wall'
    ? { x: 0.5 * (def.face ?? -1), y: SIN_60 }
    : { x: 0, y: 1 };

export const createTurretState = (level: LevelDef): TurretWorldState | null => {
  if (!level.turrets?.length) return null;
  const units: Record<string, TurretUnit> = {};
  for (const def of level.turrets) {
    const a = restAim(def);
    units[def.id] = {
      ax: a.x,
      ay: a.y,
      target: null,
      lock: 0,
      reload: 0,
      stun: 0,
      wokeAt: -100000,
      stunChain: 0,
      locked: null,
    };
  }
  return { units, bolts: [], nextBoltId: 1 };
};

const turretDef = (state: SimulationState, id: string): TurretDef | null =>
  (state.level.turrets ?? []).find((t) => t.id === id) ?? null;

/** Where the muzzle points now (drooping while stunned, unless tied). */
export const turretAim = (state: SimulationState, id: string): Point => {
  const def = turretDef(state, id);
  const u = state.turrets?.units[id];
  if (!def || !u) return { x: -1, y: 0 };
  if (u.stun > 0 && !u.locked) return droopAim(def);
  return { x: u.ax, y: u.ay };
};

/** The tail ring: opposite the muzzle. */
export const turretRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const def = turretDef(state, id);
  if (!def || !turretDefaults(def).ring) return null;
  if (def.tailRing) return { x: def.tailRing.x, y: def.tailRing.y };
  const a = turretAim(state, id);
  return {
    x: def.x - a.x * TURRET_RING_OFFSET,
    y: def.y - a.y * TURRET_RING_OFFSET,
  };
};

/** Every tail ring a hook can bite (`chain.ts`). */
export const turretRings = (
  state: SimulationState
): Array<{ id: string; x: number; y: number }> => {
  if (!state.turrets) return [];
  const out: Array<{ id: string; x: number; y: number }> = [];
  for (const def of state.level.turrets ?? []) {
    const r = turretRingPoint(state, def.id);
    if (r) out.push({ id: def.id, x: r.x, y: r.y });
  }
  return out;
};

/** Where its bolts leave from. */
export const turretMuzzle = (state: SimulationState, id: string): Point => {
  const def = turretDef(state, id);
  const a = turretAim(state, id);
  return def
    ? { x: def.x + a.x * TURRET_MUZZLE, y: def.y + a.y * TURRET_MUZZLE }
    : { x: 0, y: 0 };
};

const actorAt = (state: SimulationState, who: number): ActorState | null =>
  who < 0 ? state.player : (state.ghosts[who] ?? null);

/** A body a turret can track: alive and not stone (stall). */
const trackable = (a: ActorState | null): a is ActorState =>
  a !== null && a.alive && a.strain !== 'stall';

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + HAND_Y,
});

/**
 * Entry t ∈ [0, 1] of the segment p0 → p0 + d into the open box, or
 * Infinity. A segment that starts inside never enters it.
 */
const enterBox = (
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  b: Box
): number => {
  if (x0 > b.x && x0 < b.x + b.w && y0 > b.y && y0 < b.y + b.h) {
    return Infinity;
  }
  let t0 = 0;
  let t1 = 1;
  if (dx === 0) {
    if (x0 <= b.x || x0 >= b.x + b.w) return Infinity;
  } else {
    let a = (b.x - x0) / dx;
    let c = (b.x + b.w - x0) / dx;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
  }
  if (dy === 0) {
    if (y0 <= b.y || y0 >= b.y + b.h) return Infinity;
  } else {
    let a = (b.y - y0) / dy;
    let c = (b.y + b.h - y0) / dy;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
  }
  return t0 < t1 ? t0 : Infinity;
};

/** Whether the segment enters the box through a side (not top or bottom). */
const entersSide = (
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  b: Box
): boolean => {
  if (dx === 0) return false;
  if (dy === 0) return true;
  const tx = Math.min((b.x - x0) / dx, (b.x + b.w - x0) / dx);
  const ty = Math.min((b.y - y0) / dy, (b.y + b.h - y0) / dy);
  return tx >= ty;
};

const platBox = (p: PlatformDef): Box => ({
  x: p.x,
  y: p.y,
  w: p.width,
  h: p.height,
});

/** Stone a turret can't see through (wood panels, ledges and glass it can). */
const opaque = (p: PlatformDef, ownId: string): boolean =>
  p.style !== 'ledge' &&
  p.style !== 'glass' &&
  !p.solidFor &&
  p.solid !== false &&
  p.skin !== 'glass-case' &&
  p.id !== ownId;

/** Stone a bolt snaps on (it ignores what it left from). */
const boltStops = (p: PlatformDef): boolean =>
  p.style !== 'ledge' && !p.solidFor && p.solid !== false;

const statueBoxes = (state: SimulationState): Box[] =>
  state.ghosts
    .filter((g) => !g.alive && g.fate === 'petrified')
    .map((g) => ({ x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H }));

/** Whether nothing opaque lies between the pivot and a point. */
const clearSight = (
  state: SimulationState,
  def: TurretDef,
  to: Point,
  platforms: readonly PlatformDef[]
): boolean => {
  const own = turretPlatformId(def.id);
  const dx = to.x - def.x;
  const dy = to.y - def.y;
  for (const p of platforms) {
    if (!opaque(p, own)) continue;
    if (enterBox(def.x, def.y, dx, dy, platBox(p)) !== Infinity) return false;
  }
  for (const c of state.crates) {
    const b = { x: c.x, y: c.y, w: c.size, h: c.size };
    if (enterBox(def.x, def.y, dx, dy, b) !== Infinity) return false;
  }
  for (const b of statueBoxes(state)) {
    if (enterBox(def.x, def.y, dx, dy, b) !== Infinity) return false;
  }
  return true;
};

/** Whether a point lies in the turret's arc (wall ±60°, ceiling below). */
const inArc = (def: TurretDef, dx: number, dy: number, d: number): boolean => {
  if (def.mount === 'pedestal') return true;
  if (def.mount === 'ceiling') return dy >= 0;
  return dx * (def.face ?? -1) >= WALL_ARC_COS * d;
};

/** Whether a turret can see this body now (range, arc, line of sight). */
export const turretSees = (
  state: SimulationState,
  def: TurretDef,
  a: ActorState,
  platforms: readonly PlatformDef[]
): boolean => {
  if (!trackable(a)) return false;
  const c = centre(a);
  const dx = c.x - def.x;
  const dy = c.y - def.y;
  const d = len(dx, dy);
  if (d > turretDefaults(def).range || !inArc(def, dx, dy, d)) return false;
  return clearSight(state, def, c, platforms);
};

/** The nearest body it sees: echoes first by index, then you (ties). */
const pickTarget = (
  state: SimulationState,
  def: TurretDef,
  platforms: readonly PlatformDef[]
): number | null => {
  let best: number | null = null;
  let bestD = Infinity;
  const order = [...state.ghosts.map((_, i) => i), -1];
  for (const who of order) {
    const a = actorAt(state, who);
    if (!a || !turretSees(state, def, a, platforms)) continue;
    const c = centre(a);
    const d = (c.x - def.x) * (c.x - def.x) + (c.y - def.y) * (c.y - def.y);
    if (d < bestD) {
      bestD = d;
      best = who;
    }
  }
  return best;
};

/** Clamps a tied aim to what the mount allows. */
const clampAim = (def: TurretDef, a: Point): Point => {
  if (def.mount === 'pedestal' || def.freeSwivel) return a;
  if (def.mount === 'ceiling') {
    if (a.y >= 0) return a;
    return { x: a.x >= 0 ? 1 : -1, y: 0 };
  }
  const f = def.face ?? -1;
  if (a.x * f >= WALL_ARC_COS) return a;
  return { x: 0.5 * f, y: a.y < 0 ? -SIN_60 : SIN_60 };
};

const fireBolt = (
  state: SimulationState,
  w: TurretWorldState,
  def: TurretDef,
  u: TurretUnit,
  mark: number | null
): void => {
  const speed = turretDefaults(def).boltSpeed / 60;
  w.bolts.push({
    id: w.nextBoltId,
    turretId: def.id,
    x: def.x + u.ax * TURRET_MUZZLE,
    y: def.y + u.ay * TURRET_MUZZLE,
    vx: u.ax * speed,
    vy: u.ay * speed,
    mark,
    age: 0,
  });
  w.nextBoltId += 1;
  state.events.push(`turret-fired:${def.id}`);
};

/** The tied chain holding a turret's tail ring, if any. */
const tiedChain = (state: SimulationState, id: string) =>
  (state.chain?.chains ?? []).find(
    (c) =>
      c.phase === 'tied' &&
      c.tie !== null &&
      c.target?.kind === 'turret' &&
      c.target?.id === id
  ) ?? null;

/** Ties lock a turret; untied it's free again. */
const stepLock = (
  state: SimulationState,
  def: TurretDef,
  u: TurretUnit
): void => {
  const c = tiedChain(state, def.id);
  if (u.locked && (!c || c.id !== u.locked.chainId)) {
    u.locked = null;
    u.target = null;
    u.lock = 0;
    state.events.push(`turret-freed:${def.id}`);
  }
  if (!c || u.locked || !c.tie) return;
  const dx = def.x - c.tie.x;
  const dy = def.y - c.tie.y;
  const d = len(dx, dy);
  const a = clampAim(
    def,
    d > 0 ? { x: dx / d, y: dy / d } : turretAim(state, def.id)
  );
  u.ax = a.x;
  u.ay = a.y;
  // Its turn this tick counts the tie's own tick as 0.
  u.locked = { chainId: c.id, clock: -1 };
  u.target = null;
  u.lock = 0;
  // The tail swings round to the chain: it never strains the knot.
  const r = turretRingPoint(state, def.id);
  if (r) c.length = Math.max(c.length, len(r.x - c.tie.x, r.y - c.tie.y));
  state.events.push(`turret-locked:${def.id}`);
};

/** One turret's turn: wake, lock, track, fire. */
const stepUnit = (
  state: SimulationState,
  w: TurretWorldState,
  def: TurretDef,
  platforms: readonly PlatformDef[]
): void => {
  const u = w.units[def.id];
  if (!u) return;
  stepLock(state, def, u);
  if (u.stun > 0) {
    u.stun -= 1;
    if (u.stun > 0) return;
    u.wokeAt = state.tick;
    state.events.push(`turret-woke:${def.id}`);
  }
  if (u.locked) {
    u.locked.clock += 1;
    const k = u.locked.clock - TURRET_TIED_FIRST_TICKS;
    if (k >= 0 && k % TURRET_TIED_PERIOD_TICKS === 0) {
      fireBolt(state, w, def, u, null);
    }
    return;
  }
  const n = turretDefaults(def);
  const who = pickTarget(state, def, platforms);
  if (who === null) {
    u.target = null;
    u.lock = 0;
    if (u.reload > 0) u.reload -= 1;
    return;
  }
  const mark = actorAt(state, who);
  if (!mark) return;
  const c = centre(mark);
  const dx = c.x - def.x;
  const dy = c.y - def.y;
  const d = len(dx, dy);
  if (d > 0) {
    u.ax = dx / d;
    u.ay = dy / d;
  }
  if (who !== u.target) {
    u.target = who;
    u.lock = 0;
    state.events.push(`turret-aim:${def.id}:${who}`);
  }
  if (u.reload > 0) {
    u.reload -= 1;
    return;
  }
  u.lock += 1;
  if (u.lock >= n.lockTicks) {
    fireBolt(state, w, def, u, who);
    u.lock = 0;
    u.reload = n.reloadTicks;
  }
};

/** A tracked bolt turns toward its mark, up to its turn rate. */
const steer = (
  state: SimulationState,
  b: TurretBolt,
  def: TurretDef | null
) => {
  if (b.mark === null || !def) return;
  const turn = turretDefaults(def).boltTurnDeg;
  const a = actorAt(state, b.mark);
  if (turn <= 0 || !trackable(a)) {
    b.mark = null;
    return;
  }
  const c = centre(a);
  const speed = len(b.vx, b.vy);
  if (speed <= 0) return;
  const vx = b.vx / speed;
  const vy = b.vy / speed;
  const tx = c.x - b.x;
  const ty = c.y - b.y;
  const td = len(tx, ty);
  if (td <= 0) return;
  const ux = tx / td;
  const uy = ty / td;
  const dot = vx * ux + vy * uy;
  // Past it (it's behind the bolt): fly on straight.
  if (dot <= 0) {
    b.mark = null;
    return;
  }
  const cosT = turnCos(turn / 360);
  let nx = ux;
  let ny = uy;
  if (dot < cosT) {
    const px = ux - dot * vx;
    const py = uy - dot * vy;
    const pd = len(px, py);
    if (pd <= 0) return;
    const sinT = turnSin(turn / 360);
    nx = vx * cosT + (px / pd) * sinT;
    ny = vy * cosT + (py / pd) * sinT;
  }
  b.vx = nx * speed;
  b.vy = ny * speed;
};

/** A faced bullseye takes only a bolt flying into its face. */
const takesBolt = (t: TargetDef, vx: number, vy: number): boolean => {
  if (t.facing === 'left') return vx > 0 && Math.abs(vy) < vx;
  if (t.facing === 'right') return vx < 0 && Math.abs(vy) < -vx;
  if (t.facing === 'down') return vy < 0 && Math.abs(vx) < -vy;
  if (t.facing === 'up') return vy > 0 && Math.abs(vx) < vy;
  return true;
};

type BoltHit =
  | { kind: 'snap' }
  | { kind: 'runner' }
  | { kind: 'echo'; ghost: ActorState }
  | { kind: 'panel'; panelId: string; box: Box; side: boolean; stuck?: number }
  | { kind: 'target'; target: TargetDef };

/** Cuts the ropes a bolt crosses on its way (sampled every 4 px). */
const cutRopes = (
  state: SimulationState,
  x0: number,
  y0: number,
  dx: number,
  dy: number
): void => {
  const n = Math.max(1, Math.ceil(len(dx, dy) / 4));
  for (let i = 1; i <= n; i += 1) {
    const x = x0 + (dx * i) / n;
    const y = y0 + (dy * i) / n;
    for (const crate of state.crates) {
      if (!crate.hung) continue;
      const cd = state.level.crates.find((c) => c.id === crate.id);
      const rope = cd ? crateRope(cd, crate) : null;
      if (!rope) continue;
      for (let k = 1; k < rope.length; k += 1) {
        if (nearSegment(x, y, rope[k - 1]!, rope[k]!, ROPE_HALF)) {
          crate.hung = false;
          state.events.push(`crate-cut:${crate.id}`);
          break;
        }
      }
    }
    cutKeyRope(state, x, y);
    cutGoldFragmentRope(state, x, y);
    cutDrawbridgeRopes(state, x, y);
  }
};

/** `simulation.ts` DRAWBRIDGE_FALL_TICKS / DRAWBRIDGE_THICKNESS (no cycle). */
const DRAWBRIDGE_FALL = 72;
const DRAWBRIDGE_DECK = 22;

/** A bolt through a standing drawbridge's rope cuts it, as an arrow does. */
const cutDrawbridgeRopes = (
  state: SimulationState,
  x: number,
  y: number
): void => {
  for (const db of state.level.drawbridges ?? []) {
    const bridge = state.drawbridges[db.id];
    if (bridge?.phase !== 'up') continue;
    const top = { x: db.hingeX, y: db.y + DRAWBRIDGE_DECK / 2 - db.length };
    if (!nearSegment(x, y, top, db.anchor, ROPE_HALF)) continue;
    bridge.phase = 'falling';
    bridge.ticks = DRAWBRIDGE_FALL;
    state.events.push(`rope-cut:${db.id}`);
  }
};

const nearSegment = (x: number, y: number, a: Point, b: Point, r: number) => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  let f = l2 > 0 ? ((x - a.x) * vx + (y - a.y) * vy) / l2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - x;
  const dy = a.y + vy * f - y;
  return dx * dx + dy * dy <= r * r;
};

/** Bolts steer, fly, and stop at the first thing they meet. */
const stepBolts = (
  state: SimulationState,
  w: TurretWorldState,
  platforms: readonly PlatformDef[],
  ctx: TurretContext
): void => {
  const { level } = state;
  const worldW = levelWidth(level);
  const worldH = levelHeight(level);
  const kept: TurretBolt[] = [];
  for (const b of w.bolts) {
    if (state.status !== 'running') return;
    b.age += 1;
    steer(state, b, turretDef(state, b.turretId));
    const x0 = b.x;
    const y0 = b.y;
    const dx = b.vx;
    const dy = b.vy;
    const near: { t: number; hit: BoltHit | null } = { t: Infinity, hit: null };
    const consider = (t: number, h: BoltHit): void => {
      if (t < near.t) {
        near.t = t;
        near.hit = h;
      }
    };
    for (const p of platforms) {
      if (!boltStops(p)) continue;
      consider(enterBox(x0, y0, dx, dy, platBox(p)), { kind: 'snap' });
    }
    for (const c of state.crates) {
      const box = { x: c.x, y: c.y, w: c.size, h: c.size };
      consider(enterBox(x0, y0, dx, dy, box), { kind: 'snap' });
    }
    for (const box of statueBoxes(state)) {
      consider(enterBox(x0, y0, dx, dy, box), { kind: 'snap' });
    }
    for (const pn of level.panels ?? []) {
      const box = { x: pn.x, y: pn.y, w: pn.width, h: pn.height };
      const t = enterBox(x0, y0, dx, dy, box);
      if (t === Infinity) continue;
      consider(t, {
        kind: 'panel',
        panelId: pn.id,
        box,
        side: entersSide(x0, y0, dx, dy, box),
        ...(pn.stuckTicks !== undefined ? { stuck: pn.stuckTicks } : {}),
      });
    }
    for (const t of level.targets ?? []) {
      // A bullseye frozen in ice: the bolt meets the block (`ice.ts`).
      if (targetEncased(state, t.id)) continue;
      const box = {
        x: t.x - TARGET_HALF,
        y: t.y - TARGET_HALF,
        w: TARGET_HALF * 2,
        h: TARGET_HALF * 2,
      };
      const at = enterBox(x0, y0, dx, dy, box);
      if (at === Infinity) continue;
      consider(
        at,
        takesBolt(t, dx, dy) ? { kind: 'target', target: t } : { kind: 'snap' }
      );
    }
    // A bolt is heavy: it hits a body it grazes (BOLT_HALF), and one it is
    // already inside (pressed to the muzzle).
    const bodyT = (a: ActorState): number => {
      const box = {
        x: a.x - BOLT_HALF,
        y: a.y - BOLT_HALF,
        w: ACTOR_W + BOLT_HALF * 2,
        h: ACTOR_H + BOLT_HALF * 2,
      };
      const inside =
        x0 > box.x && x0 < box.x + box.w && y0 > box.y && y0 < box.y + box.h;
      return inside ? 0 : enterBox(x0, y0, dx, dy, box);
    };
    if (state.player.alive) {
      consider(bodyT(state.player), { kind: 'runner' });
    }
    for (const g of state.ghosts) {
      if (!g.alive || g.strain === 'stall') continue;
      consider(bodyT(g), { kind: 'echo', ghost: g });
    }
    const best = near.t;
    const reach = Math.min(1, best);
    cutRopes(state, x0, y0, dx * reach, dy * reach);
    const found = near.hit;
    if (!found) {
      b.x = x0 + dx;
      b.y = y0 + dy;
      const inside =
        b.x > -40 && b.x < worldW + 40 && b.y > -40 && b.y < worldH + 40;
      if (inside && b.age < BOLT_MAX_AGE) kept.push(b);
      continue;
    }
    const hx = x0 + dx * best;
    const hy = y0 + dy * best;
    const at = `${Math.round(hx)}:${Math.round(hy)}`;
    switch (found.kind) {
      case 'runner': {
        state.events.push(`bolt-hit:${at}`);
        ctx.failRun('bolt', 'Shot by a bolt turret!');
        if (state.status !== 'running') return;
        // An Aegis took it: the bolt breaks on you.
        state.events.push(`bolt-snap:${at}`);
        break;
      }
      case 'echo': {
        ctx.endClone(found.ghost, 'shot');
        state.events.push(
          found.ghost.alive
            ? `bolt-snap:${at}`
            : `clone-shot:${found.ghost.ghostIndex}:${b.turretId}`
        );
        break;
      }
      case 'target': {
        const t = found.target;
        state.targetsLit[t.id] = t.latch ? LATCHED : t.ticks;
        (w.boltLit ??= {})[t.id] = state.tick;
        state.events.push(`target-lit:${t.id}`);
        break;
      }
      case 'panel': {
        if (!found.side) {
          state.events.push(`bolt-snap:${at}`);
          break;
        }
        lodgeBolt(state, found, dx > 0 ? 1 : -1, hy);
        break;
      }
      default:
        state.events.push(`bolt-snap:${at}`);
    }
  }
  w.bolts = kept;
};

/** `simulation.ts` `LATCHED_TICKS`: a latched bullseye never goes out. */
const LATCHED = 1_000_000_000;

/** A bolt through a panel's side sticks out of it as a one-way step. */
const lodgeBolt = (
  state: SimulationState,
  hit: { panelId: string; box: Box; stuck?: number },
  dir: 1 | -1,
  y: number
): void => {
  const x = dir > 0 ? hit.box.x - STEP_WIDTH : hit.box.x + hit.box.w;
  // A bolt hitting a lodged bolt replaces it.
  state.stuckArrows = state.stuckArrows.filter(
    (s) =>
      s.kind !== undefined ||
      s.panelId !== hit.panelId ||
      s.dir !== dir ||
      Math.abs(s.y - y) > LODGE_REPLACE
  );
  const id = state.nextArrowId;
  state.nextArrowId += 1;
  state.stuckArrows.push({
    id,
    panelId: hit.panelId,
    x,
    y,
    dir,
    ticksLeft: hit.stuck ?? LODGE_TICKS,
  });
  state.events.push(
    `bolt-lodged:${hit.panelId}:${Math.round(x)}:${Math.round(y)}`
  );
};

/**
 * Turrets wake, lock to tied chains, track the nearest body they see and
 * fire; then every bolt flies (`simulation.ts`, after the arrows).
 */
export const stepTurrets = (
  state: SimulationState,
  platforms: readonly PlatformDef[],
  ctx: TurretContext
): void => {
  const w = state.turrets;
  if (!w) return;
  for (const def of state.level.turrets ?? [])
    stepUnit(state, w, def, platforms);
  stepBolts(state, w, platforms, ctx);
};

/**
 * A Stun Arrow at (x, y) inside an awake turret's housing stuns it (true:
 * the arrow is spent and dropped). Any other arrow, or one on a stunned or
 * wary turret, is left to snap on the metal (false).
 */
export const turretShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  drop: (kind: ArrowKind, x: number, y: number) => void
): boolean => {
  const w = state.turrets;
  if (!w || shot.kind !== 'stun') return false;
  for (const def of state.level.turrets ?? []) {
    const b = turretHousing(def);
    if (x <= b.x || x >= b.x + b.w || y <= b.y || y >= b.y + b.h) continue;
    const u = w.units[def.id];
    if (!u || u.stun > 0) return false;
    u.stunChain =
      state.tick - u.wokeAt <= TURRET_STUN_CHAIN_WINDOW ? u.stunChain + 1 : 0;
    if (u.stunChain >= 2) {
      state.events.push(`turret-wary:${def.id}`);
      return false;
    }
    const ticks = u.stunChain === 1 ? TURRET_STUN_TICKS / 2 : TURRET_STUN_TICKS;
    // It wakes `ticks` after this one (its turn this tick counts one off).
    u.stun = ticks + 1;
    u.target = null;
    u.lock = 0;
    state.events.push(`turret-stunned:${def.id}`);
    drop(shot.kind, def.x, def.y);
    return true;
  }
  return false;
};

export type TurretWait = {
  id: string;
  until: 'awake' | 'stunned' | 'aiming' | 'locked' | 'fired';
  /** `aiming`: at whom (-1 you, i echo i; omitted: anyone). */
  who?: number;
};

/** Whether a turret is in the state a `waitForTurret` waypoint waits for. */
export const turretWaitDone = (
  state: SimulationState,
  wait: TurretWait
): boolean => {
  const u = state.turrets?.units[wait.id];
  if (!u) return true;
  switch (wait.until) {
    case 'awake':
      return u.stun === 0;
    case 'stunned':
      return u.stun > 0;
    case 'locked':
      return u.locked !== null;
    case 'fired':
      return state.events.includes(`turret-fired:${wait.id}`);
    case 'aiming':
      return (
        u.stun === 0 &&
        !u.locked &&
        u.target !== null &&
        (wait.who === undefined || u.target === wait.who)
      );
  }
};
