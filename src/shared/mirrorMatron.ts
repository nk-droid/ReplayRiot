import type { MirrorPower } from './bosses';
import { snapChain } from './chain';
import { turnCos, turnSin } from './fields';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import { MIRROR_SIZE, isMirrorBlock, reflectDir } from './mirrors';
import type {
  ActorState,
  ArrowKind,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 73 · The Mirror Matron (the Hall of Mirrors' finale). Her power is
 * `mirror` (`bosses.ts`); this module holds her rules, one phase per
 * segment. Spec: plans/campaign/bosses/mirror-matron.md and
 * stages/stage_073.md.
 *
 * Bodies are your echoes (oldest first) and you, the newest body. Every
 * rule treats you exactly like an echo, so what you see while recording
 * an echo is what it does in replay:
 * - **Reflections.** Every body has one: a glass copy at 2·axis − x, the
 *   same height, mirroring every step. A body that touches someone else's
 *   Reflection dies (you fail the run; an echo shatters); its own never
 *   hurts it. Touching is mutual (A on B's copy is B on A's), so a meeting
 *   kills both, unless either copy is shattered: an arrow or a beam
 *   shatters a Reflection for 240 ticks (the arrow is lost). Reflections
 *   are never bodies: nothing stands on them, weighs a plate or hooks them.
 * - **Her gaze.** She faces the side of the oldest clean body standing on a
 *   balcony (her eye level), else of the oldest clean body. A turn takes 30
 *   ticks; she keeps still while staggered.
 * - **The Shard Volley** (a Mirror hex). A wind-up (54) and a cast (30) at
 *   the body she watches (P3: and the next one), then 3 shards in a ±8°
 *   fan. A shard turns an echo Mirror and kills you; stone and stalled
 *   echoes stop shards, mirror blocks turn them.
 * - **The back face** glows gold through the wind-up and cast. A Stun
 *   Arrow there from behind staggers her: the volley is cancelled, seal 1,
 *   and a 180-tick damage window opens (the Looking Pools cloud, the P3
 *   heartglass shows). The face is armoured for 300 ticks after.
 * - **The Waltz** (P2, P3): on a fixed beat every body, you included, swaps
 *   places with its Reflection (60 ticks of dotted lines first).
 * - **Phase Breaks:** a phase's Looking Pool hit while clouded (by a beam
 *   folded into it, or an arrow banked down into it), or the heartglass hit
 *   by a Resonance Arrow from the front while she reels.
 * Every rule is a pure function of the phase clock and positions, so the
 * server replays a clear exactly.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
/** Shards move in this many sub-steps a tick. */
const SHARD_SUBSTEPS = 4;
/** A shard flies this far, then falls away. */
const SHARD_RANGE = 1600;

export type MatronPoolDef = {
  id: string;
  /** Its glass lid, flush with the floor: x from `x` to `x + w`. */
  x: number;
  w: number;
};

export type MatronPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks: the stagger, then the Phase Break (2). */
  seals: number;
  /**
   * A Looking Pool shattered while clouded, or the heartglass cracked.
   * Daily 69's Ball (`ball`): both hand-mirrors in one curtsy
   * (`pair-strike`), or a Resonance Arrow into her transfixed heart.
   */
  phaseBreak:
    | { kind: 'pool'; pool: string }
    | { kind: 'heart' }
    | { kind: 'pair-strike' }
    | { kind: 'transfix' };
  /** The ballroom floor (top y). */
  floorY: number;
  /** She rises out of the dais inlay; no volley. */
  openingTicks: number;
  /** A Shard Volley every this many ticks, the first wind-up at `firstWindup`. */
  cycleTicks: number;
  firstWindup: number;
  /** P3: a second fan at the next clean body. */
  doubleFan?: boolean;
  /** The Waltz: the first swap, then one every `every` ticks. */
  waltz?: { first: number; every: number };
  /** Her Looking Pools (the same in every phase; earlier breaks stay broken). */
  pools: MatronPoolDef[];
  /** Platforms at her eye level: a clean body standing on one draws her gaze. */
  balconies: string[];
  /** Pieces only in this phase. */
  layer?: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
  /** Stage 146 (`wardensReprise.ts`): arrows that stagger her back face (Stun). */
  backArrows?: ArrowKind[];
  /** Stage 146: the arrow that cracks her heartglass (Resonance). */
  heartArrow?: ArrowKind;
  /**
   * Daily 69: the Ball, her rehearsal remix (`MatronBallDef`). It replaces
   * the gaze, volley, Waltz, pools and Reflections above, whose fields it
   * leaves unused.
   */
  ball?: MatronBallDef;
};

/**
 * Daily 69 · Matron's Ball: her rules as a rehearsal remix
 * (`MatronPhaseDef.ball`, `stepBall`).
 */
export type MatronBallDef = {
  /** One bar; bar 1 starts at the phase's `openingTicks`. */
  barTicks: number;
  /** The dance card: her mark (x) in bar k is `danceCard[(k − 1) % length]`. */
  danceCard: number[];
  /** The dance ends after this many bars: past them the phase fails. */
  bars?: number;
  /** On each downbeat she glides to the bar's mark over this many ticks. */
  glideTicks: number;
  /** Her curtsy: `from` ticks into each bar, for `ticks`. */
  curtsy: { from: number; ticks: number };
  /**
   * The lobbed shard: `windupTicks` before each downbeat a ring is painted
   * at the feet of the echo nearest her; on the downbeat it lands there.
   */
  shard: { windupTicks: number; ringRadius: number };
  /**
   * Her body: touching it (± `halfW`, `h` tall) kills you and shatters an
   * echo; arrows snap on its core (± `coreW`).
   */
  body: { halfW: number; h: number; coreW: number };
  /** Hand-mirrors raised in each curtsy at (x ± `ahead`, feet − `up`). */
  hands?: { ahead: number; up: number; radius: number };
  /**
   * The ceiling spotlight over her: on while every plate in `plates` is
   * held, down from `railY` to her heart-mirror (feet − `heart.up`).
   */
  spotlight?: {
    railY: number;
    plates: string[];
    heart: { up: number; radius: number };
    /** After a hit the heart is armoured for this many bars. */
    armourBars: number;
    /** With one seal left a hit transfixes the heart this long instead. */
    transfixTicks: number;
  };
};

/** Daily 69: the Ball's state (`MatronState.ball`). */
export type MatronBallState = {
  /** Her x this tick: the mirror axis. */
  x: number;
  /** This bar (from 1; 0 in the opening). */
  bar: number;
  /** The shard's landing ring until its downbeat (`target`: an echo). */
  ring: { x: number; y: number; target: number } | null;
  /** Hand-mirrors shattered since the last downbeat (west, east). */
  hands: [boolean, boolean];
  /** The spotlight is on (its plates are held). */
  lit: boolean;
  /** The bar of the last spotlight hit. */
  hitBar: number;
  /** Her heart is transfixed until this clock. */
  transfixUntil: number;
};

