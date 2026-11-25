import type { MagnetPower } from './bosses';
import {
  chainHolderPoint,
  chainTargetPoint,
  tearChainOff,
  type ShacklePoint,
} from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import {
  crateInField,
  groundRodsHeld,
  magnetSteer,
  shotPassedWithin,
  stepMagnetCrates,
  tearUntiedChains,
  type MagnetCrates,
  type MagnetField,
  type MagnetPolarity,
} from './magnetism';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 51 · The Magnet Prior (the Storm-Engine Belfry's finale). His power
 * is `magnetism` (`bosses.ts`); the iron rules are in `magnetism.ts`; this
 * module holds his schedule, keeper, nails and grounding, one phase per
 * segment:
 * - **Polarity** is a tick schedule per phase (`cycle`): neutral, attract
 *   (he breathes in) or repel (he breathes out), each pulse warned
 *   `telegraph` ticks ahead. In a pulse his field pulls or flings iron
 *   crates, tears untied chains and bends arrows near his keeper.
 * - **Nails**: each repel bursts 8 nails from his chest along the compass
 *   lines (360 px/s, 720 px). They kill you, shoot echoes, and snap on
 *   stone, crates and cages. His orbiting nails (`shield`) snap arrows
 *   near his chest while they're up.
 * - **Keeper** (the bar across his magnet's poles): bare in the attract
 *   (P1–P2) or while grounded (P3). A Stun Arrow through it staggers him
 *   120 ticks; a 240-tick white rim follows. What a stagger breaks:
 *   - `coordinated` (P1): one seal, never the last; a second archer's
 *     arrow (another owner) through the keeper while he's staggered breaks
 *     the rest. One archer's second arrow snaps.
 *   - `takedown` (P2): arrows break at most `seals − takedownSeals`; an
 *     iron crate that **entered his field while he was staggered** and
 *     hits him at ≥ 240 px/s breaks the rest.
 *   - `arrow` (P3): one hit breaks every seal.
 * - **Grounding rods** (P3, `groundRods`): with every rod's plate held by a
 *   live body during a pulse, copper arcs climb for `arcTicks`, then his
 *   field collapses (no pulses, nails down, keeper bare) for up to
 *   `groundTicks`, or until a plate is let go; then the rods overheat for
 *   `cooldownTicks`.
 * - **Body**: lethal to touch; solid to crates; hooks clank off it.
 * Pure functions of the phase tick and the run's state, so the server
 * replays a clear exactly. Spec: plans/campaign/bosses/magnet-prior.md and
 * stages/stage_051.md.
 */

/** His clanking body, published as a non-hookable shackle point. */
export const MAGNET_PRIOR_BODY = 'magnet-prior-body';

/** One phase of the fight (one segment of the chamber). */
export type MagnetPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  seals: number;
  /** What breaks the phase's last seal (see the module notes). */
  phaseBreak: 'coordinated' | 'takedown' | 'arrow';
  /** P2: seals the crate takedown breaks. */
  takedownSeals?: number;
  /** His body centre x and feet y (hovering: the hem). */
  at: Point;
  /** He hovers: crates slide under him and stop there. */
  hover?: boolean;
  /** The polarity schedule: from each tick on, this polarity (repeats). */
  cycle: Array<[number, MagnetPolarity]>;
  cycleTicks: number;
  /** His field's reach in x (else the power's). */
  fieldPx?: number;
  /** Arrows feel him this close to his keeper, turning this fast. */
  steerPx?: number;
  steerDegPerTick?: number;
  /** When his orbiting nails snap arrows near his chest. */
  shield?: 'none' | 'notAttract' | 'always';
  /** When his keeper is bare: in the attract, or only while grounded. */
  exposed: 'attract' | 'grounded';
  /**
   * Scuffed floor (presentation): spans of body-centre x where a 45° arrow
   * loosed from the floor reaches his keeper.
   */
  marks?: Array<[number, number]>;
  /** Grounding rods (ids in `LevelDef.groundRods`) that collapse his field. */
  groundRods?: string[];
  /** Pieces (platforms, crates, posts, rings, braces, racks, rods) of this phase only. */
  layer: string[];
  quiver?: QuiverDef;
  /** Daily 48's rehearsal: his field breathes in halves (`MagnetHalvesDef`). */
  halves?: MagnetHalvesDef;
};

/**
 * Daily 48 · Prior's Pull: his field breathes in two halves split at his x,
 * each on its own schedule (`cycle` is the west's). A half's pulse moves
 * crates, tears untied chains and bends arrows on its side only. An
 * in-breath reaches the floor only while a body has stood on the pylon's
 * copper cap since it began (`capSwitch`); else it's lost for that pulse.
 * Iron crates drawn against the pylon's faces hold `slamSeals` seals open
 * each, until a throw flings them out; with every crate in at once they
 * sink into the pylon and his nail halo cracks (seals − 1 broken). Then a
 * Stun Arrow through his gem from a half that is breathing in breaks the
 * last seal. His halo snaps arrows near his chest until it cracks. Nails,
 * staggers and grounding rods are off.
 */
export type MagnetHalvesDef = {
  /** The east half's schedule, on the same `cycleTicks`. */
  east: Array<[number, MagnetPolarity]>;
  /** Both halves are calm before this tick. */
  from?: number;
  /** An in-breath draws only while this plate has been held since it began. */
  capSwitch?: string;
  /** The pylon (a platform id) whose faces the crates are drawn into. */
  pylon: string;
  /** The iron crates that crack his halo by resting in the pylon together. */
  crates: string[];
  /** Seals each crate holds open while it rests in the pylon. */
  slamSeals: number;
};

export type MagnetHalfState = {
  scheduled: MagnetPolarity;
  at: number;
  /** Its in-breath reaches the floor (the cap was held since it began). */
  drawn: boolean;
};

export type MagnetHalvesState = {
  west: MagnetHalfState;
  east: MagnetHalfState;
  /** Crates resting against a pylon face now. */
  home: Record<string, boolean>;
  /** Every crate was in at once: they sank and his halo cracked. */
  cracked: boolean;
};

export type MagnetGround = 'idle' | 'arcing' | 'grounded' | 'overheat';

export type MagnetNail = {
  id: number;
  x: number;
  y: number;
  /** px per tick. */
  dx: number;
  dy: number;
  travelled: number;
};

export type MagnetPriorState = {
  phase: number;
  /** Body centre x and feet y. */
  x: number;
  feet: number;
  /** His field this tick (neutral while grounded). */
  polarity: MagnetPolarity;
  /** What his schedule says this tick, and when that began. */
  scheduled: MagnetPolarity;
  pulseAt: number;
  sealsBroken: number;
  staggerAt: number;
  staggerOwner: number;
  ground: MagnetGround;
  groundAt: number;
  /** Each iron crate's slide (px/s). */
  crateVx: MagnetCrates;
  /** Each crate inside his field last tick; and whether it came in while he was staggered. */
  crateIn: Record<string, boolean>;
  crateCharged: Record<string, boolean>;
  nails: MagnetNail[];
  nextNailId: number;
  lastKillAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 48: each half's pulse, the crates in the pylon, the halo. */
  halves?: MagnetHalvesState;
};

export type MagnetPriorContext = {
  actorWidth: number;
  actorHeight: number;
  solidPlatforms: PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

type Box = { x: number; y: number; w: number; h: number };

const S = Math.SQRT1_2;
/** The 8 compass lines, east first, clockwise on screen. */
export const NAIL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [S, S],
  [0, 1],
  [-S, S],
  [-1, 0],
  [-S, -S],
  [0, -1],
  [S, -S],
];
const NAIL_SUBSTEPS = 3;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's magnetism power, if the Magnet Prior runs it. */
export const magnetPriorPower = (level: LevelDef): MagnetPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'magnetism' && level.magnetPrior?.length ? p : null;
};

