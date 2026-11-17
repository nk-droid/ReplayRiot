import type { CenserPower } from './bosses';
import {
  heldChain,
  shackleChains,
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import { turnCos, turnSin } from './fields';
import type { LevelDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 66 · The Gravebound Bishop (the Phantom Catacombs' finale). His
 * power is `censer` (`bosses.ts`); this module holds his rules, one phase
 * per segment. Spec: plans/campaign/bosses/gravebound-bishop.md and
 * stages/stage_066.md.
 * - **He blesses the still.** Every body (each echo, and you) counts the
 *   ticks it stands still: it neither moves, draws a bow nor holds a chain
 *   out (a spent, stalled or Looped-in-place echo counts). The stillest body
 *   still for at least `stillThreshold` ticks is his target (ties: the
 *   older; you are the newest). You are treated exactly like an echo, so
 *   what you see while recording one is what it gets in replay. With nobody
 *   still he swipes at the least still body (ties: the newest), and a swipe
 *   never rests.
 * - **Low Mass (P1):** he glides on the ceiling rail toward the slab nearest
 *   the stillest body, telegraphs, slams the censer there (it kills within
 *   60 px) and rests it 150 ticks in Loop smoke, its brass ring hookable.
 * - **Thurible Arc (P2):** a fixed 400 px pendulum; its bottom sweeps the
 *   floor (lethal), and at each apex it pauses 30 ticks (hookable) and pours
 *   a Loop puff.
 * - **The Fallen Bishop (P3):** upright, he walks toward the stillest body
 *   with the censer orbiting him (lethal) in a Loop annulus; within range he
 *   performs Sanctus: a slam 160 px ahead, then a rest like the Low Mass.
 * - **The pin:** a chain tied on the censer ring during its window pins him
 *   for the phase's tether (seal 1). His face turns away from the pin and
 *   takes a Stun Arrow only from the far side (the Phase Break). It glows
 *   only while his blessed one stays still, and in `bound` phases an arrow
 *   from anyone whose chain is on the censer snaps (the pinner can't shoot).
 * - **Loop smoke:** an echo whose centre stays 60 ticks in his smoke is
 *   Looped (`ctx.fracture(i, 'loop')`, F61's Loop strain). You are immune.
 * Every rule is a pure function of the phase clock and positions, so the
 * server replays a clear exactly.
 */

/** His shackle point: the brass ring on the censer's lid. */
export const BISHOP_CENSER = 'censer-ring';

const ACTOR_W = 28;
const ACTOR_H = 38;

type Box = { x: number; y: number; w: number; h: number };

type BishopPhaseCommon = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks: the pin, then the face (the Phase Break). */
  seals: number;
  /** A tied pin holds him this long, then the chain snaps. */
  tetherTicks: number;
  /** Whoever's chain is on the censer can't shoot him (their arrows snap). */
  bound: boolean;
  /** The nave's floor (top y). */
  floorY: number;
  /** Pieces (platforms, rings, posts) only in this phase. */
  layer?: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

/** P1: hanging from a trolley on the ceiling rail. */
export type LowMassPhaseDef = BishopPhaseCommon & {
  mode: 'low-mass';
  startX: number;
  /** He swings down from the vault this long before the first glide. */
  opening: number;
  /** A Low Mass every this many ticks (glide, telegraph, rest, haul, hang). */
  cycleTicks: number;
  glide: number;
  /** The rail: the trolley's span and height. */
  rail: { x0: number; x1: number; y: number };
  /** The censing slabs' centres. */
  slabs: number[];
  /** His face hanging high, and dragged down by a pin. */
  highFaceY: number;
  pinnedFaceY: number;
};

/** P2: a fixed pendulum from his hand. */
export type PendulumPhaseDef = BishopPhaseCommon & {
  mode: 'pendulum';
  /** The censer chain's pivot (his hand) and length (to the ring). */
  pivot: Point;
  length: number;
  amplitudeDeg: number;
  apexPause: number;
  /** The first apex (and when it is reached). */
  firstApex: -1 | 1;
  firstApexTick: number;
  /** Apex to apex. */
  swingTicks: number;
  /** A Loop puff at each apex pause. */
  puff: { radius: number; ttl: number };
  /** The censer kills while its ring is this low or lower. */
  floorSweepY: number;
  /** His face, unpinned and pinned (by the apex the pin holds). */
  face: Point;
  pinnedFace: { west: Point; east: Point };
};

/** P3: upright on the nave floor. */
export type WalkerPhaseDef = BishopPhaseCommon & {
  mode: 'walker';
  startX: number;
  opening: number;
  walkPxPerTick: number;
  /** The censer circles him (side view: x = his x + r·cos) this high. */
  orbit: { radius: number; height: number; periodTicks: number };
  /** Loop smoke in the orbit's band; it fades this long after the orbit stops. */
  annulus: { inner: number; outer: number; h: number; fadeTicks: number };
  /** He performs Sanctus this close to his target; the slam lands ahead. */
  sanctusRange: number;
  slamAhead: number;
  /** His face, this far above his feet. */
  faceUp: number;
};

export type BishopPhaseDef =
  LowMassPhaseDef | PendulumPhaseDef | WalkerPhaseDef;

export type BishopMode =
  | 'opening'
  | 'glide'
  | 'telegraph'
  | 'rest'
  | 'haul'
  | 'hang'
  | 'swing'
  | 'walk';

/** A cloud of Loop smoke (a circle), live on [from, until) of the phase clock. */
export type SmokeZone = {
  x: number;
  y: number;
  r: number;
  from: number;
  until: number;
};

export type BishopState = {
  phase: number;
  /** Ticks this phase. */
  clock: number;
  mode: BishopMode;
  modeAt: number;
  /** The trolley (P1) or his feet (P3); P2 hangs at its pivot. */
  x: number;
  /** Where the censer lands (telegraph, slam, rest). */
  aimX: number;
  /** This slam is a swipe (no rest). */
  swipe: boolean;
  /** His target body: an echo's index or -1 (you); -2 nobody. */
  target: number;
  /** P1: the next glide's clock. */
  cycleAt: number;
  /** P3: which way he faces (toward his target). */
  dir: -1 | 1;
  /** Each echo's stillness counter, and whether it stirred this tick. */
  still: number[];
  stirred: boolean[];
  lastX: number[];
  lastY: number[];
  /** Yours, by the same rule: you can be blessed too. */
  runnerStill: number;
  runnerStirred: boolean;
  runnerLast: Point;
  /** P2: the pendulum's clock (it stops while pinned). */
  pend: number;
  /** P3: the orbit's clock, and when it last stopped (the annulus fades). */
  orbit: number;
  orbitStopAt: number;
  /** The censer ring this tick. */
  censer: Point;
  /** The ring takes a hook (published to the chain this tick). */
  hookable: boolean;
  pinned: boolean;
  pinOwner: number;
  pinAt: number;
  /** Which side of the censer the pin is on (his face turns the other way). */
  pinSide: -1 | 1;
  /** P2: the apex the pin holds (-1 west, 1 east). */
  pinApex: -1 | 1;
  /** A wasted pin leaves the face armoured (white rim) until this clock. */
  rimUntil: number;
  smoke: SmokeZone[];
  /** Each echo's smoke ring, and what an echo of your run would feel. */
  exposure: number[];
  runnerExposure: number;
  sealsBroken: number;
  hitAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

export type BishopContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  /** Corrupts echo `idx` (F61's strains: `fractureClone`). Smoke uses 'loop'. */
  fracture: (idx: number, strain: Exclude<Strain, 'none'>) => void;
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's censer power, if the Gravebound Bishop runs it. */
export const bishopPower = (level: LevelDef): CenserPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'censer' && level.bishop?.length ? p : null;
};

export const bishopPhase = (
  level: LevelDef,
  phase: number
): BishopPhaseDef | null => level.bishop?.[phase] ?? null;

export const isFinalBishopPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.bishop?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * rings and posts (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const bishopPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.bishop;
  if (!phases || phases.length === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  const layered = new Set(phases.flatMap((p) => p.layer ?? []));
  const mine = new Set(phases[segment]?.layer ?? []);
  const keep = (item: { id: string }): boolean =>
    !layered.has(item.id) || mine.has(item.id);
  const quiver = phases[segment]?.quiver;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createBishopState = (
  level: LevelDef,
  segment: number,
  ghostCount: number
): BishopState | null => {
  const def = bishopPhase(level, segment);
  const power = bishopPower(level);
  if (!power || !def) return null;
  const spawn = level.segments?.[segment]?.spawn ?? level.spawn;
  const x = def.mode === 'pendulum' ? def.pivot.x : def.startX;
  const g: BishopState = {
    phase: segment,
    clock: 0,
    mode: def.mode === 'pendulum' ? 'swing' : 'opening',
    modeAt: 0,
    x,
    aimX: x,
    swipe: false,
    target: -2,
    cycleAt: def.mode === 'low-mass' ? def.opening : 0,
    dir: -1,
    still: Array.from({ length: ghostCount }, () => 0),
    stirred: Array.from({ length: ghostCount }, () => true),
    lastX: Array.from({ length: ghostCount }, () => spawn.x),
    lastY: Array.from({ length: ghostCount }, () => spawn.y),
    runnerStill: 0,
    runnerStirred: true,
    runnerLast: { x: spawn.x, y: spawn.y },
    pend: 0,
    orbit: 0,
    orbitStopAt: -1000,
    censer: { x, y: 0 },
    hookable: false,
    pinned: false,
    pinOwner: -2,
    pinAt: -1,
    pinSide: -1,
    pinApex: -1,
    rimUntil: -1,
    smoke: [],
    exposure: Array.from({ length: ghostCount }, () => 0),
    runnerExposure: 0,
    sealsBroken: 0,
    hitAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
  g.censer = carriedCenser(g, def, power);
  return g;
};

// ── Geometry ──────────────────────────────────────────────────────────────

const dist2 = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The censer's body (its ring is the top centre). */
export const censerBox = (ring: Point, power: CenserPower): Box => ({
  x: ring.x - power.censer.halfW,
  y: ring.y - 4,
  w: power.censer.halfW * 2,
  h: power.censer.ringUp + 4,
});

/** Where the censer rests on the floor at x (its ring). */
const restingRing = (
  x: number,
  def: BishopPhaseDef,
  power: CenserPower
): Point => ({ x, y: def.floorY - power.censer.ringUp });

/** The censer swinging from his right hand while he hangs (P1) or stands. */
const carriedCenser = (
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower
): Point => {
  if (def.mode === 'pendulum') return pendulumRing(def, g.pend).ring;
  if (def.mode === 'walker') return orbitRing(g, def);
  void power;
  return { x: g.x + 30, y: bishopFaceY(g, def) + 30 };
};

/** P1: his face's height (high, lowering in the telegraph, low at rest). */
export const bishopFaceY = (g: BishopState, def: BishopPhaseDef): number => {
  if (def.mode === 'pendulum')
    return g.pinned ? pinnedFace(g, def).y : def.face.y;
  if (def.mode === 'walker') return def.floorY - def.faceUp;
  const low = def.pinnedFaceY - 40;
  const t = g.clock - g.modeAt;
  if (g.pinned) return def.pinnedFaceY;
  if (g.mode === 'telegraph') {
    return def.highFaceY + (low - def.highFaceY) * Math.min(1, t / 60);
  }
  if (g.mode === 'rest') return low;
  if (g.mode === 'haul') {
    return low + (def.highFaceY - low) * Math.min(1, t / 40);
  }
  return def.highFaceY;
};

const pinnedFace = (g: BishopState, def: PendulumPhaseDef): Point =>
  g.pinApex < 0 ? def.pinnedFace.west : def.pinnedFace.east;

/** His face this tick (the weak point), and which way it looks (+1 east). */
export const bishopFace = (
  g: BishopState,
  def: BishopPhaseDef
): { x: number; y: number; looks: -1 | 1 } => {
  const looks: -1 | 1 = g.pinned ? (g.pinSide < 0 ? 1 : -1) : g.dir;
  if (def.mode === 'pendulum') {
    const p = g.pinned ? pinnedFace(g, def) : def.face;
    return { x: p.x, y: p.y, looks };
  }
  return { x: g.x, y: bishopFaceY(g, def), looks };
};

/**
 * P2: the pendulum at its own clock `t`: the ring, and whether it pauses at
 * an apex (and which). A closed form, so the server replays it exactly.
 */
export const pendulumRing = (
  def: PendulumPhaseDef,
  t: number
): { ring: Point; paused: boolean; apex: -1 | 1; pauseStart: boolean } => {
  const amp = def.amplitudeDeg / 360;
  const s = def.swingTicks;
  const period = def.apexPause + s;
  let turns: number;
  let paused = false;
  let apex: -1 | 1;
  let pauseStart = false;
  if (t < def.firstApexTick) {
    const u = (t - (def.firstApexTick - s)) / s;
    turns = -def.firstApex * amp * turnCos(u / 2);
    apex = def.firstApex === 1 ? -1 : 1;
  } else {
    const T = t - def.firstApexTick;
    const n = Math.floor(T / period);
    const r = T - n * period;
    const side: -1 | 1 =
      n % 2 === 0 ? def.firstApex : def.firstApex === 1 ? -1 : 1;
    apex = side;
    if (r < def.apexPause) {
      turns = side * amp;
      paused = true;
      pauseStart = r === 0;
    } else {
      turns = side * amp * turnCos((r - def.apexPause) / s / 2);
    }
  }
  return {
    ring: {
      x: def.pivot.x + def.length * turnSin(turns),
      y: def.pivot.y + def.length * turnCos(turns),
    },
    paused,
    apex,
    pauseStart,
  };
};

/** P3: the orbiting censer (side view of a horizontal circle). */
const orbitRing = (g: BishopState, def: WalkerPhaseDef): Point => ({
  x: g.x + def.orbit.radius * turnCos(g.orbit / def.orbit.periodTicks),
  y: def.floorY - def.orbit.height - 20,
});

// ── Reading his state ─────────────────────────────────────────────────────

/** P3: the censer is orbiting (lethal, its annulus live). */
export const bishopOrbiting = (g: BishopState, def: BishopPhaseDef): boolean =>
  def.mode === 'walker' && g.mode === 'walk';

/** The face takes an arrow from its far side now (pinned, unrimmed, blessed). */
export const bishopExposed = (state: SimulationState): boolean => {
  const g = state.bishop;
  const def = g ? bishopPhase(state.level, g.phase) : null;
  if (!g || !def || g.broken || g.defeated || !g.pinned) return false;
  if (g.clock < g.rimUntil) return false;
  return blessingHeld(g, def);
};

/** The face glows only while his blessed one stays still (not in P2). */
const blessingHeld = (g: BishopState, def: BishopPhaseDef): boolean => {
  if (def.mode === 'pendulum') return true;
  if (g.swipe || g.target === -2) return false;
  return !bodyStirred(g, g.target);
};

/** The armoured face after a wasted pin. */
export const bishopRimmed = (g: BishopState): boolean =>
  g.pinned && g.clock < g.rimUntil;

/** Ticks left on the pin's tether. */
export const bishopTetherLeft = (
  g: BishopState,
  def: BishopPhaseDef
): number => (g.pinned ? Math.max(0, g.pinAt + def.tetherTicks - g.clock) : 0);

/** Whose chain is on the censer (hooked or tied): bound, they can't shoot. */
export const bishopBinds = (state: SimulationState, owner: number): boolean =>
  shackleChains(state, BISHOP_CENSER).some((c) => c.owner === owner);

/**
 * Bodies are an echo's index or -1 for you. He treats you exactly as an
 * echo (while you record one, you are that echo): only the tie-break reads
 * the order, oldest first (echoes as recorded), you the newest.
 */
export const bodyActor = (
  state: SimulationState,
  idx: number
): ActorState | undefined => (idx === -1 ? state.player : state.ghosts[idx]);

export const bodyStill = (g: BishopState, idx: number): number =>
  idx === -1 ? g.runnerStill : (g.still[idx] ?? 0);

export const bodyStirred = (g: BishopState, idx: number): boolean =>
  idx === -1 ? g.runnerStirred : (g.stirred[idx] ?? true);

/** Live bodies, oldest first. */
const liveBodies = (state: SimulationState): number[] =>
  [...state.ghosts.map((_, i) => i), -1].filter(
    (i) => bodyActor(state, i)?.alive
  );

/** The stillest body (≥ `min` still ticks; ties: the older), or -2. */
export const stillestBody = (
  state: SimulationState,
  g: BishopState,
  min: number
): number => {
  let best = -2;
  for (const i of liveBodies(state)) {
    const s = bodyStill(g, i);
    if (s < Math.max(1, min)) continue;
    if (best === -2 || s > bodyStill(g, best)) best = i;
  }
  return best;
};

/** Whom a swipe goes for: the least still body (ties: the newest), or -2. */
export const restlessBody = (
  state: SimulationState,
  g: BishopState
): number => {
  let best = -2;
  for (const i of liveBodies(state).reverse()) {
    if (best === -2 || bodyStill(g, i) < bodyStill(g, best)) best = i;
  }
  return best;
};

const bodyX = (
  state: SimulationState,
  idx: number,
  fallback: number
): number => {
  const a = bodyActor(state, idx);
  return a ? a.x + ACTOR_W / 2 : fallback;
};

/** Live Loop smoke this tick: clouds, and P3's annulus round his feet. */
export const bishopSmokeAt = (
  g: BishopState,
  def: BishopPhaseDef,
  x: number,
  y: number
): boolean => {
  for (const z of g.smoke) {
    if (g.clock < z.from || g.clock >= z.until) continue;
    if (dist2(x, y, z.x, z.y) <= z.r * z.r) return true;
  }
  if (def.mode === 'walker' && annulusLive(g, def)) {
    const dx = Math.abs(x - g.x);
    if (
      dx >= def.annulus.inner &&
      dx <= def.annulus.outer &&
      y >= def.floorY - def.annulus.h &&
      y <= def.floorY
    ) {
      return true;
    }
  }
  return false;
};

/** P3: the annulus is live while he orbits, and fades `fadeTicks` after. */
export const annulusLive = (g: BishopState, def: WalkerPhaseDef): boolean =>
  g.mode === 'walk' || g.clock - g.orbitStopAt < def.annulus.fadeTicks;

// ── His turn ──────────────────────────────────────────────────────────────

/** Is this actor doing something (drawing, loosing, holding a chain out)? */
const acting = (state: SimulationState, a: ActorState): boolean => {
  const bow = a.bow;
  if (bow && (bow.heldTicks > 0 || bow.prevFire || bow.cooldown > 0)) {
    return true;
  }
  return heldChain(state, a) !== null;
};

/** Each body's stillness (yours too): no movement, no action this tick. */
const stepStillness = (state: SimulationState, g: BishopState): void => {
  const isStill = (a: ActorState, x: number, y: number): boolean =>
    a.alive &&
    Math.abs(a.x - x) <= 0.01 &&
    Math.abs(a.y - y) <= 0.01 &&
    !acting(state, a);
  state.ghosts.forEach((gh, i) => {
    const still = isStill(gh, g.lastX[i] ?? gh.x, g.lastY[i] ?? gh.y);
    g.stirred[i] = !still;
    g.still[i] = still ? (g.still[i] ?? 0) + 1 : 0;
    g.lastX[i] = gh.x;
    g.lastY[i] = gh.y;
  });
  const p = state.player;
  const still = isStill(p, g.runnerLast.x, g.runnerLast.y);
  g.runnerStirred = !still;
  g.runnerStill = still ? g.runnerStill + 1 : 0;
  g.runnerLast = { x: p.x, y: p.y };
};

const setMode = (g: BishopState, mode: BishopMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
};

/** Kills every body this box touches (you: the run; echoes: shot). */
const strike = (
  state: SimulationState,
  ctx: BishopContext,
  hits: (a: ActorState) => boolean
): void => {
  for (const gh of state.ghosts) {
    if (gh.alive && hits(gh)) {
      ctx.endClone(gh, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!gh.alive) state.events.push(`clone-shot:${gh.ghostIndex}:bishop`);
    }
  }
  if (state.player.alive && hits(state.player)) {
    ctx.failRun('censer', 'Struck by the Bishop’s censer!');
  }
};

/** A slam at x: kills within the radius of the impact point. */
const slam = (
  state: SimulationState,
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower,
  ctx: BishopContext
): void => {
  const ix = g.aimX;
  const iy = def.floorY - 20;
  const r2 = power.slamKillRadius * power.slamKillRadius;
  state.events.push(`bishop-slam:${Math.round(ix)}`);
  strike(state, ctx, (a) => {
    const c = centre(a);
    return dist2(c.x, c.y, ix, iy) <= r2;
  });
  if (state.status !== 'running') return;
  if (g.swipe) {
    setMode(g, 'haul');
    return;
  }
  setMode(g, 'rest');
  g.smoke.push({
    x: ix,
    y: iy,
    r: power.smoke.radius,
    from: g.clock + power.smoke.from,
    until: Number.MAX_SAFE_INTEGER,
  });
  state.events.push(`bishop-rest:${g.target}`);
};

/** The rest ends (time up, a pin over, or his blessed one stirred). */
const endRest = (
  state: SimulationState,
  g: BishopState,
  power: CenserPower
): void => {
  for (const z of g.smoke) {
    if (z.until === Number.MAX_SAFE_INTEGER) {
      z.until = g.clock + power.smoke.linger;
    }
  }
  tearHeld(state);
  setMode(g, 'haul');
  state.events.push('bishop-haul');
};

/** Held (untied) chains on the ring are torn away when the censer moves. */
const tearHeld = (state: SimulationState): void => {
  for (const c of shackleChains(state, BISHOP_CENSER)) {
    if (c.phase !== 'attached') continue;
    state.events.push(`bishop-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

/** A swipe lands under its body's x (locked at the telegraph's start). */
const swipeX = (
  state: SimulationState,
  idx: number,
  fallback: number
): number =>
  Math.max(60, Math.min(levelRight(state) - 60, bodyX(state, idx, fallback)));

const levelRight = (state: SimulationState): number =>
  Math.max(960, state.level.width ?? 960);

const nearestSlab = (def: LowMassPhaseDef, x: number): number => {
  let best = def.slabs[0] ?? x;
  for (const s of def.slabs) if (Math.abs(s - x) < Math.abs(best - x)) best = s;
  return best;
};

/** P1: the Low Mass cycle (glide, telegraph, slam, rest, haul, hang). */
const stepLowMass = (
  state: SimulationState,
  g: BishopState,
  def: LowMassPhaseDef,
  power: CenserPower,
  ctx: BishopContext
): void => {
  const t = g.clock - g.modeAt;
  const startGlide = (): void => {
    setMode(g, 'glide');
    g.cycleAt = g.clock + def.cycleTicks;
    g.target = -2;
    state.events.push('bishop-glide');
  };
  switch (g.mode) {
    case 'opening':
      if (g.clock >= def.opening) startGlide();
      break;
    case 'hang':
      if (g.clock >= g.cycleAt) startGlide();
      break;
    case 'haul':
      if (t >= power.haul) setMode(g, 'hang');
      break;
    default:
      break;
  }
  if (g.mode === 'glide') {
    const t2 = g.clock - g.modeAt;
    // He drifts toward the stillest body's slab (else over the restless one).
    const still = stillestBody(state, g, 1);
    const aim =
      still !== -2
        ? nearestSlab(def, bodyX(state, still, g.x))
        : swipeX(state, restlessBody(state, g), g.x);
    const rail = Math.max(def.rail.x0, Math.min(def.rail.x1, aim));
    const left = def.glide - t2;
    if (left > 0) g.x += (rail - g.x) / left;
    if (t2 >= def.glide) {
      // The lock: the stillest body (still long enough), else a swipe at
      // the least still one.
      const blessed = stillestBody(state, g, power.stillThreshold);
      g.swipe = blessed === -2;
      g.target = g.swipe ? restlessBody(state, g) : blessed;
      g.aimX = g.swipe
        ? swipeX(state, g.target, g.x)
        : nearestSlab(def, bodyX(state, blessed, g.x));
      g.x = Math.max(def.rail.x0, Math.min(def.rail.x1, g.aimX));
      setMode(g, 'telegraph');
      state.events.push(
        `bishop-telegraph:${g.target}:${Math.round(g.aimX)}:${g.swipe ? 'swipe' : 'mass'}`
      );
    }
  } else if (g.mode === 'telegraph') {
    if (g.clock - g.modeAt >= power.telegraph) slam(state, g, def, power, ctx);
  } else if (g.mode === 'rest' && !g.pinned) {
    if (g.target !== -2 && bodyStirred(g, g.target)) {
      state.events.push(`bishop-stirred:${g.target}`);
      endRest(state, g, power);
    } else if (g.clock - g.modeAt >= power.rest) {
      endRest(state, g, power);
    }
  }
};

/** P2: the pendulum, its apex puffs and its floor sweep. */
const stepPendulum = (
  state: SimulationState,
  g: BishopState,
  def: PendulumPhaseDef,
  ctx: BishopContext,
  power: CenserPower
): void => {
  if (g.pinned) return;
  // The pendulum's clock advances at the end of the tick (`stepBishop`).
  const now = pendulumRing(def, g.pend);
  const was = g.pend > 0 ? pendulumRing(def, g.pend - 1) : now;
  if (was.paused && !now.paused) tearHeld(state);
  if (now.pauseStart) {
    g.smoke.push({
      x: now.ring.x,
      y: now.ring.y + 20,
      r: def.puff.radius,
      from: g.clock,
      until: g.clock + def.puff.ttl,
    });
    state.events.push(`bishop-apex:${now.apex}`);
  }
  // Its bottom sweeps the floor: lethal while the ring is this low.
  if (now.ring.y >= def.floorSweepY) {
    const box = censerBox(now.ring, power);
    strike(state, ctx, (a) =>
      boxesOverlap(box, { x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H })
    );
  }
};

/** P3: walk toward the stillest body (else the restless one), Sanctus, rest. */
const stepWalker = (
  state: SimulationState,
  g: BishopState,
  def: WalkerPhaseDef,
  power: CenserPower,
  ctx: BishopContext
): void => {
  const t = g.clock - g.modeAt;
  if (g.mode === 'opening' && g.clock >= def.opening) setMode(g, 'walk');
  if (g.mode === 'haul' && t >= power.haul) setMode(g, 'walk');
  if (g.mode === 'walk') {
    const blessed = stillestBody(state, g, power.stillThreshold);
    const whom = blessed !== -2 ? blessed : restlessBody(state, g);
    const tx = bodyX(state, whom, g.x);
    const dx = tx - g.x;
    if (dx !== 0) g.dir = dx > 0 ? 1 : -1;
    if (Math.abs(dx) > def.sanctusRange) {
      g.x +=
        g.dir * Math.min(def.walkPxPerTick, Math.abs(dx) - def.sanctusRange);
    }
    g.orbit += 1;
    if (Math.abs(tx - g.x) <= def.sanctusRange) {
      // Sanctus: the orbit stops; an amber ring 160 px ahead of him (a
      // swipe: under its body).
      g.target = whom;
      g.swipe = blessed === -2;
      g.aimX = g.swipe ? swipeX(state, whom, g.x) : g.x + g.dir * def.slamAhead;
      g.orbitStopAt = g.clock;
      setMode(g, 'telegraph');
      state.events.push(
        `bishop-sanctus:${g.target}:${Math.round(g.aimX)}:${g.swipe ? 'swipe' : 'mass'}`
      );
    } else {
      // The orbit: lethal to any body it touches on the floor.
      const box = censerBox(orbitRing(g, def), power);
      strike(state, ctx, (a) =>
        boxesOverlap(box, { x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H })
      );
    }
    return;
  }
  if (g.mode === 'telegraph') {
    if (t >= power.telegraph) slam(state, g, def, power, ctx);
    return;
  }
  if (g.mode === 'rest' && !g.pinned) {
    if (g.target !== -2 && bodyStirred(g, g.target)) {
      state.events.push(`bishop-stirred:${g.target}`);
      endRest(state, g, power);
    } else if (t >= power.rest) {
      endRest(state, g, power);
    }
  }
};

/** Where the censer is this tick (for the chain, the renderer, hazards). */
const placeCenser = (
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower
): Point => {
  if (def.mode === 'pendulum') return pendulumRing(def, g.pend).ring;
  const t = g.clock - g.modeAt;
  const rest = restingRing(g.aimX, def, power);
  if (g.mode === 'rest') return rest;
  if (def.mode === 'walker') {
    const overhead = { x: g.x, y: def.floorY - def.faceUp - 90 };
    if (g.mode === 'telegraph') {
      const from = orbitRing(g, def);
      const k = Math.min(1, t / 15);
      return {
        x: from.x + (overhead.x - from.x) * k,
        y: from.y + (overhead.y - from.y) * k,
      };
    }
    if (g.mode === 'haul') {
      const to = orbitRing(g, def);
      const k = Math.min(1, t / power.haul);
      const from = g.swipe ? overhead : rest;
      return {
        x: from.x + (to.x - from.x) * k,
        y: from.y + (to.y - from.y) * k,
      };
    }
    return orbitRing(g, def);
  }
  const carried = { x: g.x + 30, y: bishopFaceY(g, def) + 30 };
  if (g.mode === 'telegraph') {
    // Lifted behind him, then swung down at the slab.
    const k = Math.min(1, t / power.telegraph);
    return { x: g.x - 40 * k, y: carried.y - 120 * k };
  }
  if (g.mode === 'haul') {
    // Hauled up from the slab (a swipe bounces straight back up the same way).
    const k = Math.min(1, t / power.haul);
    return {
      x: rest.x + (carried.x - rest.x) * k,
      y: rest.y + (carried.y - rest.y) * k,
    };
  }
  return carried;
};

/** The censer ring takes a hook: resting (P1, P3) or paused at an apex (P2). */
const windowOpen = (g: BishopState, def: BishopPhaseDef): boolean => {
  if (g.broken || g.defeated) return false;
  if (def.mode === 'pendulum') return pendulumRing(def, g.pend).paused;
  return g.mode === 'rest';
};

/** A tied chain on the censer pins him; the tether runs; it snaps. */
const stepPin = (
  state: SimulationState,
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower
): void => {
  const chains = shackleChains(state, BISHOP_CENSER);
  const tied: ChainState | undefined = chains.find((c) => c.phase === 'tied');
  if (!g.pinned) {
    if (!tied || !tied.tie) return;
    if (!windowOpen(g, def)) {
      // Tied as the window closed: the moving censer tears it away.
      state.events.push(`bishop-tore:${tied.owner}`);
      snapChain(state, tied, 'tension');
      return;
    }
    g.pinned = true;
    g.pinOwner = tied.owner;
    g.pinAt = g.clock;
    g.pinSide = tied.tie.x < g.censer.x ? -1 : 1;
    if (def.mode === 'pendulum') g.pinApex = g.censer.x < def.pivot.x ? -1 : 1;
    if (g.sealsBroken < 1) g.sealsBroken = 1;
    state.events.push(`bishop-pinned:${tied.owner}:${g.pinSide}`);
    return;
  }
  const left = bishopTetherLeft(g, def);
  if (!tied || left <= 0) {
    if (tied) {
      state.events.push(`bishop-ripped:${tied.owner}`);
      snapChain(state, tied, 'tension');
    }
    g.pinned = false;
    g.pinOwner = -2;
    g.rimUntil = g.clock + power.rimTicks;
    state.events.push('bishop-unpinned');
    // A wasted pin: the rest is over (P2 swings on from its pause).
    if (g.mode === 'rest' && g.clock - g.modeAt >= power.rest) {
      endRest(state, g, power);
    }
    return;
  }
  if (left <= power.strainShowTicks) strainChain(tied);
};

const phaseBreak = (state: SimulationState, g: BishopState): void => {
  if (!isFinalBishopPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = state.tick;
  for (const z of g.smoke) z.until = Math.min(z.until, g.clock);
  state.events.push('bishop-defeated');
};

/** Arrows at his face: the Phase Break from the far side, else a snap. */
const stepArrows = (
  state: SimulationState,
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower
): void => {
  const face = bishopFace(g, def);
  const r2 = power.faceRadius * power.faceRadius;
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    if (g.broken || g.defeated || dist2(shot.x, shot.y, face.x, face.y) > r2) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    let snap = '';
    if (shot.kind !== 'stun') snap = 'robes';
    else if (!g.pinned) snap = 'shut';
    else if (g.clock < g.rimUntil) snap = 'rim';
    else if (def.bound && bishopBinds(state, owner)) snap = 'bound';
    else if (shot.vx * face.looks >= 0) snap = 'mitre';
    else if (!blessingHeld(g, def)) snap = 'stirred';
    if (snap) {
      state.events.push(`bishop-snap:${snap}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
      continue;
    }
    g.sealsBroken = def.seals;
    g.hitAt = g.clock;
    state.events.push(`bishop-hit:${owner}`);
    phaseBreak(state, g);
  }
  state.shots = kept;
};

/** Loop smoke: 60 ticks inside Loops an echo; you only get a preview ring. */
const stepSmoke = (
  state: SimulationState,
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower,
  ctx: BishopContext
): void => {
  g.smoke = g.smoke.filter((z) => z.until > g.clock);
  state.ghosts.forEach((gh, i) => {
    const c = centre(gh);
    const inside =
      gh.alive && gh.strain === 'none' && bishopSmokeAt(g, def, c.x, c.y);
    g.exposure[i] = inside ? (g.exposure[i] ?? 0) + 1 : 0;
    if ((g.exposure[i] ?? 0) >= power.loopExposureTicks) {
      g.exposure[i] = 0;
      state.events.push(`bishop-loop:${i}`);
      ctx.fracture(i, 'loop');
    }
  });
  const p = state.player;
  const pc = centre(p);
  g.runnerExposure =
    p.alive && bishopSmokeAt(g, def, pc.x, pc.y) ? g.runnerExposure + 1 : 0;
};

/** Publishes the censer ring: hookable in its window, clanking otherwise. */
const publish = (
  state: SimulationState,
  g: BishopState,
  def: BishopPhaseDef,
  power: CenserPower
): void => {
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.hookable = false;
    return;
  }
  g.hookable =
    windowOpen(g, def) &&
    !g.pinned &&
    shackleChains(state, BISHOP_CENSER).length === 0;
  const point: ShacklePoint = {
    id: BISHOP_CENSER,
    x: g.censer.x,
    y: g.censer.y,
    hookable: g.hookable,
    catchBox: censerBox(g.censer, power),
  };
  state.shackles = [point];
};

/**
 * The Bishop's turn, after every body, chain and arrow moved this tick:
 * stillness, the pin and its tether, his phase's move (and its strikes),
 * arrows at his face, Loop smoke, and the censer ring for the chain.
 */
export const stepBishop = (
  state: SimulationState,
  ctx: BishopContext
): void => {
  const g = state.bishop;
  const power = bishopPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = bishopPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepStillness(state, g);
  stepPin(state, g, def, power);
  if (def.mode === 'low-mass') stepLowMass(state, g, def, power, ctx);
  else if (def.mode === 'pendulum') stepPendulum(state, g, def, ctx, power);
  else stepWalker(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  g.censer = placeCenser(g, def, power);
  stepArrows(state, g, def, power);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepSmoke(state, g, def, power, ctx);
  publish(state, g, def, power);
  g.clock += 1;
  if (def.mode === 'pendulum' && !g.pinned) g.pend += 1;
};

/** The exit portal opens once he is defeated (last phase). */
export const bishopExitOpen = (g: BishopState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type BishopWait = {
  until:
    | 'telegraph'
    | 'rest'
    | 'hookable'
    | 'pinned'
    | 'exposed'
    | 'apex'
    | 'walk'
    | 'calm';
};

/** Whether a `waitForBishop` waypoint is done. */
export const bishopWaitDone = (
  sim: SimulationState,
  w: BishopWait
): boolean => {
  const g = sim.bishop;
  const def = g ? bishopPhase(sim.level, g.phase) : null;
  if (!g || !def) return true;
  switch (w.until) {
    case 'telegraph':
      return g.mode === 'telegraph';
    case 'rest':
      return g.mode === 'rest';
    case 'hookable':
      return g.hookable;
    case 'pinned':
      return g.pinned;
    case 'exposed':
      return bishopExposed(sim);
    case 'apex':
      return def.mode === 'pendulum' && pendulumRing(def, g.pend).paused;
    case 'walk':
      return g.mode === 'walk';
    case 'calm':
      return !g.pinned && g.mode !== 'telegraph';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const bishopSealCount = (level: LevelDef): number =>
  (level.bishop ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const bishopSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.bishop;
  if (!g) return [];
  return (state.level.bishop ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const bishopBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.bishop;
  const def = g ? bishopPhase(state.level, g.phase) : null;
  const power = bishopPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Laid to rest')
      : say('vulnerable', 'His chains are broken · to the east balcony!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.pinned) {
    const left = secs(bishopTetherLeft(g, def));
    if (g.clock < g.rimUntil)
      return say('calm', `Pinned · ${left}s · white rim`);
    if (!blessingHeld(g, def)) {
      return say('calm', `Pinned · ${left}s · his blessed one stirred`);
    }
    return say(
      'vulnerable',
      `Pinned · ${left}s · shoot the face from the far side`
    );
  }
  if (g.mode === 'telegraph') {
    return say(
      'windup',
      g.swipe ? 'Swipe · nobody is still' : 'Censing the stillest'
    );
  }
  if (g.mode === 'rest') {
    const left = secs(power.rest - (g.clock - g.modeAt));
    return say('windup', `Censer at rest · ${left}s · pin it`);
  }
  if (def.mode === 'pendulum') {
    const p = pendulumRing(def, g.pend);
    return p.paused
      ? say('windup', 'Apex pause · hook the censer')
      : say('calm', 'Thurible Arc');
  }
  if (g.mode === 'walk') return say('calm', 'He walks to the stillest');
  return say('calm', 'Hanging over the nave');
};