export type MatronMode =
  'opening' | 'idle' | 'windup' | 'cast' | 'recover' | 'staggered';

/** A mirror shard in flight (a point; it turns at mirror blocks). */
export type ShardState = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
};

export type MatronState = {
  phase: number;
  /** Ticks this phase. */
  clock: number;
  /** Which way she faces (-1 west, 1 east). */
  facing: -1 | 1;
  /** The body she watches: an echo's index, -1 you, -2 nobody. */
  watched: number;
  /** Since when she has wanted to face the other way (-1: she doesn't). */
  turnSince: number;
  /** This cycle's wind-up. */
  cycleAt: number;
  /** The volley of this cycle was cancelled by a stagger. */
  cancelled: boolean;
  /** Bodies the volley is aimed at (locked at the wind-up). */
  targets: number[];
  shards: ShardState[];
  nextShard: number;
  /** The damage window runs until this clock; the back face is armoured until this one. */
  windowUntil: number;
  armouredUntil: number;
  staggerAt: number;
  /** Each pool's lid. */
  pools: Record<string, 'intact' | 'shattered'>;
  /** Each body's Reflection is shattered until this clock (echoes, then you). */
  shatteredUntil: number[];
  runnerShatteredUntil: number;
  /** The next Waltz (-1: none in this phase). */
  waltzAt: number;
  waltzes: number;
  sealsBroken: number;
  /** A Phase Break landed this tick (settled at the end of her turn). */
  breakPending: boolean;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 69: the Ball (absent in the campaign fight). */
  ball?: MatronBallState;
};

export type MatronContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  /** Corrupts echo `idx` (`fractureClone`): shards use 'mirror'. */
  fracture: (idx: number, strain: Exclude<Strain, 'none'>) => void;
  /** Purifies echo `idx` (her defeat frees Mirror-struck echoes). */
  purify: (idx: number) => void;
  /** This tick's solid platforms (shards snap on stone and stalled echoes). */
  solidPlatforms: readonly PlatformDef[];
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's mirror power, if the Mirror Matron runs it. */
export const matronPower = (level: LevelDef): MirrorPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'mirror' && level.matron?.length ? p : null;
};

export const matronPhase = (
  level: LevelDef,
  phase: number
): MatronPhaseDef | null => level.matron?.[phase] ?? null;

export const isFinalMatronPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.matron?.length ?? 1) - 1;