export const magnetPriorPhase = (
  level: LevelDef,
  phase: number
): MagnetPhaseDef | null => level.magnetPrior?.[phase] ?? null;

export const isFinalMagnetPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.magnetPrior?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates, posts, rings, braces, racks and grounding rods (plus what belongs
 * to no layer), and the phase's quiver. Other chambers come back unchanged.
 */
export const magnetPriorPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.magnetPrior;
  if (!phases || phases.length === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  const layered = new Set(phases.flatMap((p) => p.layer));
  const mine = new Set(phases[segment]?.layer ?? []);
  const keep = (item: { id: string }): boolean =>
    !layered.has(item.id) || mine.has(item.id);
  const quiver = phases[segment]?.quiver;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    crates: level.crates.filter(keep),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.braces ? { braces: level.braces.filter(keep) } : {}),
    ...(level.racks ? { racks: level.racks.filter(keep) } : {}),
    ...(level.groundRods ? { groundRods: level.groundRods.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createMagnetPriorState = (
  level: LevelDef,
  segment: number
): MagnetPriorState | null => {
  const def = magnetPriorPhase(level, segment);
  if (!magnetPriorPower(level) || !def) return null;
  return {
    phase: segment,
    x: def.at.x,
    feet: def.at.y,
    polarity: 'neutral',
    scheduled: 'neutral',
    pulseAt: 0,
    sealsBroken: 0,
    staggerAt: -1,
    staggerOwner: -2,
    ground: 'idle',
    groundAt: -1,
    crateVx: {},
    crateIn: {},
    crateCharged: {},
    nails: [],
    nextNailId: 1,
    lastKillAt: -1,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    ...(def.halves
      ? {
          halves: {
            west: { scheduled: 'neutral', at: 0, drawn: false },
            east: { scheduled: 'neutral', at: 0, drawn: false },
            home: {},
            cracked: false,
          },
        }
      : {}),
  };
};

// ── His schedule ──────────────────────────────────────────────────────────

const scheduleOf = (
  cycle: ReadonlyArray<[number, MagnetPolarity]>,
  cycleTicks: number,
  tick: number
): MagnetPolarity => {
  const n = Math.max(1, cycleTicks);
  const m = ((tick % n) + n) % n;
  let p: MagnetPolarity = 'neutral';
  for (const [at, pol] of cycle) if (m >= at) p = pol;
  return p;
};

/**
 * What one half's schedule says on a phase tick (daily 48; −1 west, 1
 * east). Without halves, the whole field's schedule.
 */
export const halfSchedule = (
  def: MagnetPhaseDef,
  side: -1 | 1,
  tick: number
): MagnetPolarity => {
  const h = def.halves;
  if (!h) return scheduleOf(def.cycle, def.cycleTicks, tick);
  if (tick < (h.from ?? 0)) return 'neutral';
  return scheduleOf(side < 0 ? def.cycle : h.east, def.cycleTicks, tick);
};

/** What his schedule says on a phase tick (with halves: whichever half pulses). */
export const scheduledPolarity = (
  def: MagnetPhaseDef,
  tick: number
): MagnetPolarity => {
  if (!def.halves) return scheduleOf(def.cycle, def.cycleTicks, tick);
  const w = halfSchedule(def, -1, tick);
  return w !== 'neutral' ? w : halfSchedule(def, 1, tick);
};

/** Which half pulses on a tick (−1 west, 1 east), or null (calm, or no halves). */
export const pulsingHalf = (
  def: MagnetPhaseDef,
  tick: number
): -1 | 1 | null => {
  if (!def.halves) return null;
  if (halfSchedule(def, -1, tick) !== 'neutral') return -1;
  return halfSchedule(def, 1, tick) !== 'neutral' ? 1 : null;
};

/** A pulse's identity on a tick: its polarity (and half), or 'neutral'. */
const pulseKey = (def: MagnetPhaseDef, tick: number): string => {
  const p = scheduledPolarity(def, tick);
  const side = pulsingHalf(def, tick);
  return side === null ? p : `${p}:${side}`;
};

/**
 * The next pulse to start after `tick` (within one cycle), or null. With
 * halves (daily 48), also the half it pulses.
 */
export const nextMagnetPulse = (
  def: MagnetPhaseDef,
  tick: number
): { at: number; polarity: MagnetPolarity; side?: -1 | 1 } | null => {
  let prev = pulseKey(def, tick);
  for (let k = 1; k <= def.cycleTicks; k += 1) {
    const key = pulseKey(def, tick + k);
    if (key !== prev && key !== 'neutral') {
      const side = pulsingHalf(def, tick + k);
      return {
        at: tick + k,
        polarity: scheduledPolarity(def, tick + k),
        ...(side === null ? {} : { side }),
      };
    }
    prev = key;
  }
  return null;
};

/**
 * The pulse being warned of (its last `telegraph` ticks): which, and how
 * far along the warning is (0 → 1), or null. Grounded, nothing is warned.
 */
export const magnetTelegraph = (
  state: SimulationState
): {
  polarity: MagnetPolarity;
  ticksLeft: number;
  progress: number;
  /** Daily 48: the half it will pulse (null: the whole field). */
  side: -1 | 1 | null;
} | null => {
  const m = state.magnetPrior;
  const power = magnetPriorPower(state.level);
  const def = m ? magnetPriorPhase(state.level, m.phase) : null;
  if (!m || !power || !def || m.ground === 'grounded') return null;
  const next = nextMagnetPulse(def, state.tick);
  if (!next) return null;
  const left = next.at - state.tick;
  if (left > power.telegraph) return null;
  return {
    polarity: next.polarity,
    ticksLeft: left,
    progress: 1 - left / power.telegraph,
    side: next.side ?? null,
  };
};

// ── His body, keeper and field ────────────────────────────────────────────

type Body = Pick<MagnetPriorState, 'x' | 'feet'>;

/** His habit: lethal to touch, solid to crates. */
export const magnetPriorBox = (m: Body, power: MagnetPower): Box => ({
  x: m.x - power.bodyW / 2,
  y: m.feet - power.bodyH,
  w: power.bodyW,
  h: power.bodyH,
});

/** The keeper: the bar across his magnet's poles (his weak point). */
export const magnetPriorKeeper = (m: Body, power: MagnetPower): Point => ({
  x: m.x,
  y: m.feet - power.keeper.up,
});

/** His chest: where the nails burst from, the centre of their orbit. */
export const magnetPriorChest = (m: Body, power: MagnetPower): Point => ({
  x: m.x,
  y: m.feet - power.chestUp,
});

export const magnetPriorStaggered = (
  m: MagnetPriorState,
  power: MagnetPower,
  tick: number
): boolean => m.staggerAt >= 0 && tick - m.staggerAt < power.staggerTicks;

/** The white rim after a stagger. */
export const magnetPriorRim = (
  m: MagnetPriorState,
  power: MagnetPower,
  tick: number
): boolean =>
  m.staggerAt >= 0 &&
  tick - m.staggerAt >= power.staggerTicks &&
  tick - m.staggerAt < power.staggerTicks + power.staggerCooldownTicks;

/** His keeper is bare: in the attract (P1–P2) or while grounded (P3). */
export const magnetPriorExposed = (
  m: MagnetPriorState,
  def: MagnetPhaseDef
): boolean =>
  !m.broken &&
  !m.defeated &&
  // Daily 48: his gem, once the halo cracks, faces a half breathing in.
  (def.halves && !m.halves?.cracked
    ? false
    : def.exposed === 'grounded'
      ? m.ground === 'grounded'
      : m.polarity === 'attract');

/** His orbiting nails snap arrows near his chest. */
export const magnetPriorShieldUp = (
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  power: MagnetPower,
  tick: number
): boolean => {
  if (m.broken || m.defeated || magnetPriorStaggered(m, power, tick)) {
    return false;
  }
  // Daily 48: his nail halo stands until both crates crack it.
  if (def.halves) return !m.halves?.cracked;
  if (def.shield === 'always') return m.ground !== 'grounded';
  if (def.shield === 'notAttract') return m.polarity !== 'attract';
  return false;
};

/** His field this tick (also the client's rings and nail lines). */
export const magnetPriorField = (
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  power: MagnetPower,
  polarity: MagnetPolarity = m.polarity
): MagnetField => ({
  x: m.x,
  polarity,
  fieldPx: def.fieldPx ?? power.fieldPx,
  pole: magnetPriorKeeper(m, power),
  steerPx: def.steerPx ?? power.arrowSteerPx,
  steerDegPerTick: def.steerDegPerTick ?? power.steerDegPerTick,
  crate: {
    accel: power.crateAccelPxPerSec2 / 60,
    max: power.crateMaxPxPerSec,
    repel: power.repelPxPerSec,
    friction: power.crateFrictionPxPerSec2 / 60,
    lethal: power.crateLethalPxPerSec,
  },
  body: def.hover ? null : magnetPriorBox(m, power),
  hover: Boolean(def.hover),
});

const inBox = (x: number, y: number, b: Box): boolean =>
  x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;

const nailBlocked = (
  state: SimulationState,
  platforms: readonly PlatformDef[],
  x: number,
  y: number
): boolean =>
  platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      !p.solidFor &&
      inBox(x, y, { x: p.x, y: p.y, w: p.width, h: p.height })
  ) ||
  state.crates.some((c) =>
    inBox(x, y, { x: c.x, y: c.y, w: c.size, h: c.size })
  );

/**
 * Where a nail fired along compass line `dir` would stop (stone, a crate,
 * its range): the client's faint guide during the repel's telegraph.
 */
export const magnetNailPath = (
  state: SimulationState,
  platforms: readonly PlatformDef[],
  dir: number
): Point | null => {
  const m = state.magnetPrior;
  const power = magnetPriorPower(state.level);
  const d = NAIL_DIRS[dir];
  if (!m || !power || !d) return null;
  const o = magnetPriorChest(m, power);
  const worldW = Math.max(960, state.level.width ?? 960);
  for (let s = 0; s <= power.nails.rangePx; s += 2) {
    const x = o.x + d[0] * s;
    const y = o.y + d[1] * s;
    if (x < 0 || x > worldW || y < -40 || y > 600) return { x, y };
    if (nailBlocked(state, platforms, x, y)) return { x, y };
  }
  return {
    x: o.x + d[0] * power.nails.rangePx,
    y: o.y + d[1] * power.nails.rangePx,
  };
};

// ── His turn ──────────────────────────────────────────────────────────────

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Kills a body: you fail, an echo is shot. */
const kill = (
  state: SimulationState,
  m: MagnetPriorState,
  ctx: MagnetPriorContext,
  a: ActorState,
  reason: string
): void => {
  if (!a.alive) return;
  if (a.isGhost) {
    ctx.endClone(a, 'shot');
    // An Aegis may take it: then the echo lives on.
    if (!a.alive) {
      state.events.push(`clone-shot:${a.ghostIndex}:magnet-prior`);
    }
  } else {
    ctx.failRun('magnet', reason);
  }
  if (!a.alive) m.lastKillAt = state.tick;
};

const phaseBreak = (state: SimulationState, m: MagnetPriorState): void => {
  m.nails = [];
  if (!isFinalMagnetPhase(state.level, m.phase)) {
    m.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${m.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: the keeper cracks, the magnet splits, the door unlocks.
  m.defeated = true;
  m.defeatedAt = state.tick;
  m.polarity = 'neutral';
  state.events.push('magnet-defeated');
};

/** The grounding rods' clock (P3): arcs, grounded, overheated, cool. */
const stepGrounding = (
  state: SimulationState,
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  power: MagnetPower,
  ctx: MagnetPriorContext
): void => {
  const rods = def.groundRods ?? [];
  if (rods.length === 0) return;
  const t = state.tick;
  const g = power.ground;
  const held = groundRodsHeld(state, rods, ctx.actorWidth, ctx.actorHeight);
  if (m.ground === 'overheat' && t - m.groundAt >= g.cooldownTicks) {
    m.ground = 'idle';
    m.groundAt = t;
    state.events.push('magnet-rods-cool');
  }
  if (m.ground === 'idle' && held && m.scheduled !== 'neutral') {
    // Copper only shorts a live field: the arcs climb during a pulse.
    m.ground = 'arcing';
    m.groundAt = t;
    state.events.push('magnet-arcing');
  } else if (m.ground === 'arcing') {
    if (!held) {
      m.ground = 'idle';
      m.groundAt = t;
      state.events.push('magnet-arcs-lost');
    } else if (t - m.groundAt >= g.arcTicks) {
      m.ground = 'grounded';
      m.groundAt = t;
      m.nails = [];
      state.events.push('magnet-grounded');
    }
  } else if (m.ground === 'grounded') {
    if (!held || t - m.groundAt >= g.groundTicks) {
      m.ground = 'overheat';
      m.groundAt = t;
      state.events.push(`magnet-overheat:${held ? 'time' : 'released'}`);
    }
  }
};

/** The repel's burst: 8 nails out of his chest. */
const fireNails = (
  state: SimulationState,
  m: MagnetPriorState,
  power: MagnetPower
): void => {
  const o = magnetPriorChest(m, power);
  const v = power.nails.pxPerSec / 60;
  const n = Math.min(power.nails.count, NAIL_DIRS.length);
  for (let i = 0; i < n; i += 1) {
    const d = NAIL_DIRS[i]!;
    m.nails.push({
      id: m.nextNailId,
      x: o.x,
      y: o.y,
      dx: d[0] * v,
      dy: d[1] * v,
      travelled: 0,
    });
    m.nextNailId += 1;
  }
  state.events.push('magnet-nails');
};

/** Nails fly: they kill bodies they touch and snap on stone and crates. */
const stepNails = (
  state: SimulationState,
  m: MagnetPriorState,
  power: MagnetPower,
  ctx: MagnetPriorContext
): void => {
  const kept: MagnetNail[] = [];
  const worldW = Math.max(960, state.level.width ?? 960);
  for (const nail of m.nails) {
    let done = false;
    for (let s = 0; s < NAIL_SUBSTEPS && !done; s += 1) {
      nail.x += nail.dx / NAIL_SUBSTEPS;
      nail.y += nail.dy / NAIL_SUBSTEPS;
      nail.travelled +=
        Math.sqrt(nail.dx * nail.dx + nail.dy * nail.dy) / NAIL_SUBSTEPS;
      for (const a of [state.player, ...state.ghosts]) {
        if (!a.alive) continue;
        const box = { x: a.x, y: a.y, w: ctx.actorWidth, h: ctx.actorHeight };
        if (!inBox(nail.x, nail.y, box)) continue;
        kill(state, m, ctx, a, 'Pinned by the Magnet Prior’s nails!');
        if (state.status !== 'running') return;
        done = true;
        break;
      }
      if (done) break;
      if (nailBlocked(state, ctx.solidPlatforms, nail.x, nail.y)) {
        state.events.push(
          `magnet-nail-snap:${Math.round(nail.x)}:${Math.round(nail.y)}`
        );
        done = true;
        break;
      }
      if (
        nail.travelled >= power.nails.rangePx ||
        nail.x < -40 ||
        nail.x > worldW + 40 ||
        nail.y < -80 ||
        nail.y > 620
      ) {
        done = true;
      }
    }
    if (!done) kept.push(nail);
  }
  m.nails = kept;
};

/**
 * An arrow through his keeper: it staggers him and breaks seals if the
 * keeper is bare (see the module notes), else it snaps.
 */
const keeperHit = (
  state: SimulationState,
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  power: MagnetPower,
  shot: ShotState
): void => {
  const t = state.tick;
  const owner = shot.owner;
  const snap = (reason: string): void => {
    state.events.push(`magnet-snap:${reason}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`);
  };
  if (shot.kind !== 'stun') {
    snap('iron');
    return;
  }
  if (magnetPriorStaggered(m, power, t)) {
    // P1: a second archer's arrow while he's staggered breaks the rest.
    if (def.phaseBreak === 'coordinated' && owner !== m.staggerOwner) {
      m.sealsBroken = def.seals;
      state.events.push(`magnet-strike:${owner}:${m.staggerOwner}`);
      phaseBreak(state, m);
      return;
    }
    snap('staggered');
    return;
  }
  if (magnetPriorRim(m, power, t)) {
    snap('rim');
    return;
  }
  if (!magnetPriorExposed(m, def)) {
    snap('closed');
    return;
  }
  m.staggerAt = t;
  m.staggerOwner = owner;
  const cap =
    def.phaseBreak === 'arrow'
      ? def.seals
      : def.phaseBreak === 'takedown'
        ? def.seals - (def.takedownSeals ?? 2)
        : def.seals - 1;
  m.sealsBroken = Math.max(
    m.sealsBroken,
    Math.min(cap, m.sealsBroken + (def.phaseBreak === 'arrow' ? def.seals : 1))
  );
  state.events.push(`magnet-stagger:${owner}:${m.sealsBroken}`);
  if (m.sealsBroken >= def.seals) phaseBreak(state, m);
};

/** Arrows near him: keeper hits, the nail shield, then his pull. */
const stepArrows = (
  state: SimulationState,
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  power: MagnetPower,
  field: MagnetField
): void => {
  const t = state.tick;
  const key = magnetPriorKeeper(m, power);
  const chest = magnetPriorChest(m, power);
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    if (m.broken || m.defeated) {
      kept.push(shot);
      continue;
    }
    if (shotPassedWithin(shot, key, power.keeper.radius)) {
      keeperHit(state, m, def, power, shot);
      continue;
    }
    if (
      magnetPriorShieldUp(m, def, power, t) &&
      shotPassedWithin(shot, chest, power.shieldPx)
    ) {
      state.events.push(`magnet-snap:nails:${shot.owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
      continue;
    }
    const did = magnetSteer(field, shot);
    if (did === 'flung') state.events.push(`magnet-fling:${shot.id}`);
    kept.push(shot);
  }
  state.shots = kept;
};

/** Iron crates: who came into his field while he was staggered. */
const trackCrates = (
  state: SimulationState,
  m: MagnetPriorState,
  field: MagnetField,
  staggered: boolean
): void => {
  for (const c of state.crates) {
    const inside = crateInField(field, c);
    const was = m.crateIn[c.id];
    if (was === undefined) {
      m.crateIn[c.id] = inside;
      continue;
    }
    if (inside && !was) {
      m.crateCharged[c.id] = staggered;
      state.events.push(`magnet-crate-in:${c.id}:${staggered ? 1 : 0}`);
    } else if (!inside) {
      m.crateCharged[c.id] = false;
    }
    m.crateIn[c.id] = inside;
  }
};

/**
 * One half's field now (daily 48): its pulse, but a pull lost for want of
 * a body on the cap is calm. Without halves, the whole field's polarity.
 */
export const magnetHalfPolarity = (
  m: MagnetPriorState,
  side: -1 | 1
): MagnetPolarity => {
  const half = m.halves ? (side < 0 ? m.halves.west : m.halves.east) : null;
  if (!half) return m.polarity;
  return half.scheduled === 'attract' && !half.drawn
    ? 'neutral'
    : half.scheduled;
};

/** A crate resting flush against one of the pylon's faces. */
const againstPylon = (
  c: { x: number; y: number; size: number },
  p: PlatformDef
): boolean =>
  c.y < p.y + p.height &&
  c.y + c.size > p.y &&
  (Math.abs(c.x + c.size - p.x) <= 0.5 ||
    Math.abs(c.x - (p.x + p.width)) <= 0.5);

/** His lethal habit, and his body for the chain (hooks clank off it). */
const stepPriorBody = (
  state: SimulationState,
  m: MagnetPriorState,
  power: MagnetPower,
  ctx: MagnetPriorContext
): void => {
  const box = magnetPriorBox(m, power);
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const ab = { x: a.x, y: a.y, w: ctx.actorWidth, h: ctx.actorHeight };
    if (overlaps(ab, box)) kill(state, m, ctx, a, 'Touched the Magnet Prior!');
    if (state.status !== 'running') return;
  }
  state.shackles = [
    {
      id: MAGNET_PRIOR_BODY,
      x: m.x,
      y: m.feet - power.bodyH / 2,
      hookable: false,
      catchBox: box,
    },
  ];
};

/**
 * Daily 48's turn (`MagnetHalvesDef`): each half's schedule and whether its
 * in-breath is drawn through the cap, its pull on chains, crates and
 * arrows, the crates in the pylon, the halo, his gem and his body.
 */
const stepMagnetHalves = (
  state: SimulationState,
  m: MagnetPriorState,
  def: MagnetPhaseDef,
  h: MagnetHalvesDef,
  hs: MagnetHalvesState,
  power: MagnetPower,
  ctx: MagnetPriorContext
): void => {
  const t = state.tick;
  const capHeld =
    h.capSwitch === undefined || Boolean(state.activeSwitches[h.capSwitch]);
  const halves = [
    [-1, hs.west, 'W'],
    [1, hs.east, 'E'],
  ] as const;
  for (const [side, half, tag] of halves) {
    const sched = halfSchedule(def, side, t);
    if (sched !== half.scheduled || t === 0) {
      half.scheduled = sched;
      half.at = t;
      half.drawn = sched === 'attract' && capHeld;
      if (sched === 'attract' && !capHeld) {
        state.events.push(`magnet-draw-lost:${tag}`);
      } else if (sched !== 'neutral') {
        state.events.push(`magnet-pulse:${sched}:${tag}`);
      }
    } else if (half.drawn && !capHeld) {
      // The cap emptied: this in-breath goes to the air.
      half.drawn = false;
      state.events.push(`magnet-draw-lost:${tag}`);
    }
  }
  const west = magnetHalfPolarity(m, -1);
  const east = magnetHalfPolarity(m, 1);
  const scheduled =
    hs.west.scheduled !== 'neutral' ? hs.west.scheduled : hs.east.scheduled;
  if (scheduled !== m.scheduled || t === 0) {
    m.scheduled = scheduled;
    m.pulseAt = t;
  }
  m.polarity = west !== 'neutral' ? west : east;
  const field = (side: -1 | 1, polarity: MagnetPolarity): MagnetField => ({
    ...magnetPriorField(m, def, power, polarity),
    body: null,
    hover: false,
    side,
  });
  const fields = [field(-1, west), field(1, east)] as const;
  const fieldAt = (x: number): MagnetField => (x < m.x ? fields[0] : fields[1]);

  // Untied chains in a pulsing half are torn away; tied ones hold.
  for (const f of fields) {
    const torn = tearUntiedChains(
      state,
      f,
      (c) => chainHolderPoint(state, c),
      (c) => (c.target ? chainTargetPoint(state, c.target) : null)
    );
    for (const c of torn) {
      state.events.push(
        `magnet-tore:${c.owner}:${Math.round(c.x)}:${Math.round(c.y)}`
      );
    }
  }

  // Iron crates, each moved by its own half.
  for (const f of fields) {
    stepMagnetCrates(state, f, m.crateVx, ctx.solidPlatforms, {
      actorWidth: ctx.actorWidth,
      actorHeight: ctx.actorHeight,
      crush: (a) => kill(state, m, ctx, a, 'Crushed by a flying iron crate!'),
    });
    if (state.status !== 'running') return;
  }

  // Crates in the pylon hold seals open; all at once, they sink.
  const pylon = state.level.platforms.find((p) => p.id === h.pylon);
  if (pylon && !hs.cracked) {
    let inside = 0;
    for (const id of h.crates) {
      const c = state.crates.find((k) => k.id === id);
      const home = c !== undefined && againstPylon(c, pylon);
      if (home !== Boolean(hs.home[id])) {
        state.events.push(`${home ? 'magnet-home' : 'magnet-out'}:${id}`);
      }
      hs.home[id] = home;
      if (home) inside += 1;
    }
    m.sealsBroken = Math.min(def.seals - 1, inside * h.slamSeals);
    if (h.crates.length > 0 && inside === h.crates.length) {
      hs.cracked = true;
      m.sealsBroken = def.seals - 1;
      const sunk = new Set(h.crates);
      for (const c of [...(state.chain?.chains ?? [])]) {
        if (c.target?.kind === 'crate' && sunk.has(c.target.id)) {
          tearChainOff(state, c);
        }
      }
      state.crates = state.crates.filter((c) => !sunk.has(c.id));
      for (const id of sunk) delete m.crateVx[id];
      state.events.push('magnet-cracked');
    }
  }

  // Arrows: his gem, his nail halo, then the pull of the half they're in.
  const key = magnetPriorKeeper(m, power);
  const chest = magnetPriorChest(m, power);
  const kept: ShotState[] = [];
  let broke = false;
  for (const shot of state.shots) {
    if (broke) {
      kept.push(shot);
      continue;
    }
    // The half it flew from this tick.
    const from = fieldAt(shot.x - shot.vx / 60);
    if (shotPassedWithin(shot, key, power.keeper.radius)) {
      const why =
        shot.kind !== 'stun'
          ? 'iron'
          : !hs.cracked
            ? 'nails'
            : from.polarity !== 'attract'
              ? 'closed'
              : null;
      if (why) {
        state.events.push(`magnet-snap:${why}:${shot.owner}`);
        state.events.push(
          `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
        );
        continue;
      }
      m.sealsBroken = def.seals;
      m.staggerAt = t;
      m.staggerOwner = shot.owner;
      state.events.push(`magnet-stagger:${shot.owner}:${m.sealsBroken}`);
      broke = true;
      continue;
    }
    if (!hs.cracked && shotPassedWithin(shot, chest, power.shieldPx)) {
      state.events.push(`magnet-snap:nails:${shot.owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
      continue;
    }
    const did = magnetSteer(fieldAt(shot.x), shot);
    if (did === 'flung') state.events.push(`magnet-fling:${shot.id}`);
    kept.push(shot);
  }
  state.shots = kept;
  if (broke) {
    // The gem breaks: the last seal, and he falls.
    phaseBreak(state, m);
    state.shackles = [];
    return;
  }

  stepPriorBody(state, m, power, ctx);
};

/**
 * The Magnet Prior's turn, after every body, chain and arrow moved this
 * tick: his schedule, the rods, his pull on chains, crates and arrows, his
 * nails, his lethal body, and his body for the chain.
 */
export const stepMagnetPrior = (
  state: SimulationState,
  ctx: MagnetPriorContext
): void => {
  const m = state.magnetPrior;
  const power = magnetPriorPower(state.level);
  if (!m || !power || state.status !== 'running') return;
  const def = magnetPriorPhase(state.level, m.phase);
  if (!def) return;
  if (m.broken || m.defeated) {
    state.shackles = [];
    return;
  }
  if (def.halves && m.halves) {
    stepMagnetHalves(state, m, def, def.halves, m.halves, power, ctx);
    return;
  }
  const t = state.tick;

  // The schedule, the rods, then the field this tick.
  const scheduled = scheduledPolarity(def, t);
  if (scheduled !== m.scheduled || t === 0) {
    m.scheduled = scheduled;
    m.pulseAt = t;
  }
  stepGrounding(state, m, def, power, ctx);
  const polarity: MagnetPolarity =
    m.ground === 'grounded' ? 'neutral' : scheduled;
  if (polarity !== m.polarity) {
    m.polarity = polarity;
    if (polarity !== 'neutral') {
      state.events.push(`magnet-pulse:${polarity}`);
      if (polarity === 'repel') fireNails(state, m, power);
    }
  }
  const field = magnetPriorField(m, def, power);
  const staggered = magnetPriorStaggered(m, power, t);

  // Untied chains in his field are torn away; tied ones hold.
  const torn = tearUntiedChains(
    state,
    field,
    (c) => chainHolderPoint(state, c),
    (c) => (c.target ? chainTargetPoint(state, c.target) : null)
  );
  for (const c of torn) {
    state.events.push(
      `magnet-tore:${c.owner}:${Math.round(c.x)}:${Math.round(c.y)}`
    );
  }

  // Iron crates: pulled, flung, sliding; a slam while staggered.
  trackCrates(state, m, field, staggered);
  const impacts = stepMagnetCrates(
    state,
    field,
    m.crateVx,
    ctx.solidPlatforms,
    {
      actorWidth: ctx.actorWidth,
      actorHeight: ctx.actorHeight,
      crush: (a) => kill(state, m, ctx, a, 'Crushed by a flying iron crate!'),
    }
  );
  if (state.status !== 'running') return;
  trackCrates(state, m, field, staggered);
  for (const hit of impacts) {
    const charged = Boolean(m.crateCharged[hit.crateId]);
    if (
      def.phaseBreak === 'takedown' &&
      charged &&
      hit.speed >= power.crateSlamMinPxPerSec
    ) {
      m.sealsBroken = def.seals;
      m.staggerAt = t;
      state.events.push(`magnet-slam:${hit.crateId}:${Math.round(hit.speed)}`);
      phaseBreak(state, m);
      if (m.broken || m.defeated) {
        state.shackles = [];
        return;
      }
    } else {
      state.events.push(
        `magnet-clang:${hit.crateId}:${Math.round(hit.speed)}:${charged ? 1 : 0}`
      );
    }
  }

  // Arrows: his keeper, his nail shield, his pull.
  stepArrows(state, m, def, power, field);
  if (m.broken || m.defeated) {
    state.shackles = [];
    return;
  }

  // His nails fly; his habit is lethal to touch.
  stepNails(state, m, power, ctx);
  if (state.status !== 'running') return;
  const box = magnetPriorBox(m, power);
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const ab = { x: a.x, y: a.y, w: ctx.actorWidth, h: ctx.actorHeight };
    if (overlaps(ab, box)) kill(state, m, ctx, a, 'Touched the Magnet Prior!');
    if (state.status !== 'running') return;
  }

  // Hooks clank off his habit (he has no shackle points).
  const body: ShacklePoint = {
    id: MAGNET_PRIOR_BODY,
    x: m.x,
    y: m.feet - power.bodyH / 2,
    hookable: false,
    catchBox: box,
  };
  state.shackles = [body];
};

/** The belfry door opens once he is defeated (last phase). */
export const magnetPriorExitOpen = (m: MagnetPriorState): boolean => m.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const magnetPriorSealCount = (level: LevelDef): number =>
  (level.magnetPrior ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const magnetPriorSealsIntact = (state: SimulationState): boolean[] => {
  const m = state.magnetPrior;
  if (!m) return [];
  return (state.level.magnetPrior ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < m.phase) return false;
      if (i > m.phase) return true;
      if (m.broken || m.defeated) return false;
      return k >= m.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const magnetPriorBar = (
  state: SimulationState
): { state: string; status: string } => {
  const m = state.magnetPrior;
  const power = magnetPriorPower(state.level);
  const def = m ? magnetPriorPhase(state.level, m.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!m || !power || !def) return say('calm', '');
  const t = state.tick;
  if (m.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Let go')
      : say('vulnerable', 'Let go · to the belfry door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (def.halves && m.halves) {
    // Daily 48: which half breathes, and the halo.
    const side = pulsingHalf(def, t);
    const half = side === null ? '' : side < 0 ? 'West' : 'East';
    const cracked = m.halves.cracked;
    const tell = magnetTelegraph(state);
    const tellHalf = tell?.side ? (tell.side < 0 ? 'West' : 'East') : '';
    const pull = cracked ? 'pull · hit his gem from here!' : 'pull';
    if (m.polarity === 'attract') {
      return say(cracked ? 'vulnerable' : 'windup', `${half} ${pull}`);
    }
    if (m.polarity === 'repel') return say('windup', `${half} throw`);
    if (m.scheduled === 'attract') {
      return say('calm', `${half} pull lost · nobody on the cap`);
    }
    if (tell) {
      return say(
        'windup',
        `${tellHalf} ${tell.polarity === 'attract' ? 'pull' : 'throw'} in ${secs(tell.ticksLeft)}s`
      );
    }
    return say('calm', cracked ? 'Halo cracked' : 'Keeping his vigil');
  }
  if (magnetPriorStaggered(m, power, t)) {
    const left = secs(m.staggerAt + power.staggerTicks - t);
    if (def.phaseBreak === 'coordinated') {
      return say('vulnerable', `Keeper cracked · ${left}s · a second archer!`);
    }
    if (def.phaseBreak === 'takedown') {
      return say(
        'vulnerable',
        `Staggered · ${left}s · push iron over his line!`
      );
    }
    return say('vulnerable', `Staggered · ${left}s`);
  }
  if (m.ground === 'grounded') {
    return say(
      'vulnerable',
      `Grounded · keeper bare · ${secs(m.groundAt + power.ground.groundTicks - t)}s`
    );
  }
  if (m.ground === 'arcing') return say('windup', 'Copper arcs climbing…');
  if (m.ground === 'overheat') {
    return say(
      'calm',
      `Rods overheated · ${secs(m.groundAt + power.ground.cooldownTicks - t)}s`
    );
  }
  if (magnetPriorRim(m, power, t)) return say('calm', 'Keeper rimmed white');
  const pulseLeft = (): number => {
    const next = nextMagnetPulse(def, t);
    let end = t;
    while (
      scheduledPolarity(def, end) === m.polarity &&
      end - t < def.cycleTicks
    ) {
      end += 1;
    }
    return next ? Math.min(end, next.at) - t : end - t;
  };
  if (m.polarity === 'attract') {
    return say(
      def.exposed === 'attract' ? 'vulnerable' : 'windup',
      `Breathing in · ${secs(pulseLeft())}s`
    );
  }
  if (m.polarity === 'repel') {
    return say('windup', `Breathing out · ${secs(pulseLeft())}s`);
  }
  const tell = magnetTelegraph(state);
  if (tell) {
    return say(
      'windup',
      `${tell.polarity === 'attract' ? 'In-breath' : 'Out-breath'} in ${secs(tell.ticksLeft)}s`
    );
  }
  return say('calm', 'Keeping his vigil');
};