/** Her feet (the dais top) and her axis. */
export const matronFeet = (level: LevelDef, power: MirrorPower): Point => ({
  x: power.axisX,
  y: power.feetY ?? level.boss?.y ?? 380,
});

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * rings and posts (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const matronPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.matron;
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
    // Daily 69: each phase of the Ball has its own plates and beams.
    switches: level.switches.filter(keep),
    lasers: level.lasers.filter(keep),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

/** A pool is shattered at a phase's start if an earlier phase broke it. */
const poolBrokenBefore = (
  level: LevelDef,
  phase: number,
  pool: string
): boolean =>
  (level.matron ?? [])
    .slice(0, phase)
    .some((p) => p.phaseBreak.kind === 'pool' && p.phaseBreak.pool === pool);

export const createMatronState = (
  level: LevelDef,
  segment: number,
  ghostCount: number
): MatronState | null => {
  const def = matronPhase(level, segment);
  const power = matronPower(level);
  if (!power || !def) return null;
  const spawn = level.segments?.[segment]?.spawn ?? level.spawn;
  const pools: Record<string, 'intact' | 'shattered'> = {};
  for (const p of def.pools) {
    pools[p.id] = poolBrokenBefore(level, segment, p.id)
      ? 'shattered'
      : 'intact';
  }
  return freshMatronState(def, power, segment, ghostCount, spawn.x, pools);
};

/**
 * Her state at a phase's first tick (stage 146 builds its own with this):
 * she faces the spawn's side of her axis.
 */
export const freshMatronState = (
  def: MatronPhaseDef,
  power: MirrorPower,
  segment: number,
  ghostCount: number,
  spawnX: number,
  pools: Record<string, 'intact' | 'shattered'> = {}
): MatronState => {
  return {
    phase: segment,
    clock: 0,
    facing: spawnX + ACTOR_W / 2 > power.axisX ? 1 : -1,
    watched: -2,
    turnSince: -1,
    cycleAt: def.firstWindup,
    cancelled: false,
    targets: [],
    shards: [],
    nextShard: 1,
    windowUntil: -1,
    armouredUntil: -1,
    staggerAt: -1000,
    pools,
    shatteredUntil: Array.from({ length: ghostCount }, () => -1),
    runnerShatteredUntil: -1,
    waltzAt: def.waltz ? def.waltz.first : -1,
    waltzes: 0,
    sealsBroken: 0,
    breakPending: false,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    // Daily 69: she opens the Ball on the dance card's first mark.
    ...(def.ball
      ? {
          ball: {
            x: def.ball.danceCard[0] ?? power.axisX,
            bar: 0,
            ring: null,
            hands: [false, false],
            lit: false,
            hitBar: -1000,
            transfixUntil: -1,
          },
        }
      : {}),
  };
};

// ── Bodies and their Reflections ──────────────────────────────────────────

/** An echo's index, or -1 for you. */
export const matronBody = (
  state: SimulationState,
  idx: number
): ActorState | undefined => (idx === -1 ? state.player : state.ghosts[idx]);

/** Live bodies, oldest first: the echoes as recorded, then you. */
const liveBodies = (state: SimulationState): number[] =>
  [...state.ghosts.map((_, i) => i), -1].filter(
    (i) => matronBody(state, i)?.alive
  );

/** A clean body (you, or an echo with no strain). */
const clean = (a: ActorState): boolean => a.alive && a.strain === 'none';

/** Where a body's Reflection stands (top-left), mirrored about her axis. */
export const reflectionOf = (
  a: { x: number; y: number },
  power: MirrorPower
): Point => ({ x: 2 * power.axisX - a.x - ACTOR_W, y: a.y });

/** Whether this body's Reflection is whole (it shatters for a while). */
export const reflectionLive = (
  state: SimulationState,
  g: MatronState,
  idx: number
): boolean => {
  const a = matronBody(state, idx);
  if (!a?.alive || g.defeated || g.broken) return false;
  const until =
    idx === -1 ? g.runnerShatteredUntil : (g.shatteredUntil[idx] ?? -1);
  return g.clock >= until;
};

const shatterReflection = (
  state: SimulationState,
  g: MatronState,
  idx: number,
  ticks: number,
  by: string
): void => {
  if (idx === -1) g.runnerShatteredUntil = g.clock + ticks;
  else g.shatteredUntil[idx] = g.clock + ticks;
  state.events.push(`matron-reflection-shattered:${idx}:${by}`);
};

const inside = (
  px: number,
  py: number,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => px >= x && px <= x + w && py >= y && py <= y + h;

// ── Her gaze ──────────────────────────────────────────────────────────────

const onBalcony = (a: ActorState, def: MatronPhaseDef): boolean =>
  a.onGround && def.balconies.includes(a.groundId);

/**
 * The body she watches: the oldest clean body on a balcony (her eye level),
 * else the oldest clean body. You are the newest body, exactly as the echo
 * you are recording will be the newest when it replays alone.
 */
export const watchedBody = (
  state: SimulationState,
  def: MatronPhaseDef
): number => {
  const live = liveBodies(state).filter((i) => {
    const a = matronBody(state, i);
    return a !== undefined && clean(a);
  });
  const up = live.find((i) => {
    const a = matronBody(state, i);
    return a !== undefined && onBalcony(a, def);
  });
  return up ?? live[0] ?? -2;
};

/** The volley's targets: the watched body (and, P3, the next clean body). */
const volleyTargets = (
  state: SimulationState,
  def: MatronPhaseDef,
  watched: number
): number[] => {
  if (watched === -2) return [];
  if (!def.doubleFan) return [watched];
  const next = liveBodies(state).find((i) => {
    const a = matronBody(state, i);
    return i !== watched && a !== undefined && clean(a);
  });
  return next === undefined ? [watched] : [watched, next];
};

const stepGaze = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower
): void => {
  g.watched = watchedBody(state, def);
  if (matronMode(g, def, power) === 'staggered') {
    g.turnSince = -1;
    return;
  }
  const a = g.watched === -2 ? undefined : matronBody(state, g.watched);
  if (!a) return;
  const cx = a.x + ACTOR_W / 2;
  const want: -1 | 1 | 0 = cx < power.axisX ? -1 : cx > power.axisX ? 1 : 0;
  if (want === 0 || want === g.facing) {
    g.turnSince = -1;
    return;
  }
  if (g.turnSince < 0) g.turnSince = g.clock;
  if (g.clock - g.turnSince >= power.turnTicks) {
    g.facing = want;
    g.turnSince = -1;
    state.events.push(`matron-turn:${want}`);
  }
};

// ── Her cycle ─────────────────────────────────────────────────────────────

/** What she is doing on this clock (a pure function of her state). */
export const matronMode = (
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower
): MatronMode => {
  if (g.clock < def.openingTicks) return 'opening';
  if (g.clock < g.windowUntil) return 'staggered';
  const t = g.clock - g.cycleAt;
  if (t < 0 || g.cancelled) return 'idle';
  const v = power.volley;
  if (t < v.windup) return 'windup';
  if (t < v.windup + v.cast) return 'cast';
  if (t < v.windup + v.cast + v.recover) return 'recover';
  return 'idle';
};

/** Her back face takes a Stun Arrow now (gold): wind-up or cast, not armoured. */
export const backFaceExposed = (
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower
): boolean => {
  if (g.broken || g.defeated || g.clock < g.armouredUntil) return false;
  const m = matronMode(g, def, power);
  return m === 'windup' || m === 'cast';
};

/** The damage window: her pools cloud and (P3) the heartglass shows. */
export const matronReeling = (g: MatronState): boolean =>
  !g.broken && !g.defeated && g.clock < g.windowUntil;

/** A Looking Pool is clouded (it breaks if hit): intact, in her damage window. */
export const poolClouded = (g: MatronState, pool: string): boolean =>
  g.pools[pool] === 'intact' && matronReeling(g);

/** The Waltz's dotted lines are up (the swap is this many ticks away, or -1). */
export const waltzTelegraph = (g: MatronState, power: MirrorPower): number => {
  if (g.waltzAt < 0 || g.broken || g.defeated) return -1;
  const left = g.waltzAt - g.clock;
  return left > 0 && left <= power.waltzTelegraph ? left : -1;
};

/** Her weak points and head this tick (world px). */
export const matronPoints = (
  level: LevelDef,
  g: MatronState,
  power: MirrorPower
): { back: Point; heart: Point; head: Point } => {
  const feet = matronFeet(level, power);
  return {
    back: {
      x: feet.x - g.facing * power.backFace.behind,
      y: feet.y - power.backFace.up,
    },
    heart: {
      x: feet.x + g.facing * power.heart.ahead,
      y: feet.y - power.heart.up,
    },
    head: { x: feet.x, y: feet.y - power.head.up },
  };
};

/** Her hand, where shards leave from. */
const handPoint = (
  level: LevelDef,
  g: MatronState,
  power: MirrorPower
): Point => {
  const feet = matronFeet(level, power);
  return {
    x: feet.x + g.facing * power.volley.hand.ahead,
    y: feet.y - power.volley.hand.up,
  };
};

/** The fan: shards aimed at a body's centre, spread ±spreadDeg. */
const fireFan = (
  g: MatronState,
  power: MirrorPower,
  from: Point,
  at: Point
): void => {
  const v = power.volley;
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const n = Math.max(1, v.shards);
  for (let k = 0; k < n; k += 1) {
    const turns = (n === 1 ? 0 : (k / (n - 1)) * 2 - 1) * (v.spreadDeg / 360);
    const c = turnCos(turns);
    const s = turnSin(turns);
    g.shards.push({
      id: g.nextShard,
      x: from.x,
      y: from.y,
      vx: (ux * c - uy * s) * v.pxPerTick,
      vy: (ux * s + uy * c) * v.pxPerTick,
      travelled: 0,
    });
    g.nextShard += 1;
  }
};

const stepCycle = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower
): void => {
  const v = power.volley;
  // The next cycle starts once this one has run its course.
  if (g.clock >= g.cycleAt + def.cycleTicks) {
    g.cycleAt += def.cycleTicks;
    g.cancelled = false;
    g.targets = [];
  }
  const t = g.clock - g.cycleAt;
  if (t === 0) {
    g.cancelled = g.clock < g.windowUntil;
    if (!g.cancelled) {
      g.targets = volleyTargets(state, def, g.watched);
      state.events.push(`matron-windup:${g.targets.join(',')}`);
    }
  }
  if (t === v.windup + v.cast && !g.cancelled) {
    const from = handPoint(state.level, g, power);
    for (const idx of g.targets) {
      const a = matronBody(state, idx);
      if (!a?.alive) continue;
      fireFan(g, power, from, {
        x: a.x + ACTOR_W / 2,
        y: a.y + ACTOR_H / 2,
      });
    }
    state.events.push(`matron-volley:${g.targets.join(',')}`);
  }
};

// ── Shards ────────────────────────────────────────────────────────────────

const stepShards = (
  state: SimulationState,
  g: MatronState,
  ctx: MatronContext
): void => {
  const mirrors = state.level.mirrors ?? [];
  const stone = ctx.solidPlatforms.filter(
    (p) => p.style !== 'ledge' && !isMirrorBlock(p)
  );
  const worldW = Math.max(960, state.level.width ?? 960);
  const worldH = Math.max(540, state.level.height ?? 540);
  const kept: ShardState[] = [];
  for (const sh of g.shards) {
    let done = false;
    for (let k = 0; k < SHARD_SUBSTEPS && !done; k += 1) {
      const px = sh.x;
      const py = sh.y;
      sh.x += sh.vx / SHARD_SUBSTEPS;
      sh.y += sh.vy / SHARD_SUBSTEPS;
      sh.travelled += Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) / SHARD_SUBSTEPS;
      // Mirror blocks turn it (any heading, about the block's diagonal).
      const m = mirrors.find(
        (mm) =>
          sh.x > mm.x &&
          sh.x < mm.x + MIRROR_SIZE &&
          sh.y > mm.y &&
          sh.y < mm.y + MIRROR_SIZE
      );
      if (m) {
        const turned = reflectDir(sh.vx, sh.vy, m.angle);
        sh.vx = turned.vx;
        sh.vy = turned.vy;
        sh.x = px;
        sh.y = py;
        state.events.push(`matron-shard-bounce:${m.id}`);
        continue;
      }
      // You: struck dead. An echo: Mirror (a stalled one is stone, below).
      const p = state.player;
      if (p.alive && inside(sh.x, sh.y, p.x, p.y, ACTOR_W, ACTOR_H)) {
        state.events.push(`matron-shard-hit:-1`);
        ctx.failRun('matron', 'Struck by a mirror shard!');
        done = true;
        break;
      }
      const echo = state.ghosts.find(
        (gh) =>
          gh.alive &&
          gh.strain !== 'stall' &&
          inside(sh.x, sh.y, gh.x, gh.y, ACTOR_W, ACTOR_H)
      );
      if (echo) {
        state.events.push(`matron-shard-hit:${echo.ghostIndex}`);
        if (echo.strain === 'none') {
          state.events.push(`matron-hex:${echo.ghostIndex}`);
          ctx.fracture(echo.ghostIndex, 'mirror');
        }
        done = true;
        break;
      }
      if (stone.some((s) => inside(sh.x, sh.y, s.x, s.y, s.width, s.height))) {
        state.events.push(
          `matron-shard-snap:${Math.round(sh.x)}:${Math.round(sh.y)}`
        );
        done = true;
        break;
      }
      if (
        sh.travelled >= SHARD_RANGE ||
        sh.x < -40 ||
        sh.x > worldW + 40 ||
        sh.y < -40 ||
        sh.y > worldH + 40
      ) {
        done = true;
        break;
      }
    }
    if (!done) kept.push(sh);
  }
  g.shards = kept;
};

// ── The Waltz ─────────────────────────────────────────────────────────────

/**
 * Every live body (you too, corrupted echoes too) swaps places with its
 * Reflection. A body whose mirrored spot is inside stone stays put. Chains
 * in play snap (they can't stretch across the hall).
 */
const waltz = (
  state: SimulationState,
  g: MatronState,
  power: MirrorPower
): void => {
  const stone = [
    ...state.level.platforms.filter((p) => p.style !== 'ledge'),
    ...(state.level.mirrors ?? []).map((m) => ({
      x: m.x,
      y: m.y,
      width: MIRROR_SIZE,
      height: MIRROR_SIZE,
    })),
  ];
  const blocked = (x: number, y: number): boolean =>
    stone.some(
      (s) =>
        x + ACTOR_W > s.x &&
        x < s.x + s.width &&
        y + ACTOR_H > s.y &&
        y < s.y + s.height
    );
  for (const c of [...(state.chain?.chains ?? [])]) {
    if (c.phase !== 'retract') snapChain(state, c, 'cut');
  }
  for (const idx of liveBodies(state)) {
    const a = matronBody(state, idx);
    if (!a) continue;
    const to = reflectionOf(a, power);
    if (blocked(to.x, to.y)) {
      state.events.push(`matron-waltz-stumble:${idx}`);
      continue;
    }
    const dx = to.x - a.x;
    a.x = to.x;
    a.prevX += dx;
    a.onGround = false;
    a.groundId = '';
    a.rideIdx = -1;
  }
  g.waltzes += 1;
  state.events.push(`matron-waltz:${g.waltzes}`);
};

// ── Reflections, beams and pools ──────────────────────────────────────────

const boxTouchesSegment = (
  box: { x: number; y: number },
  p: Point,
  q: Point
): boolean => {
  const minX = Math.min(p.x, q.x) - 5;
  const maxX = Math.max(p.x, q.x) + 5;
  const minY = Math.min(p.y, q.y) - 4;
  const maxY = Math.max(p.y, q.y) + 4;
  return (
    box.x + ACTOR_W > minX + 2 &&
    box.x < maxX - 2 &&
    box.y + ACTOR_H > minY + 2 &&
    box.y < maxY - 2
  );
};

/** Each live beam's path this tick (folded or straight). */
const liveBeams = (state: SimulationState): Point[][] =>
  state.level.lasers
    .filter((ls) => state.activeLasers[ls.id])
    .map((ls) =>
      ls.reflect
        ? (state.foldedBeams?.[ls.id] ?? [])
        : [
            { x: ls.x1, y: ls.y1 },
            { x: ls.x2, y: ls.y2 },
          ]
    );

/** Beams shatter Reflections; a body touching another's Reflection dies. */
const stepReflections = (
  state: SimulationState,
  g: MatronState,
  power: MirrorPower,
  ctx: MatronContext
): void => {
  const bodies = liveBodies(state);
  const beams = liveBeams(state);
  for (const idx of bodies) {
    if (!reflectionLive(state, g, idx)) continue;
    const a = matronBody(state, idx);
    if (!a) continue;
    const r = reflectionOf(a, power);
    const hit = beams.some((path) =>
      path.some((p, k) => k > 0 && boxTouchesSegment(r, path[k - 1]!, p))
    );
    if (hit)
      shatterReflection(state, g, idx, power.reflectionShatterTicks, 'beam');
  }
  const inset = power.reflectionInset;
  const touches = (a: ActorState, r: Point): boolean =>
    a.x + inset < r.x + ACTOR_W - inset &&
    a.x + ACTOR_W - inset > r.x + inset &&
    a.y + inset < r.y + ACTOR_H - inset &&
    a.y + ACTOR_H - inset > r.y + inset;
  // Touching is mutual (A on B's Reflection is B on A's), so a meeting is
  // settled as a pair: both die while both Reflections are whole; with
  // either one shattered the pair passes safely.
  const dying = new Map<number, number>();
  bodies.forEach((ia, k) => {
    const a = matronBody(state, ia);
    if (!a) return;
    for (const ib of bodies.slice(k + 1)) {
      const b = matronBody(state, ib);
      if (!b || !touches(a, reflectionOf(b, power))) continue;
      if (!reflectionLive(state, g, ia) || !reflectionLive(state, g, ib)) {
        continue;
      }
      if (!dying.has(ia)) dying.set(ia, ib);
      if (!dying.has(ib)) dying.set(ib, ia);
    }
  });
  // Echoes first (in order), then you.
  const order = [...dying.keys()].sort(
    (x, y) => (x === -1 ? 1e9 : x) - (y === -1 ? 1e9 : y)
  );
  for (const victim of order) {
    const owner = dying.get(victim) ?? -2;
    if (victim === -1) {
      state.events.push(`matron-reflected:-1:${owner}`);
      ctx.failRun('matron', 'Touched a Reflection!');
      if (state.status !== 'running') return;
      continue;
    }
    const echo = state.ghosts[victim];
    if (!echo?.alive) continue;
    ctx.endClone(echo, 'shattered');
    // An Aegis may take it: then the echo lives on.
    if (!echo.alive) {
      state.events.push(`matron-reflected:${victim}:${owner}`);
      state.events.push(`clone-shattered:${victim}:reflection`);
    }
  }
};

const breakPool = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  pool: string,
  by: string
): void => {
  g.pools[pool] = 'shattered';
  state.events.push(`matron-pool-shattered:${pool}:${by}`);
  if (def.phaseBreak.kind === 'pool' && def.phaseBreak.pool === pool) {
    g.breakPending = true;
  }
};

/** The phase's own pool is the only one that breaks; others ripple. */
const poolTakes = (
  g: MatronState,
  def: MatronPhaseDef,
  pool: string
): boolean =>
  def.phaseBreak.kind === 'pool' &&
  def.phaseBreak.pool === pool &&
  poolClouded(g, pool);

/** A beam folded down into a Looking Pool: it breaks if clouded. */
const stepPoolBeams = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef
): void => {
  for (const path of liveBeams(state)) {
    const end = path[path.length - 1];
    if (!end || end.y < def.floorY - 2) continue;
    const pool = def.pools.find(
      (p) => end.x >= p.x && end.x <= p.x + p.w && g.pools[p.id] === 'intact'
    );
    if (pool && poolTakes(g, def, pool.id)) {
      breakPool(state, g, def, pool.id, 'beam');
    }
  }
};

// ── Arrows (called for every sub-step of a bow arrow: `stepShots`) ────────

const snap = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  reason: string
): true => {
  state.events.push(`matron-snap:${reason}:${shot.owner}`);
  state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
  return true;
};

/**
 * One sub-step of a bow arrow at (x, y): her back face (a stagger from
 * behind with a Stun Arrow while it glows), the heartglass (a Resonance
 * Arrow from the front while she reels), her head and body (it snaps),
 * a Reflection (it shatters; the arrow is lost) and the Looking Pools (an
 * arrow coming down into one). True if the arrow is spent.
 */
export const matronShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.matron;
  const power = matronPower(state.level);
  if (!g || !power || g.broken || g.defeated) return false;
  const def = matronPhase(state.level, g.phase);
  if (!def) return false;
  return matronShotHitOn(state, g, def, power, shot, x, y);
};

/** `matronShotHit` for a given Matron (stage 146 brings its own). */
export const matronShotHitOn = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  if (g.broken || g.defeated) return false;
  // Daily 69: the Ball has its own targets.
  if (def.ball) return ballShotHit(state, g, def, def.ball, power, shot, x, y);
  const pts = matronPoints(state.level, g, power);
  const d2 = (p: Point): number =>
    (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
  const behind = shot.vx * g.facing > 0;
  // The back face (gold through the wind-up and cast).
  if (d2(pts.back) <= power.backFace.radius * power.backFace.radius) {
    if (!(def.backArrows ?? ['stun']).includes(shot.kind)) {
      return snap(state, shot, x, y, 'kind');
    }
    if (!behind) return snap(state, shot, x, y, 'front');
    // Her gaze follows the body she watches: it never takes her from behind
    // (crossing her axis mid-turn, or swapped by the Waltz).
    if (shot.owner === g.watched) return snap(state, shot, x, y, 'watched');
    if (g.clock < g.armouredUntil) return snap(state, shot, x, y, 'armoured');
    if (!backFaceExposed(g, def, power)) return snap(state, shot, x, y, 'shut');
    g.staggerAt = g.clock;
    g.windowUntil = g.clock + power.damageWindowTicks;
    g.armouredUntil = g.clock + power.staggerCooldownTicks;
    g.cancelled = true;
    g.targets = [];
    g.turnSince = -1;
    if (g.sealsBroken < 1) g.sealsBroken = 1;
    state.events.push(`matron-stagger:${shot.owner}`);
    return true;
  }
  // The heartglass (P3): Resonance, from the front, while she reels.
  if (
    def.phaseBreak.kind === 'heart' &&
    d2(pts.heart) <= power.heart.radius * power.heart.radius
  ) {
    if (shot.kind !== (def.heartArrow ?? 'resonance')) {
      return snap(state, shot, x, y, 'heart-kind');
    }
    if (behind) return snap(state, shot, x, y, 'heart-back');
    if (!matronReeling(g)) return snap(state, shot, x, y, 'heart-shut');
    g.breakPending = true;
    state.events.push(`matron-heart:${shot.owner}`);
    return true;
  }
  // Her head and body's core: the arrow snaps.
  const core = power.core;
  const feet = matronFeet(state.level, power);
  if (
    d2(pts.head) <= power.head.radius * power.head.radius ||
    (Math.abs(x - feet.x) <= core.halfW &&
      y >= feet.y - core.top &&
      y <= feet.y)
  ) {
    return snap(state, shot, x, y, 'gown');
  }
  // A Reflection: it shatters, and the arrow is lost.
  for (const idx of liveBodies(state)) {
    if (!reflectionLive(state, g, idx)) continue;
    const a = matronBody(state, idx);
    if (!a) continue;
    const r = reflectionOf(a, power);
    if (inside(x, y, r.x, r.y, ACTOR_W, ACTOR_H)) {
      shatterReflection(state, g, idx, power.reflectionShatterTicks, 'arrow');
      return true;
    }
  }
  // A Looking Pool: an arrow coming down into its glass.
  if (shot.vy > 0 && y >= def.floorY - 3 && y <= def.floorY + 6) {
    const pool = def.pools.find(
      (p) => x >= p.x && x <= p.x + p.w && g.pools[p.id] === 'intact'
    );
    if (pool) {
      if (poolTakes(g, def, pool.id)) {
        breakPool(state, g, def, pool.id, `arrow:${shot.owner}`);
      } else {
        state.events.push(`matron-pool-ripple:${pool.id}`);
      }
      return true;
    }
  }
  return false;
};

// ── Her turn ──────────────────────────────────────────────────────────────

const phaseBreak = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  ctx: MatronContext
): void => {
  g.breakPending = false;
  g.sealsBroken = def.seals;
  g.shards = [];
  if (!isFinalMatronPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = state.tick;
  g.waltzAt = -1;
  state.events.push('matron-defeated');
  // Every Reflection shatters; Mirror-struck echoes are freed.
  state.ghosts.forEach((gh, i) => {
    if (gh.alive && gh.strain === 'mirror') ctx.purify(i);
  });
};

/**
 * The Matron's turn, after every body, beam and arrow moved this tick: her
 * gaze, the volley, the shards, the Waltz, the Reflections, the beams into
 * her pools, and a Phase Break that landed this tick.
 */
export const stepMatron = (
  state: SimulationState,
  ctx: MatronContext
): void => {
  const g = state.matron;
  const power = matronPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = matronPhase(state.level, g.phase);
  if (!def) return;
  stepMatronOn(state, g, def, power, ctx);
};

/**
 * `stepMatron` for a given Matron (stage 146 brings its own; it settles
 * her `breakPending` itself before calling this).
 */
export const stepMatronOn = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  power: MirrorPower,
  ctx: MatronContext
): void => {
  if (g.broken || g.defeated) {
    g.clock += 1;
    return;
  }
  // Daily 69: the Ball replaces her campaign rules.
  if (def.ball) {
    stepBall(state, g, def, def.ball, power, ctx);
    if (state.status !== 'running') return;
    if (g.breakPending) phaseBreak(state, g, def, ctx);
    g.clock += 1;
    return;
  }
  stepGaze(state, g, def, power);
  if (g.clock >= def.openingTicks) stepCycle(state, g, def, power);
  stepShards(state, g, ctx);
  if (state.status !== 'running') return;
  if (g.waltzAt >= 0) {
    const left = g.waltzAt - g.clock;
    if (left === power.waltzTelegraph)
      state.events.push('matron-waltz-telegraph');
    if (left <= 0) {
      waltz(state, g, power);
      g.waltzAt = def.waltz ? g.waltzAt + def.waltz.every : -1;
    }
  }
  stepReflections(state, g, power, ctx);
  if (state.status !== 'running') return;
  stepPoolBeams(state, g, def);
  if (g.breakPending) phaseBreak(state, g, def, ctx);
  g.clock += 1;
};

/**
 * The Echo Vault in her hall: the echo she watches is held in her gaze, so
 * its head is no launch pad while it is in the air (a grounded one is still
 * a step). Without this one echo could stand west for her gaze, then run
 * east as your mount and you'd bank the P2 shot mid-vault, skipping the
 * Waltz. Read by `mountRuleFor` (simulation.ts) for every rider alike.
 */
export const matronHoldsMount = (
  state: SimulationState,
  body: ActorState
): boolean => {
  const g = state.matron;
  if (!g || g.broken || g.defeated) return false;
  return body.isGhost && body.ghostIndex === g.watched;
};

/** The mirror door on the dais opens once she shatters (last phase). */
export const matronExitOpen = (g: MatronState): boolean => g.defeated;

// ── Daily 69: the Ball ────────────────────────────────────────────────────
//
// Matron's Ball is her rehearsal remix (`MatronPhaseDef.ball`). Her gaze,
// volley, Waltz, pools and the Reflections' touch are off; instead:
// - **The dance card.** Bar k starts `openingTicks + (k − 1)·barTicks` into
//   the phase. On its downbeat she glides along her rail to the card's mark
//   for bar k; her x is the mirror axis.
// - **Partners.** Every clean echo has a glass partner at its mirror point
//   across her (2·x − its x, at its height). Partners weigh the plates that
//   take reflections (`SwitchDef.acceptsReflections`, `simulation.ts`) and
//   kill you on touch; they block nothing and arrows pass through them. A
//   Mirror-struck echo has taken its partner back (purified, it re-forms).
//   You have no partner: only echoes do.
// - **The lobbed shard.** `windupTicks` before each downbeat a ring is
//   painted at the feet of the echo nearest her (ties: the older); on the
//   downbeat the shard falls onto it and turns every echo above the ring
//   Mirror. You are never its target.
// - **The curtsy.** Her hand-mirrors are raised: a live beam reaching one
//   shatters it until the next downbeat, and both in one curtsy is the
//   `pair-strike` Phase Break. Her heart takes the spotlight: while every
//   spotlight plate is held, her first curtsy tick in an unarmoured bar
//   breaks a seal and armours the heart; with one seal left it transfixes
//   the heart instead, and a Resonance Arrow into it then is the
//   `transfix` Phase Break.
// - **The last bar.** With `bars` set, the phase fails once they have all
//   played and she still stands.
// Touching her, or her spotlight's beam, kills you and shatters an echo.

/** How far above its ring a falling shard still strikes an echo. */
const BALL_SHARD_FALL = 240;
/** The spotlight's beam: this far either side of her x. */
const BALL_SPOT_HALF = 6;

/** Her feet on the Ball's floor (her x is the dance's). */
export const ballFeet = (
  level: LevelDef,
  ball: MatronBallState,
  power: MirrorPower
): Point => ({ x: ball.x, y: matronFeet(level, power).y });

/** Her mark (x) in bar `bar` (from 1). */
export const ballMark = (def: MatronBallDef, bar: number): number => {
  const card = def.danceCard;
  return card[(Math.max(1, bar) - 1) % Math.max(1, card.length)] ?? 0;
};

/** The bar (from 1; 0 in the opening) and the tick in it (`c`). */
export const ballBeat = (
  g: MatronState,
  def: MatronPhaseDef,
  ball: MatronBallDef
): { bar: number; c: number } => {
  const t = g.clock - def.openingTicks;
  if (t < 0) return { bar: 0, c: t };
  return { bar: Math.floor(t / ball.barTicks) + 1, c: t % ball.barTicks };
};

/** She is curtsying (hand-mirrors raised, heart open to the spotlight). */
export const ballCurtsying = (
  g: MatronState,
  def: MatronPhaseDef,
  ball: MatronBallDef
): boolean => {
  const { bar, c } = ballBeat(g, def, ball);
  return (
    bar > 0 && c >= ball.curtsy.from && c < ball.curtsy.from + ball.curtsy.ticks
  );
};

/** Her heart is armoured (white) this bar: the bar after a spotlight hit. */
export const ballHeartArmoured = (
  g: MatronState,
  def: MatronPhaseDef,
  ball: MatronBallDef
): boolean => {
  const b = g.ball;
  const spot = ball.spotlight;
  if (!b || !spot) return false;
  const { bar } = ballBeat(g, def, ball);
  return bar > b.hitBar && bar <= b.hitBar + spot.armourBars;
};

/** Her heart is transfixed (it takes the final Resonance Arrow). */
export const ballTransfixed = (g: MatronState): boolean =>
  !g.broken && !g.defeated && g.clock < (g.ball?.transfixUntil ?? -1);

/** Her hand-mirrors (west, east) and heart-mirror this tick (world px). */
export const ballPoints = (
  level: LevelDef,
  b: MatronBallState,
  ball: MatronBallDef,
  power: MirrorPower
): { hands: [Point, Point] | null; heart: Point | null } => {
  const feet = ballFeet(level, b, power);
  const h = ball.hands;
  const s = ball.spotlight;
  return {
    hands: h
      ? [
          { x: feet.x - h.ahead, y: feet.y - h.up },
          { x: feet.x + h.ahead, y: feet.y - h.up },
        ]
      : null,
    heart: s ? { x: feet.x, y: feet.y - s.heart.up } : null,
  };
};

/**
 * Every clean echo's glass partner (top-left), mirrored across her x. None
 * outside the Ball, and none once the phase is won.
 */
export const ballPartners = (
  state: SimulationState
): Array<{ idx: number; x: number; y: number }> => {
  const g = state.matron;
  const b = g?.ball;
  if (!g || !b || g.broken || g.defeated) return [];
  return state.ghosts.flatMap((gh, i) =>
    gh.alive && gh.strain === 'none' && !gh.hijack
      ? [{ idx: i, x: 2 * b.x - gh.x - ACTOR_W, y: gh.y }]
      : []
  );
};

/** The echo nearest her (ties: the older), or -1. */
const nearestEcho = (state: SimulationState, x: number): number => {
  let best = -1;
  let bestD = Infinity;
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive) return;
    const d = Math.abs(gh.x + ACTOR_W / 2 - x);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
};

/** Distance² from point c to segment p–q. */
const segmentDist2 = (p: Point, q: Point, c: Point): number => {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len2 = dx * dx + dy * dy;
  const u =
    len2 > 0
      ? Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / len2))
      : 0;
  const ex = p.x + u * dx - c.x;
  const ey = p.y + u * dy - c.y;
  return ex * ex + ey * ey;
};

/** A body overlaps a box (inset `inset` px on the body). */
const bodyIn = (
  a: { x: number; y: number },
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inset: number
): boolean =>
  a.x + inset < x1 &&
  a.x + ACTOR_W - inset > x0 &&
  a.y + inset < y1 &&
  a.y + ACTOR_H - inset > y0;

/** Kills you or shatters an echo (her body, her spotlight's beam). */
const ballKill = (
  state: SimulationState,
  ctx: MatronContext,
  inBox: (a: ActorState) => boolean,
  what: string,
  reason: string
): void => {
  for (const gh of state.ghosts) {
    if (!gh.alive || !inBox(gh)) continue;
    ctx.endClone(gh, 'shattered');
    if (!gh.alive) {
      state.events.push(`clone-shattered:${gh.ghostIndex}:${what}`);
    }
  }
  if (state.player.alive && inBox(state.player)) {
    state.events.push(`matron-${what}:-1`);
    ctx.failRun('matron', reason);
  }
};

/** The shard lands on its ring: every echo above it turns Mirror. */
const landShard = (
  state: SimulationState,
  ring: { x: number; y: number },
  ball: MatronBallDef,
  ctx: MatronContext
): void => {
  const r = ball.shard.ringRadius;
  state.events.push(
    `matron-shard-land:${Math.round(ring.x)}:${Math.round(ring.y)}`
  );
  for (const gh of state.ghosts) {
    if (!gh.alive) continue;
    const cx = gh.x + ACTOR_W / 2;
    const bottom = gh.y + ACTOR_H;
    if (Math.abs(cx - ring.x) >= r + ACTOR_W / 2) continue;
    if (bottom > ring.y + 2 || bottom < ring.y - BALL_SHARD_FALL) continue;
    state.events.push(`matron-shard-hit:${gh.ghostIndex}`);
    if (gh.strain === 'none') {
      state.events.push(`matron-hex:${gh.ghostIndex}`);
      ctx.fracture(gh.ghostIndex, 'mirror');
    }
  }
};

/** The Ball's turn: glide, shard, curtsy, spotlight, and what touches her. */
const stepBall = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  ball: MatronBallDef,
  power: MirrorPower,
  ctx: MatronContext
): void => {
  const b = g.ball;
  if (!b) return;
  const { bar, c } = ballBeat(g, def, ball);
  b.bar = bar;
  // The last bar has played and she still stands.
  if (ball.bars !== undefined && bar > ball.bars) {
    state.events.push('matron-ball-over');
    ctx.failRun('matron', 'The music stopped: the Ball is over.');
    return;
  }
  if (bar > 0) {
    // She glides to this bar's mark from the last one.
    const to = ballMark(ball, bar);
    const from = bar > 1 ? ballMark(ball, bar - 1) : to;
    b.x =
      c >= ball.glideTicks ? to : from + ((to - from) * c) / ball.glideTicks;
    if (c === 0) {
      // The downbeat: the shard lands, the hand-mirrors grow back.
      if (b.ring) landShard(state, b.ring, ball, ctx);
      b.ring = null;
      b.hands = [false, false];
      state.events.push(`matron-downbeat:${bar}`);
    }
  }
  // The wind-up: a ring at the nearest echo's feet for the next downbeat.
  const ahead = g.clock + ball.shard.windupTicks - def.openingTicks;
  const next = ahead / ball.barTicks + 1;
  if (
    ahead >= 0 &&
    ahead % ball.barTicks === 0 &&
    (ball.bars === undefined || next <= ball.bars)
  ) {
    const target = nearestEcho(state, b.x);
    const gh = target >= 0 ? state.ghosts[target] : undefined;
    b.ring = gh ? { x: gh.x + ACTOR_W / 2, y: gh.y + ACTOR_H, target } : null;
    if (b.ring) state.events.push(`matron-ring:${target}`);
  }
  const feet = ballFeet(state.level, b, power);
  const pts = ballPoints(state.level, b, ball, power);
  const curtsy = ballCurtsying(g, def, ball);
  // The hand-mirrors: a live beam reaching a raised one shatters it.
  if (curtsy && pts.hands && ball.hands) {
    const r2 = ball.hands.radius * ball.hands.radius;
    const beams = liveBeams(state);
    pts.hands.forEach((hand, side) => {
      if (b.hands[side]) return;
      const hit = beams.find((path) =>
        path.some((p, k) => k > 0 && segmentDist2(path[k - 1]!, p, hand) <= r2)
      );
      if (!hit) return;
      b.hands[side] = true;
      state.events.push(`matron-hand:${side === 0 ? 'l' : 'r'}`);
    });
    if (b.hands[0] && b.hands[1] && def.phaseBreak.kind === 'pair-strike') {
      g.breakPending = true;
      state.events.push('matron-pair-strike');
    }
  }
  // The spotlight: on while its plates are held; a hit in a curtsy.
  const spot = ball.spotlight;
  if (spot && pts.heart) {
    b.lit = spot.plates.every((id) => Boolean(state.activeSwitches[id]));
    if (b.lit && curtsy && bar > b.hitBar + spot.armourBars) {
      b.hitBar = bar;
      if (g.sealsBroken < def.seals - 1) {
        g.sealsBroken += 1;
        state.events.push(`matron-spotlight:${bar}`);
      } else {
        b.transfixUntil = g.clock + spot.transfixTicks;
        state.events.push(`matron-transfix:${bar}`);
      }
    }
    if (b.lit) {
      const heartY = pts.heart.y;
      ballKill(
        state,
        ctx,
        (a) =>
          bodyIn(
            a,
            feet.x - BALL_SPOT_HALF,
            spot.railY,
            feet.x + BALL_SPOT_HALF,
            heartY,
            2
          ),
        'burned',
        'Burned by her spotlight!'
      );
      if (state.status !== 'running') return;
    }
  }
  // Her gown: touching it kills you and shatters an echo.
  const body = ball.body;
  ballKill(
    state,
    ctx,
    (a) =>
      bodyIn(
        a,
        feet.x - body.halfW,
        feet.y - body.h,
        feet.x + body.halfW,
        feet.y,
        2
      ),
    'touched',
    'Touched the Mirror Matron!'
  );
  if (state.status !== 'running') return;
  // A glass partner kills you on touch.
  const inset = power.reflectionInset;
  const partner = ballPartners(state).find((p) =>
    bodyIn(state.player, p.x, p.y, p.x + ACTOR_W, p.y + ACTOR_H, inset)
  );
  if (state.player.alive && partner) {
    state.events.push(`matron-reflected:-1:${partner.idx}`);
    ctx.failRun('matron', 'Touched a glass partner!');
  }
};

/**
 * One sub-step of a bow arrow in the Ball: her heart-mirror (a Resonance
 * Arrow while transfixed), her raised hand-mirrors and her gown (it snaps).
 * Partners let arrows through.
 */
const ballShotHit = (
  state: SimulationState,
  g: MatronState,
  def: MatronPhaseDef,
  ball: MatronBallDef,
  power: MirrorPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const b = g.ball;
  if (!b) return false;
  const pts = ballPoints(state.level, b, ball, power);
  const d2 = (p: Point): number =>
    (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
  const spot = ball.spotlight;
  if (spot && pts.heart && d2(pts.heart) <= spot.heart.radius ** 2) {
    if (shot.kind !== (def.heartArrow ?? 'resonance')) {
      return snap(state, shot, x, y, 'heart-kind');
    }
    if (!ballTransfixed(g) || def.phaseBreak.kind !== 'transfix') {
      return snap(state, shot, x, y, 'heart-shut');
    }
    g.breakPending = true;
    state.events.push(`matron-heart:${shot.owner}`);
    return true;
  }
  if (pts.hands && ball.hands && ballCurtsying(g, def, ball)) {
    const r2 = ball.hands.radius * ball.hands.radius;
    if (pts.hands.some((h) => d2(h) <= r2)) {
      return snap(state, shot, x, y, 'hand');
    }
  }
  const feet = ballFeet(state.level, b, power);
  if (
    Math.abs(x - feet.x) <= ball.body.coreW &&
    y >= feet.y - ball.body.h &&
    y <= feet.y
  ) {
    return snap(state, shot, x, y, 'gown');
  }
  return false;
};

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type MatronWait = {
  until:
    | 'windup'
    | 'exposed'
    | 'staggered'
    | 'telegraph'
    | 'waltzed'
    | 'calm'
    | 'defeated';
};

/** Whether a `waitForMatron` waypoint is done. */
export const matronWaitDone = (
  sim: SimulationState,
  w: MatronWait
): boolean => {
  const g = sim.matron;
  const def = g ? matronPhase(sim.level, g.phase) : null;
  const power = matronPower(sim.level);
  if (!g || !def || !power) return true;
  switch (w.until) {
    case 'windup':
      return matronMode(g, def, power) === 'windup';
    case 'exposed':
      return backFaceExposed(g, def, power);
    case 'staggered':
      return matronReeling(g);
    case 'telegraph':
      return waltzTelegraph(g, power) > 0;
    case 'waltzed':
      return g.waltzes > 0;
    case 'calm':
      return matronMode(g, def, power) === 'idle';
    case 'defeated':
      return g.defeated;
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const matronSealCount = (level: LevelDef): number =>
  (level.matron ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const matronSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.matron;
  if (!g) return [];
  return (state.level.matron ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const matronBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.matron;
  const def = g ? matronPhase(state.level, g.phase) : null;
  const power = matronPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    if (state.status === 'escaped') return say('defeated', 'Shattered');
    // Daily 69: the Ball's portal is under the east balcony.
    return def.ball
      ? say('vulnerable', 'The portal opens · under the east balcony!')
      : say('vulnerable', 'The mirror door opens · onto the dais!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  // Daily 69: the Ball's beat.
  if (def.ball && g.ball) {
    const ball = def.ball;
    const { bar, c } = ballBeat(g, def, ball);
    if (bar === 0) return say('calm', 'She takes the floor');
    if (ballTransfixed(g)) {
      const left = secs((g.ball.transfixUntil ?? 0) - g.clock);
      return say(
        'vulnerable',
        `Transfixed · ${left}s · Resonance into her heart`
      );
    }
    const of = ball.bars ? ` of ${ball.bars}` : '';
    if (ballCurtsying(g, def, ball)) {
      if (ball.hands)
        return say('vulnerable', `Bar ${bar}${of} · she curtsies`);
      return ballHeartArmoured(g, def, ball)
        ? say('windup', `Bar ${bar}${of} · curtsy · heart armoured`)
        : say('vulnerable', `Bar ${bar}${of} · curtsy · light her heart`);
    }
    const ring = g.ball.ring;
    if (ring) {
      return say(
        'windup',
        `Bar ${bar}${of} · a shard for echo ${ring.target + 1}`
      );
    }
    const next = ball.curtsy.from - c;
    return next > 0
      ? say('calm', `Bar ${bar}${of} · curtsy in ${secs(next)}s`)
      : say('calm', `Bar ${bar}${of} · next mark x ${ballMark(ball, bar + 1)}`);
  }
  const mode = matronMode(g, def, power);
  if (mode === 'staggered') {
    const left = secs(g.windowUntil - g.clock);
    return say(
      'vulnerable',
      def.phaseBreak.kind === 'heart'
        ? `Reeling · ${left}s · Resonance into the heartglass`
        : `Reeling · ${left}s · the pools are clouded`
    );
  }
  const waltzIn = waltzTelegraph(g, power);
  if (waltzIn > 0) return say('windup', `The Waltz in ${secs(waltzIn)}s`);
  if (mode === 'windup' || mode === 'cast') {
    return g.clock < g.armouredUntil
      ? say('windup', 'Shard Volley · back face armoured')
      : say('windup', 'Shard Volley · her back face glows');
  }
  if (mode === 'opening') return say('calm', 'She rises from the dais');
  const who =
    g.watched === -1 ? 'you' : g.watched >= 0 ? `echo ${g.watched + 1}` : '';
  return say('calm', who ? `Watching ${who}` : 'Watching the hall');
};
