import type { SovereignPower } from './bosses';
import {
  shackleChains,
  snapChain,
  type ChainOwnerState,
  type ChainState,
  type ShacklePoint,
} from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type { PendulumState } from './pendulums';
import type {
  ActorState,
  ArrowKind,
  BowState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 149 · The Sovereign of Hours, the Eclipse Crown's finale.
 * Spec: plans/campaign/bosses/sovereign-of-hours.md and
 * stages/stage_149.md. He holds every warden's power, one hour per phase
 * (one segment each), and his chest clock (the weak point) opens only in
 * that hour's windows. Every phase is 1 ordinary seal + a 2-seal Break.
 *
 * - **The Frozen Hour** (the Lagwarden's freeze): echoes are held for the
 *   opening, then frozen `hold` ticks every `every` (recording clocks
 *   paused, solid, plates held). His chest opens 30 ticks after each
 *   freeze ends (an ordinary seal). New: a frozen echo is an immovable
 *   body, so it stops his heartbeat pendulum (`pendulums.ts`). Jammed, the
 *   heart staggers him: chest open `jam.window` ticks (the Break), the
 *   freeze ends for every other echo, and the jamming echo stays held in
 *   the blade's grip until the window closes; then the heart restarts,
 *   the blade swinging back the way it came (away from the echo).
 * - **The Rewound Hour** (the Rewind Wraith's rewind): every `every` ticks
 *   the world goes back `back` ticks (the Wraith's ring buffer of world
 *   state; actors, quivers, recordings and seals stay). Arrows and scythe
 *   waves that were in flight then fly again; those in flight now fly on.
 *   His chest opens 24 ticks after each rewind: four arrows in one window
 *   are the Break, fewer an ordinary seal.
 * - **The Hasted Hour** (the Quickhand Regent's catch and hex): he plants
 *   his staff (its pendulum ring a shackle point), hastes, overheats. He
 *   catches a lone arrow entering his zone and throws it back 36 ticks
 *   later at where its archer stood; a second arrow within the reset
 *   (24; 16 hasted, 30 overheated) gets through, and on his vented chest
 *   in the overheat it is the ordinary seal. Lag Hex: the nearest clean
 *   echo within 400 px is marked, then runs at half speed 240 ticks.
 *   Tie the staff ring to a post in the wind-up: the anchored king can't
 *   haste (no overheat that cycle), catches nothing, and any arrow on his
 *   chest while tied is the Break.
 * - **The Last Hour** (the Stutter Choir's notes): every chime snaps every
 *   running echo back 30 ticks (position, clock, bow and quiver), the
 *   world not. A single chime opens his chest 30 ticks (ordinary); the
 *   Last Hour (four chimes 30 apart) opens it 120 and four arrows in it
 *   are the Break: an arrow an echo looses just before it is loosed again
 *   on every chime.
 * - **His heartbeat** (`PendulumDef.bossHeartbeat`) swings all fight and
 *   stops for good when he falls; gear rain (Freeze and Last Hour) and
 *   scythe waves (Rewind) are his own attacks on the floor.
 *
 * Every rule reads the phase tick, positions, chains and recordings, so
 * the server replays a clear exactly. He never targets you with a power:
 * freezes, the hex and the stutter touch only echoes (the doc's rule; you
 * are the present).
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
/** Most shot ids remembered (seen / through). */
const MEMORY = 24;
/** The staff ring's shackle point id. */
export const SOVEREIGN_STAFF = 'sovereign-staff';
/** Seals per phase: one ordinary and the Phase Break's two. */
export const SOVEREIGN_ORDINARY_SEALS = 1;
export const SOVEREIGN_BREAK_SEALS = 2;

export type SovereignHour = 'freeze' | 'rewind' | 'haste' | 'stutter';

/** One hour of the fight (one segment of the chamber). */
export type SovereignPhaseDef = {
  id: string;
  hour: SovereignHour;
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Freeze: the opening hold, then `hold` ticks every `every` from `firstAt`. */
  freeze?: {
    opening: number;
    firstAt: number;
    every: number;
    hold: number;
    windup: number;
  };
  /** Freeze: a jam opens his chest `window` ticks (then his heart restarts). */
  jam?: { window: number };
  /** Rewind: every `every` from `firstAt` the world goes back `back` ticks. */
  rewind?: { firstAt: number; every: number; back: number; telegraph: number };
  /** Rewind: scythe waves leave the well's rims (`fromX`) both ways. */
  scythe?: {
    firstAt: number;
    every: number;
    telegraph: number;
    pxPerTick: number;
    w: number;
    h: number;
    fromX: [number, number];
    toX: [number, number];
  };
  /** Haste: wind-up (staff ring offered), hasted, overheat, every `every`. */
  haste?: {
    firstAt: number;
    every: number;
    windup: number;
    ticks: number;
    overheat: number;
  };
  /** Haste: his reset after a catch (normal, hasted, overheated). */
  reset?: { normal: number; haste: number; overheat: number };
  /** Haste: the cycle tick he points the Lag Hex. */
  hexAt?: number;
  /** Stutter: single chimes (`perCycle`, `every` apart) each `cycle`. */
  chimes?: {
    firstAt: number;
    every: number;
    perCycle: number;
    cycle: number;
    windup: number;
    snap: number;
  };
  /** Stutter: the Last Hour's chimes (from `at` in each cycle). */
  lastHour?: { at: number; chimes: number; every: number; open: number };
  /** Freeze / Rewind / Stutter: the chest opens this long after its cue. */
  open?: number;
  /** Rewind / Stutter: arrows one window needs for the Break. */
  breakArrows?: number;
  /** Gear rain falls this phase (`SovereignFightDef.gearRain`). */
  gearRain?: boolean;
  /** Platforms, posts and crates only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
  /**
   * Daily 89 (rehearsal): this phase pairs hours under the remix's rules
   * (`SovereignRemixDef`); the clocks above (`freeze`, `haste`, `hexAt`,
   * `chimes`, `rewind`, `scythe`) all repeat every `remix.cycle`.
   */
  remix?: SovereignRemixDef;
};

/**
 * Daily 89 (rehearsal): one seal of a remixed phase (HUD pip order). The
 * keyhole hit that breaks it (windows in cycle ticks, `[from, to)`):
 * - `overheat`: any, while he is overheated (he catches nothing then);
 * - `volley`: by an arrow that got through his hasted catch (his reset);
 * - `window`: any, inside the window;
 * - `hits`: `count` hits by different actors inside the window, the last
 *   breaking it; with `rewound`, only arrows the rewind threw back count.
 * `volley` and `hits` are Phase Breaks (the HUD's red window).
 */
export type SovereignRemixSeal =
  | { kind: 'overheat' }
  | { kind: 'volley' }
  | { kind: 'window'; from: number; to: number }
  | {
      kind: 'hits';
      from: number;
      to: number;
      count: number;
      rewound?: boolean;
    };

/**
 * Daily 89 · Sovereign's Rehearsal: a phase that pairs his hours. The
 * keyhole (the chest weak point) is shut unless a seal's moment holds.
 * Unlike the campaign: he catches only while hasted (never overheated);
 * a rewind erases every arrow loosed after its target tick (only the past
 * comes back); seals and armour are the remix's own.
 */
export type SovereignRemixDef = {
  /** The pairing's name (HUD). */
  name: string;
  /** Every clock and window repeats this often. */
  cycle: number;
  /** A drawn bow the freeze catches looses on the thaw tick. */
  pausesNock?: boolean;
  /**
   * Hasted, he lets through only an arrow loosed on the same tick as the
   * one he caught (inside his reset); otherwise any inside his reset.
   */
  twins?: boolean;
  /**
   * The Stopped Hour, cycle ticks `[from, to)`: he, his catch and his
   * projectiles stand still while every actor moves.
   */
  stopped?: { from: number; to: number };
  seals: SovereignRemixSeal[];
};

export type SovereignFightDef = {
  /** His heartbeat pendulum (`LevelDef.pendulums`, `bossHeartbeat`). */
  heart: string;
  /** Gears fall at the spots of volley k % volleys.length, `half` either side. */
  gearRain: {
    spots: number[];
    volleys: number[][];
    firstAt: number;
    every: number;
    telegraph: number;
    half: number;
    floorY: number;
  };
  phases: SovereignPhaseDef[];
  /** Daily 89 (rehearsal): painted floor marks (centre x) whose 45° lines meet the keyhole (drawn). */
  marks?: number[];
};

/** Daily 89: a remixed phase's progress. */
export type SovereignRemixState = {
  sealed: boolean[];
  /** Per seal: the actors whose hit has counted (`hits`). */
  owners: number[][];
  /** Arrows (shot ids) the last rewind threw back. */
  rewound: number[];
};

export type SovereignWave = {
  id: number;
  /** Its leading edge. */
  x: number;
  dir: 1 | -1;
};

/** The world at the start of one tick (the Rewound Hour's ring). */
export type SovereignFrame = {
  tick: number;
  world: Partial<SimulationState>;
  waves: SovereignWave[];
};

/** An echo as it was at the start of a tick (what a chime restores). */
export type SovereignEchoSnap = {
  tick: number;
  clock: number;
  strain: Strain;
  body: Record<string, unknown>;
  bow: BowState | null;
  chain: ChainOwnerState | null;
};

export type SovereignHeld = {
  shot: number;
  kind: ArrowKind;
  owner: number;
  side: -1 | 1;
  at: number;
  aim: Point;
};

export type SovereignThrown = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ArrowKind;
  owner: number;
  travelled: number;
};

export type SovereignHex = {
  target: number;
  at: number;
  landAt: number;
  until: number;
  live: boolean;
};

/** A counting window (rewind openings, the Last Hour). */
export type SovereignWindow = {
  kind: 'rewind' | 'last-hour';
  from: number;
  until: number;
  arrows: number;
  owners: number[];
  done: boolean;
};

export type SovereignState = {
  phase: number;
  hour: SovereignHour;
  /** Phase clock (`state.tick`). */
  clock: number;
  ordinary: number;
  breaks: number;
  armourUntil: number;
  reelUntil: number;
  hitAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Echoes held this tick by a freeze or the jam (pendulum stoppers). */
  frozen: boolean[];
  /** Echoes resting this tick under a Lag Hex. */
  rests: boolean[];
  /** Freeze: the freeze (index) a jam cut short, and when. */
  cut: { k: number; at: number } | null;
  /** Freeze: the jam (stagger window and pinned echo; the heart restarts at `until`). */
  jam: { at: number; until: number; by: string; pinned: number } | null;
  /** Rewind / Stutter: the window being counted. */
  win: SovereignWindow | null;
  /** Rewind: the world's last `back` start-of-tick frames (slot tick % back). */
  ring: Array<SovereignFrame | undefined>;
  waves: SovereignWave[];
  nextWave: number;
  /**
   * Haste: his catch run (capacity 1; daily 89: the caught arrow's loose
   * tick, for `remix.twins`), arrows held and thrown.
   */
  run: { until: number; loosed?: number } | null;
  held: SovereignHeld[];
  thrown: SovereignThrown[];
  pending: Array<{ id: number; owner: number }>;
  seen: number[];
  through: number[];
  /** Haste: tied to a post (the anchored king), and which cycle failed. */
  anchor: { at: number; until: number } | null;
  anchoredCycle: number;
  shake: Record<number, number>;
  hexes: SovereignHex[];
  /** Stutter: per echo, its last `snap` start-of-tick states. */
  snaps: Array<Array<SovereignEchoSnap | null>>;
  stutterAt: number;
  /** Daily 89: a rehearsal phase's seals (`SovereignPhaseDef.remix`). */
  remix?: SovereignRemixState;
};

/** The run's hooks for his turn. */
export type SovereignContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  solidPlatforms: PlatformDef[];
};

// ── Definitions ───────────────────────────────────────────────────────────

export const sovereignPower = (level: LevelDef): SovereignPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'sovereign' && level.sovereign ? p : null;
};

export const sovereignPhase = (
  level: LevelDef,
  phase: number
): SovereignPhaseDef | null => level.sovereign?.phases[phase] ?? null;

export const isFinalSovereignPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.sovereign?.phases.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one hour sees it: that phase's layer of platforms, posts
 * and crates (plus what belongs to no layer), and the phase's quiver.
 */
export const sovereignPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.sovereign?.phases;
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
    crates: level.crates.filter(keep),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createSovereignState = (
  level: LevelDef,
  segment: number,
  echoes: number
): SovereignState | null => {
  const def = sovereignPhase(level, segment);
  if (!def || !sovereignPower(level)) return null;
  const snap = def.chimes?.snap ?? 0;
  return {
    phase: segment,
    hour: def.hour,
    clock: 0,
    ordinary: 0,
    breaks: 0,
    armourUntil: -1,
    reelUntil: -1,
    hitAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    frozen: Array.from({ length: echoes }, () => false),
    rests: Array.from({ length: echoes }, () => false),
    cut: null,
    jam: null,
    win: null,
    ring: new Array<SovereignFrame | undefined>(def.rewind?.back ?? 0),
    waves: [],
    nextWave: 1,
    run: null,
    held: [],
    thrown: [],
    pending: [],
    seen: [],
    through: [],
    anchor: null,
    anchoredCycle: -1,
    shake: {},
    hexes: [],
    snaps:
      // Daily 89: a remixed phase's chimes snap echoes too.
      def.hour === 'stutter' || def.remix
        ? Array.from({ length: echoes }, () =>
            Array.from({ length: snap + 1 }, () => null)
          )
        : [],
    stutterAt: -1000,
    ...(def.remix
      ? {
          remix: {
            sealed: def.remix.seals.map(() => false),
            owners: def.remix.seals.map(() => []),
            rewound: [],
          },
        }
      : {}),
  };
};

const live = (s: SovereignState): boolean => !s.broken && !s.defeated;

// ── Geometry ──────────────────────────────────────────────────────────────

const feet = (level: LevelDef): Point => ({
  x: level.boss?.x ?? 960,
  y: level.boss?.y ?? 360,
});

/** His facing: -1 left (the sheet is mirrored), 1 right. */
const facing = (level: LevelDef): -1 | 1 => (level.boss?.faceLeft ? -1 : 1);

/** The chest clock (weak point). */
export const sovereignChest = (
  level: LevelDef,
  power: SovereignPower
): Point & { r: number } => {
  const f = feet(level);
  return { x: f.x, y: f.y - power.chest.up, r: power.chest.radius };
};

/** His hitbox (arrows snap on his armour). */
export const sovereignBody = (
  level: LevelDef,
  power: SovereignPower
): { x: number; y: number; w: number; h: number } => {
  const f = feet(level);
  return {
    x: f.x - power.body.w / 2,
    y: f.y - power.body.h,
    w: power.body.w,
    h: power.body.h,
  };
};

/** The staff's pendulum ring (`dx` as he faces left). */
export const sovereignStaffRing = (
  level: LevelDef,
  power: SovereignPower
): Point => {
  const f = feet(level);
  return {
    x: f.x + power.staffRing.dx * -facing(level),
    y: f.y + power.staffRing.dy,
  };
};

/** The hand that catches from `side` (-1: an arrow from the west). */
export const sovereignHand = (
  level: LevelDef,
  power: SovereignPower,
  side: -1 | 1
): Point => {
  const c = sovereignChest(level, power);
  return { x: c.x + side * 60, y: c.y + 30 };
};

const actorBox = (a: ActorState) => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const boxHas = (
  b: { x: number; y: number; w: number; h: number },
  x: number,
  y: number
): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

const stone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

/** Distance from (cx, cy) to the arrow's line ahead of (x, y). */
const aheadMiss = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  cx: number,
  cy: number
): number => {
  const v = Math.hypot(vx, vy) || 1;
  const ux = vx / v;
  const uy = vy / v;
  const t = Math.max(0, (cx - x) * ux + (cy - y) * uy);
  return Math.hypot(x + ux * t - cx, y + uy * t - cy);
};

const heartOf = (
  state: SimulationState
): { st: PendulumState; id: string } | null => {
  const id = state.level.sovereign?.heart;
  const st = id ? state.pendulums.find((p) => p.id === id) : undefined;
  return id && st ? { st, id } : null;
};

// ── The hours' clocks ─────────────────────────────────────────────────────

type FreezeDef = NonNullable<SovereignPhaseDef['freeze']>;

/** The freeze (index, start, end) running at `t`, if any (cut or not). */
const freezeAround = (
  f: FreezeDef,
  t: number
): { k: number; start: number; end: number } | null => {
  if (t < f.firstAt) return null;
  const k = Math.floor((t - f.firstAt) / f.every);
  const start = f.firstAt + k * f.every;
  return t < start + f.hold ? { k, start, end: start + f.hold } : null;
};

/** Every echo is held this tick by the opening or a freeze (not cut). */
export const sovereignFreezing = (
  s: SovereignState,
  def: SovereignPhaseDef,
  t: number
): boolean => {
  const f = def.freeze;
  if (!f || !live(s)) return false;
  if (t < f.opening) return true;
  const fr = freezeAround(f, t);
  if (!fr) return false;
  return !(s.cut && s.cut.k === fr.k && t >= s.cut.at);
};

/** Freeze wind-up: ticks left before the next freeze lands (or null). */
export const sovereignFreezeWindup = (
  def: SovereignPhaseDef,
  t: number
): number | null => {
  const f = def.freeze;
  if (!f || t < f.opening) return null;
  const k = Math.max(0, Math.ceil((t - f.firstAt) / f.every));
  const next = f.firstAt + k * f.every;
  const left = next - t;
  return left > 0 && left <= f.windup ? left : null;
};

/** Freeze: the chest's opening after an uncut freeze ended. */
const freezeOpening = (
  s: SovereignState,
  def: SovereignPhaseDef,
  t: number
): boolean => {
  const f = def.freeze;
  const open = def.open ?? 30;
  if (!f || t < f.firstAt + f.hold) return false;
  const k = Math.floor((t - f.firstAt - f.hold) / f.every);
  const end = f.firstAt + k * f.every + f.hold;
  if (t < end || t >= end + open) return false;
  return !(s.cut && s.cut.k === k);
};

type RewindDef = NonNullable<SovereignPhaseDef['rewind']>;

export const isSovereignRewindTick = (r: RewindDef, t: number): boolean =>
  t >= r.firstAt && (t - r.firstAt) % r.every === 0;

/** The next rewind at or after `t`. */
export const nextSovereignRewind = (r: RewindDef, t: number): number =>
  t <= r.firstAt
    ? r.firstAt
    : r.firstAt + Math.ceil((t - r.firstAt) / r.every) * r.every;

/** Haste: where the cycle is (`c`) and which cycle (`k`), or null before it. */
export const sovereignHasteCycle = (
  def: SovereignPhaseDef,
  t: number
): { c: number; k: number } | null => {
  const h = def.haste;
  if (!h || t < h.firstAt) return null;
  return {
    c: (t - h.firstAt) % h.every,
    k: Math.floor((t - h.firstAt) / h.every),
  };
};

export type SovereignHastePhase =
  'calm' | 'windup' | 'hasted' | 'overheat' | 'anchored';

export const sovereignHastePhase = (
  s: SovereignState,
  def: SovereignPhaseDef,
  t: number
): SovereignHastePhase => {
  const h = def.haste;
  const cy = sovereignHasteCycle(def, t);
  if (!h || !cy || !live(s)) return 'calm';
  if (s.anchor && t < s.anchor.until) return 'anchored';
  if (cy.c < h.windup) return 'windup';
  // The anchored king's haste failed this cycle.
  if (s.anchoredCycle === cy.k) return 'calm';
  if (cy.c < h.windup + h.ticks) return 'hasted';
  if (cy.c < h.windup + h.ticks + h.overheat) return 'overheat';
  return 'calm';
};

/** Stutter: the chime on tick `t` ('single', 'last' for the Last Hour). */
export const sovereignChimeAt = (
  def: SovereignPhaseDef,
  t: number
): 'single' | 'last' | null => {
  const ch = def.chimes;
  if (!ch) return null;
  // Ticks since a cycle's `from` (the chimes may run past a cycle's end).
  const since = (from: number): number =>
    t < from ? -1 : (t - from) % ch.cycle;
  const u = since(ch.firstAt);
  if (u >= 0 && u % ch.every === 0 && u / ch.every < ch.perCycle) {
    return 'single';
  }
  const lh = def.lastHour;
  const v = lh ? since(lh.at) : -1;
  if (lh && v >= 0 && v % lh.every === 0 && v / lh.every < lh.chimes) {
    return 'last';
  }
  return null;
};

/** Stutter: the next chime after `t` (for its wind-up), or null. */
export const sovereignNextChime = (
  def: SovereignPhaseDef,
  t: number
): { at: number; kind: 'single' | 'last' } | null => {
  const ch = def.chimes;
  if (!ch) return null;
  for (let d = 1; d <= ch.cycle; d += 1) {
    const kind = sovereignChimeAt(def, t + d);
    if (kind) return { at: t + d, kind };
  }
  return null;
};

/** Stutter: the Last Hour window holding `t`, if any. */
const lastHourAround = (
  def: SovereignPhaseDef,
  t: number
): { from: number; until: number } | null => {
  const ch = def.chimes;
  const lh = def.lastHour;
  if (!ch || !lh || t < lh.at) return null;
  const v = (t - lh.at) % ch.cycle;
  return v < lh.open ? { from: t - v, until: t - v + lh.open } : null;
};

/** Stutter: a single chime's opening holds `t`. */
const chimeOpening = (def: SovereignPhaseDef, t: number): boolean => {
  const ch = def.chimes;
  if (!ch) return false;
  const open = def.open ?? 30;
  for (let d = 0; d < open; d += 1) {
    if (t - d >= 0 && sovereignChimeAt(def, t - d) === 'single') return true;
  }
  return false;
};

/** Gear rain: the volley striking at `t` (its spots), or null. */
export const sovereignGearStrike = (
  fight: SovereignFightDef,
  t: number
): number[] | null => {
  const g = fight.gearRain;
  if (t < g.firstAt || (t - g.firstAt) % g.every !== 0) return null;
  const k = (t - g.firstAt) / g.every;
  const v = g.volleys[k % Math.max(1, g.volleys.length)] ?? [];
  return v.map((i) => g.spots[i] ?? 0);
};

/** Gear rain: the next volley (its spots and tick) at or after `t`. */
export const sovereignNextGears = (
  fight: SovereignFightDef,
  t: number
): { at: number; spots: number[] } => {
  const g = fight.gearRain;
  const k = t <= g.firstAt ? 0 : Math.ceil((t - g.firstAt) / g.every);
  const at = g.firstAt + k * g.every;
  return { at, spots: sovereignGearStrike(fight, at) ?? [] };
};

// ── The Rewound Hour's ring (the Rewind Wraith's, `wraith.ts`) ────────────

/**
 * SimulationState fields that are not the world: the rewind never touches
 * them (actors and their quivers and recordings, the runner's chain, the
 * bosses and their seals, per-echo bookkeeping, ids, events).
 */
const NOT_WORLD: ReadonlySet<string> = new Set([
  'level',
  'tick',
  'status',
  'failReason',
  'failCause',
  'segment',
  'player',
  'ghosts',
  'ghostRuns',
  'ghostClock',
  'ghostClocks',
  'recordedInputs',
  'recordedKeyframes',
  'playerTrips',
  'keyCollected',
  'keyPosition',
  'keyCarrier',
  'exitUnlocked',
  'loadout',
  'goldFragmentCollected',
  'collectedInkCaches',
  'slotShrineTouched',
  'nextShotId',
  'nextArrowId',
  'events',
  'chain',
  'shackles',
  'snag',
  'corruption',
  'slowField',
  'portals',
  'sovereign',
  'lastEcho',
  'copycat',
  'lagwarden',
  'wraith',
  'orrery',
  'stoneheart',
  'shacklejaw',
  'gaoler',
  'magnetPrior',
  'leech',
  'bishop',
  'hollowTwin',
  'matron',
  'thief',
  'abbot',
  'collector',
  'bellringer',
  'shepherd',
  'jesters',
  'choir',
  'duchess',
  'quickhand',
  'seer',
]);

/** A deep copy of plain data (arrays and plain objects); anything else is shared. */
const copyData = (v: unknown): unknown => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(copyData);
  const proto: unknown = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = copyData(x);
  return out;
};

const takeFrame = (
  state: SimulationState,
  s: SovereignState
): SovereignFrame => {
  const world: Partial<SimulationState> = {};
  for (const [k, v] of Object.entries(state)) {
    if (!NOT_WORLD.has(k)) Reflect.set(world, k, copyData(v));
  }
  return { tick: state.tick, world, waves: s.waves.map((w) => ({ ...w })) };
};

/**
 * Puts a frame's world back. Arrows and waves in flight now aren't unmade:
 * the old ones join them (the doc's "rewound arrows fly again").
 */
const restoreFrame = (
  state: SimulationState,
  s: SovereignState,
  frame: SovereignFrame
): void => {
  const shots = state.shots;
  const waves = s.waves;
  for (const k of Object.keys(state)) {
    if (!NOT_WORLD.has(k) && !(k in frame.world)) {
      Reflect.deleteProperty(state, k);
    }
  }
  for (const [k, v] of Object.entries(frame.world)) {
    Reflect.set(state, k, copyData(v));
  }
  const back = new Set(state.shots.map((sh) => sh.id));
  for (const sh of state.shots) {
    state.events.push(
      `sovereign-rewound:${sh.owner}:${Math.round(sh.x)}:${Math.round(sh.y)}`
    );
  }
  // Daily 89: the rehearsal's rewind erases arrows loosed since its target
  // tick (and waves); what it threw back is remembered (`rewound` seals).
  if (s.remix) {
    for (const sh of shots.filter((x) => !back.has(x.id))) {
      state.events.push(
        `sovereign-erased:${sh.owner}:${Math.round(sh.x)}:${Math.round(sh.y)}`
      );
    }
    s.remix.rewound = [...back];
    s.waves = frame.waves.map((w) => ({ ...w }));
    return;
  }
  state.shots = [...state.shots, ...shots.filter((sh) => !back.has(sh.id))];
  state.shots.sort((a, b) => a.id - b.id);
  const old = frame.waves.map((w) => ({ ...w }));
  const oldIds = new Set(old.map((w) => w.id));
  s.waves = [...old, ...waves.filter((w) => !oldIds.has(w.id))];
  s.waves.sort((a, b) => a.id - b.id);
};

/** The frame the next rewind restores (its ghost trails), if stored. */
export const upcomingSovereignFrame = (
  state: SimulationState
): { at: number; frame: SovereignFrame } | null => {
  const s = state.sovereign;
  const def = s ? sovereignPhase(state.level, s.phase) : null;
  const r = def?.rewind;
  if (!s || !r || !live(s)) return null;
  const at = nextSovereignRewind(r, state.tick + 1);
  const frame = s.ring[at % r.back];
  return frame && frame.tick === at - r.back ? { at, frame } : null;
};

// ── The Last Hour's stutter (the Stutter Choir's, `stutterChoir.ts`) ─────

/** Every ActorState field a chime puts back (not fate, strain or ids). */
const BODY_FIELDS = [
  'x',
  'y',
  'vx',
  'vy',
  'facing',
  'onGround',
  'coyoteTicks',
  'jumpBufferTicks',
  'prevJumpPressed',
  'lastMoveDir',
  'rideIdx',
  'mountLocked',
  'springLaunch',
  'groundId',
  'strainTicks',
  'savedVy',
  'stunTicks',
  'lampTicks',
  'knockTicks',
  'knockVx',
  'swingLaunched',
] as const;

const copyOwner = (o: ChainOwnerState): ChainOwnerState => ({
  ...o,
  swing: o.swing ? { ...o.swing } : null,
});

const snapEcho = (state: SimulationState, i: number): SovereignEchoSnap => {
  const gh = state.ghosts[i]!;
  const body: Record<string, unknown> = {};
  const src = gh as unknown as Record<string, unknown>;
  for (const k of BODY_FIELDS) body[k] = src[k];
  const owner = state.chain?.owners[i + 1];
  return {
    tick: state.tick,
    clock: state.ghostClocks[i] ?? state.ghostClock,
    strain: gh.strain,
    body,
    bow: gh.bow ? { ...gh.bow } : null,
    chain: owner ? copyOwner(owner) : null,
  };
};

/** Whether this echo's recording clock runs (a chime can snap it). */
const stutters = (gh: ActorState): boolean =>
  gh.alive &&
  !gh.hijack &&
  (gh.strain === 'none' || gh.strain === 'mirror' || gh.strain === 'loop');

const restoreEcho = (
  state: SimulationState,
  i: number,
  snap: SovereignEchoSnap
): void => {
  const gh = state.ghosts[i]!;
  const dst = gh as unknown as Record<string, unknown>;
  for (const k of BODY_FIELDS) {
    if (snap.body[k] === undefined) delete dst[k];
    else dst[k] = snap.body[k];
  }
  gh.bow = snap.bow ? { ...snap.bow } : null;
  gh.prevX = gh.x;
  state.ghostClocks[i] = snap.clock;
  // An untied hook thrown in the window retracts; a tied chain stays.
  const ch = state.chain;
  const o = ch?.owners[i + 1];
  if (!ch || !o || !snap.chain || o.status === 'tied') return;
  const was = snap.chain;
  const cur =
    o.status === 'out'
      ? ch.chains.find((c) => c.id === o.chainId && c.owner === i)
      : undefined;
  if (
    cur !== undefined &&
    !cur.tie &&
    (was.status !== 'out' || was.chainId !== o.chainId)
  ) {
    ch.chains = ch.chains.filter((c) => c !== cur);
    Object.assign(o, copyOwner(was));
    return;
  }
  if (o.status === was.status && o.chainId === was.chainId) {
    Object.assign(o, copyOwner(was));
  }
};

// ── Start of every tick ───────────────────────────────────────────────────

/**
 * First thing in every tick: a rewind puts the world back (and this tick's
 * frame is kept), a chime snaps echoes back (and their states are kept),
 * and the freeze flags are set for the echoes' turns and the pendulums.
 */
export const sovereignTickStart = (state: SimulationState): void => {
  const s = state.sovereign;
  if (!s) return;
  const def = sovereignPhase(state.level, s.phase);
  if (!def) return;
  const t = state.tick;
  s.clock = t;

  const r = def.rewind;
  if (r && live(s)) {
    const slot = t % r.back;
    if (isSovereignRewindTick(r, t)) {
      const frame = s.ring[slot];
      if (frame && frame.tick === t - r.back) restoreFrame(state, s, frame);
      state.events.push(`sovereign-rewind:${t}`);
      s.win = {
        kind: 'rewind',
        from: t,
        until: t + (def.open ?? 24),
        arrows: 0,
        owners: [],
        done: false,
      };
      // Daily 89: no counting window (the remix's seals count).
      if (s.remix) s.win = null;
    }
    s.ring[slot] = takeFrame(state, s);
  }

  if (def.chimes) {
    const size = def.chimes.snap + 1;
    const chime = live(s) ? sovereignChimeAt(def, t) : null;
    if (chime) {
      state.events.push(`sovereign-chime:${chime}`);
      s.stutterAt = t;
    }
    state.ghosts.forEach((gh, i) => {
      const ring = s.snaps[i];
      if (!ring) return;
      if (chime && stutters(gh)) {
        const want = t - def.chimes!.snap;
        const snap = want >= 0 ? ring[want % size] : null;
        if (snap && snap.tick === want && snap.strain === gh.strain) {
          restoreEcho(state, i, snap);
          state.events.push(`sovereign-stutter:${i}`);
        }
      }
      ring[t % size] = snapEcho(state, i);
    });
    const lh = lastHourAround(def, t);
    if (lh && t === lh.from && live(s)) {
      s.win = {
        kind: 'last-hour',
        from: lh.from,
        until: lh.until,
        arrows: 0,
        owners: [],
        done: false,
      };
    }
  }

  const all = sovereignFreezing(s, def, t);
  // Daily 89: the rehearsal's thaw looses drawn bows; the Stopped Hour.
  if (def.remix) remixTickStart(state, s, def.remix, all);
  state.ghosts.forEach((gh, i) => {
    const pinned = s.jam !== null && s.jam.pinned === i && t < s.jam.until;
    s.frozen[i] = gh.alive && (all || pinned);
  });
};

/**
 * Echo `i`'s turn (`simulation.ts`, after the slow field and the Regent's
 * hex): true while it is frozen or resting under a Lag Hex (its whole
 * turn waits, recording clock and all).
 */
export const sovereignHolds = (state: SimulationState, i: number): boolean => {
  const s = state.sovereign;
  if (!s) return false;
  const t = s.clock;
  const rest = s.hexes.some(
    (h) =>
      h.live &&
      h.target === i &&
      t > h.landAt &&
      t < h.until &&
      (t - h.landAt) % 2 === 1
  );
  s.rests[i] = rest;
  return Boolean(s.frozen[i]) || rest;
};

// ── Seals ─────────────────────────────────────────────────────────────────

const sealCount = (s: SovereignState): number => s.ordinary + s.breaks;

const phaseDone = (s: SovereignState): boolean =>
  s.ordinary >= SOVEREIGN_ORDINARY_SEALS && s.breaks >= SOVEREIGN_BREAK_SEALS;

const phaseBreak = (state: SimulationState, s: SovereignState): void => {
  state.shackles = [];
  s.held = [];
  s.thrown = [];
  s.hexes = [];
  s.waves = [];
  s.win = null;
  if (!isFinalSovereignPhase(state.level, s.phase)) {
    s.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${s.phase}`);
    state.events.push('level-escaped');
    return;
  }
  s.defeated = true;
  s.defeatedAt = s.clock;
  // His heart stops for good: the blade hangs still and harmless.
  const heart = heartOf(state);
  if (heart) heart.st.still = true;
  state.events.push('sovereign-defeated');
};

/** A hit on his chest: the seal (or Break) and the stagger. */
const chestHit = (
  state: SimulationState,
  s: SovereignState,
  power: SovereignPower,
  shot: ShotState,
  what: 'ordinary' | 'break' | 'stagger'
): void => {
  const who = String(shot.owner);
  if (what === 'break' && s.breaks < SOVEREIGN_BREAK_SEALS) {
    while (s.breaks < SOVEREIGN_BREAK_SEALS) {
      s.breaks += 1;
      state.events.push(
        `sovereign-seal:break:${s.hour}:${who}:${sealCount(s)}`
      );
    }
  } else if (what === 'ordinary' && s.ordinary < SOVEREIGN_ORDINARY_SEALS) {
    s.ordinary += 1;
    s.armourUntil = s.clock + power.armourTicks;
    state.events.push(
      `sovereign-seal:ordinary:${s.hour}:${who}:${sealCount(s)}`
    );
  } else {
    what = 'stagger';
  }
  state.events.push(`sovereign-chest:${what}:${shot.kind}:${who}`);
  s.hitAt = s.clock;
  s.reelUntil = s.clock + power.reelTicks;
  if (phaseDone(s)) phaseBreak(state, s);
};

/** An arrow in a counting window (rewind opening, the Last Hour). */
const windowHit = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  power: SovereignPower,
  shot: ShotState,
  w: SovereignWindow
): void => {
  w.arrows += 1;
  w.owners.push(shot.owner);
  state.events.push(`sovereign-window:${w.kind}:${w.arrows}:${shot.owner}`);
  const need = def.breakArrows ?? 4;
  if (!w.done && w.arrows >= need && s.breaks < SOVEREIGN_BREAK_SEALS) {
    w.done = true;
    chestHit(state, s, power, shot, 'break');
    return;
  }
  // The Break already taken: the open chest takes the ordinary at once.
  if (!w.done && s.breaks >= SOVEREIGN_BREAK_SEALS) {
    w.done = true;
    chestHit(state, s, power, shot, 'ordinary');
    return;
  }
  s.hitAt = s.clock;
};

/** Ends a counting window: fewer than the Break's arrows are an ordinary seal. */
const closeWindow = (
  state: SimulationState,
  s: SovereignState,
  power: SovereignPower
): void => {
  const w = s.win;
  if (!w || s.clock < w.until) return;
  s.win = null;
  if (w.done || w.arrows === 0) return;
  const owner = w.owners[w.owners.length - 1] ?? -1;
  const fake: ShotState = {
    id: -1,
    owner,
    kind: 'stun',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    travelled: 0,
  };
  chestHit(state, s, power, fake, 'ordinary');
};

// ── Arrows ────────────────────────────────────────────────────────────────

/**
 * An arrow in one of the shot's sub-steps. In the Hasted Hour, entering
 * his catch zone it is noted (taken or let through at the end of the
 * tick). On his chest clock it is a hit while the hour opens it, else it
 * snaps; on the rest of him it snaps (weak point first: one flying on into
 * the chest passes his armour). True when he stopped it.
 */
export const sovereignShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const s = state.sovereign;
  const power = state.level ? sovereignPower(state.level) : null;
  if (!s || !power || !live(s)) return false;
  const def = sovereignPhase(state.level, s.phase);
  if (!def) return false;
  // Daily 89: the rehearsal's keyhole and seals.
  if (def.remix)
    return remixShotHit(state, s, def, def.remix, power, shot, x, y);
  const chest = sovereignChest(state.level, power);
  if (def.hour === 'haste' && !s.pending.some((p) => p.id === shot.id)) {
    const zr = power.catchZone;
    const inZone = (x - chest.x) ** 2 + (y - chest.y) ** 2 <= zr * zr;
    if (inZone && !s.seen.includes(shot.id)) {
      s.seen.push(shot.id);
      s.pending.push({ id: shot.id, owner: shot.owner });
      return false;
    }
  }
  if (s.pending.some((p) => p.id === shot.id)) return false;
  const snap = (why: string): boolean => {
    state.events.push(`sovereign-snap:${why}:${shot.owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  if ((x - chest.x) ** 2 + (y - chest.y) ** 2 <= chest.r * chest.r) {
    if (shot.kind === 'anchor' || shot.kind === 'resonance') {
      return snap('kind');
    }
    const t = s.clock;
    const armoured = t < s.armourUntil;
    if (def.hour === 'freeze') {
      if (s.jam && t < s.jam.until) {
        chestHit(state, s, power, shot, 'break');
        return true;
      }
      if (freezeOpening(s, def, t)) {
        if (armoured) return snap('armour');
        chestHit(state, s, power, shot, 'ordinary');
        return true;
      }
      return snap('closed');
    }
    if (def.hour === 'rewind' || def.hour === 'stutter') {
      if (s.win && t >= s.win.from && t < s.win.until) {
        windowHit(state, s, def, power, shot, s.win);
        return true;
      }
      if (def.hour === 'stutter' && chimeOpening(def, t)) {
        if (armoured) return snap('armour');
        chestHit(state, s, power, shot, 'ordinary');
        return true;
      }
      return snap('closed');
    }
    // The Hasted Hour.
    const phase = sovereignHastePhase(s, def, t);
    if (phase === 'anchored') {
      chestHit(
        state,
        s,
        power,
        shot,
        s.breaks < SOVEREIGN_BREAK_SEALS ? 'break' : 'stagger'
      );
      return true;
    }
    if (phase === 'overheat' && s.through.includes(shot.id)) {
      if (armoured) return snap('armour');
      chestHit(state, s, power, shot, 'ordinary');
      return true;
    }
    return snap('closed');
  }
  if (!boxHas(sovereignBody(state.level, power), x, y)) return false;
  if (aheadMiss(x, y, shot.vx, shot.vy, chest.x, chest.y) <= chest.r) {
    return false;
  }
  return snap('armour');
};

// ── His turn ──────────────────────────────────────────────────────────────

const ownerActor = (
  state: SimulationState,
  owner: number
): ActorState | null =>
  owner < 0 ? state.player : (state.ghosts[owner] ?? null);

/** Kills you or shoots an echo (`clone-shot:<i>:<why>`). */
const strike = (
  state: SimulationState,
  ctx: SovereignContext,
  a: ActorState,
  why: string,
  reason: string
): void => {
  if (!a.alive || stone(a)) return;
  if (!a.isGhost) {
    state.events.push(`sovereign-hit:-1:${why}`);
    ctx.failRun('sovereign', reason);
    return;
  }
  ctx.endClone(a, 'shot');
  if (!a.alive) state.events.push(`clone-shot:${a.ghostIndex}:${why}`);
};

/** Gear rain: the volley strikes its columns on the main floor. */
const stepGears = (
  state: SimulationState,
  s: SovereignState,
  ctx: SovereignContext
): void => {
  const fight = state.level.sovereign;
  if (!fight) return;
  const spots = sovereignGearStrike(fight, s.clock);
  if (!spots) return;
  const g = fight.gearRain;
  state.events.push(`sovereign-gears:${spots.join(',')}`);
  for (const a of [state.player, ...state.ghosts]) {
    const b = actorBox(a);
    if (b.y + b.h > g.floorY + 2) continue;
    const hit = spots.some((x) => b.x + b.w > x - g.half && b.x < x + g.half);
    if (hit) strike(state, ctx, a, 'gears', 'Crushed by falling gears!');
    if (state.status !== 'running') return;
  }
};

/** The Frozen Hour: a body in his heart's arc jams it and staggers him. */
const stepJam = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef
): void => {
  const heart = heartOf(state);
  const jam = def.jam;
  if (!heart || !jam) return;
  const t = s.clock;
  // His heart restarts: a body still in its arc can jam it again.
  if (s.jam && t >= s.jam.until) {
    s.jam = null;
    state.events.push('sovereign-heart-restart');
  }
  if (s.jam) return;
  if (!heart.st.halted || s.breaks >= SOVEREIGN_BREAK_SEALS) return;
  const by = heart.st.halted;
  const pinned = by.startsWith('g') ? Number(by.slice(1)) : -1;
  s.jam = { at: t, until: t + jam.window, by, pinned };
  // Held till the window closes, then it swings back the way it came.
  heart.st.heldUntil = s.jam.until;
  heart.st.rebound = true;
  // The stagger ends the freeze for everyone the blade doesn't hold.
  const f = def.freeze;
  const fr = f ? freezeAround(f, t) : null;
  if (fr) s.cut = { k: fr.k, at: t + 1 };
  state.events.push(`sovereign-jam:${by}`);
  s.hitAt = t;
};

/** The Rewound Hour's scythe waves: launched, flying, cutting. */
const stepWaves = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  ctx: SovereignContext
): void => {
  const w = def.scythe;
  if (!w) return;
  const t = s.clock;
  const floorY = state.level.sovereign?.gearRain.floorY ?? 600;
  if (t >= w.firstAt && (t - w.firstAt) % w.every === 0) {
    for (const [i, dir] of [
      [0, -1],
      [1, 1],
    ] as const) {
      s.waves.push({ id: s.nextWave, x: w.fromX[i], dir });
      s.nextWave += 1;
    }
    state.events.push(`sovereign-scythe:${t}`);
  }
  const kept: SovereignWave[] = [];
  for (const wave of s.waves) {
    wave.x += wave.dir * w.pxPerTick;
    const gone = wave.dir < 0 ? wave.x < w.toX[0] : wave.x > w.toX[1];
    if (gone) continue;
    kept.push(wave);
    const x0 = wave.dir < 0 ? wave.x : wave.x - w.w;
    for (const a of [state.player, ...state.ghosts]) {
      const b = actorBox(a);
      if (
        b.x + b.w > x0 &&
        b.x < x0 + w.w &&
        b.y + b.h > floorY - w.h &&
        b.y < floorY
      ) {
        strike(state, ctx, a, 'scythe', 'Cut down by a scythe wave!');
        if (state.status !== 'running') return;
      }
    }
  }
  s.waves = kept;
};

// ── The Hasted Hour ───────────────────────────────────────────────────────

/** Chains hooked or tied to the staff ring (a bind with an end there counts). */
const staffChains = (state: SimulationState): ChainState[] => [
  ...shackleChains(state, SOVEREIGN_STAFF),
  ...(state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.bind?.b.kind === 'shackle' &&
      c.bind.b.id === SOVEREIGN_STAFF &&
      !(c.target?.kind === 'shackle' && c.target.id === SOVEREIGN_STAFF)
  ),
];

const tetherTicks = (state: SimulationState, power: SovereignPower): number =>
  power.tetherTicks * (state.level.chain?.tempered ? 2 : 1);

const canCatch = (s: SovereignState): boolean =>
  live(s) && !(s.anchor && s.clock < s.anchor.until) && s.clock >= s.reelUntil;

const resetNow = (s: SovereignState, def: SovereignPhaseDef): number => {
  const r = def.reset ?? { normal: 24, haste: 16, overheat: 30 };
  const p = sovereignHastePhase(s, def, s.clock);
  return p === 'hasted' ? r.haste : p === 'overheat' ? r.overheat : r.normal;
};

/** He takes this tick's arrivals: catches one, lets the next through. */
const resolveArrivals = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef
): void => {
  if (s.run && s.clock > s.run.until) s.run = null;
  const arrivals = [...s.pending].sort(
    (a, b) => (a.owner < 0 ? 1e6 : a.owner) - (b.owner < 0 ? 1e6 : b.owner)
  );
  s.pending = [];
  const remove = new Set<number>();
  for (const a of arrivals) {
    const shot = state.shots.find((sh) => sh.id === a.id);
    if (!shot) continue;
    if (!canCatch(s) || s.run) {
      s.through.push(a.id);
      state.events.push(
        `sovereign-through:${s.run ? 'reset' : 'anchored'}:${a.owner}`
      );
      continue;
    }
    const side: -1 | 1 = shot.vx > 0 ? -1 : 1;
    const by = ownerActor(state, a.owner);
    const aim = by ? centre(by) : { x: shot.x, y: shot.y };
    s.held.push({
      shot: a.id,
      kind: shot.kind,
      owner: a.owner,
      side,
      at: s.clock,
      aim,
    });
    remove.add(a.id);
    s.run = { until: s.clock + resetNow(s, def) };
    state.events.push(`sovereign-catch:${a.owner}:${side}`);
  }
  if (remove.size > 0) {
    state.shots = state.shots.filter((sh) => !remove.has(sh.id));
  }
  const alive = new Set(state.shots.map((sh) => sh.id));
  s.through = s.through.filter((id) => alive.has(id));
  if (s.seen.length > MEMORY) s.seen = s.seen.slice(-MEMORY);
};

/** Held arrows are thrown back 36 ticks after their catch. */
const stepThrows = (
  state: SimulationState,
  s: SovereignState,
  power: SovereignPower
): void => {
  const keep: SovereignHeld[] = [];
  for (const h of s.held) {
    if (s.clock < h.at + power.throwback.holdTicks) {
      keep.push(h);
      continue;
    }
    const from = sovereignHand(state.level, power, h.side);
    const dx = h.aim.x - from.x;
    const dy = h.aim.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    s.thrown.push({
      x: from.x,
      y: from.y,
      vx: (dx / d) * power.throwback.pxPerTick,
      vy: (dy / d) * power.throwback.pxPerTick,
      kind: h.kind,
      owner: h.owner,
      travelled: 0,
    });
    state.events.push(`sovereign-throw:${h.owner}:${h.side}`);
  }
  s.held = keep;
};

/** Throwbacks fly: stone, crates and statues stop them; they kill and shoot. */
const stepThrown = (
  state: SimulationState,
  s: SovereignState,
  power: SovereignPower,
  ctx: SovereignContext
): void => {
  const W = state.level.width ?? 960;
  const H = state.level.height ?? 540;
  const kept: SovereignThrown[] = [];
  for (const t of s.thrown) {
    let flying = true;
    for (let k = 0; k < 3 && flying; k += 1) {
      t.x += t.vx / 3;
      t.y += t.vy / 3;
      t.travelled += power.throwback.pxPerTick / 3;
      if (
        t.x < -40 ||
        t.x > W + 40 ||
        t.y < -40 ||
        t.y > H + 40 ||
        t.travelled > power.throwback.range
      ) {
        flying = false;
        break;
      }
      const wall = ctx.solidPlatforms.some(
        (p) =>
          p.style !== 'ledge' &&
          !p.solidFor &&
          t.x > p.x &&
          t.x < p.x + p.width &&
          t.y > p.y &&
          t.y < p.y + p.height
      );
      const crate = state.crates.some(
        (c) =>
          t.x > c.x && t.x < c.x + c.size && t.y > c.y && t.y < c.y + c.size
      );
      const statue = state.ghosts.some(
        (a) => stone(a) && boxHas(actorBox(a), t.x, t.y)
      );
      if (wall || crate || statue) {
        state.events.push(
          `sovereign-throw-snap:${Math.round(t.x)}:${Math.round(t.y)}`
        );
        flying = false;
        break;
      }
      for (const a of [state.player, ...state.ghosts]) {
        if (!a.alive || stone(a) || !boxHas(actorBox(a), t.x, t.y)) continue;
        strike(
          state,
          ctx,
          a,
          'throwback',
          'Struck by your own arrow, thrown back'
        );
        flying = false;
        break;
      }
      if (state.status !== 'running') return;
    }
    if (flying) kept.push(t);
  }
  s.thrown = kept;
};

/** Lag Hex: he marks the nearest clean echo in range; it lands or fizzles. */
const stepHexes = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  power: SovereignPower
): void => {
  const t = s.clock;
  const cy = sovereignHasteCycle(def, t);
  const anchored = s.anchor !== null && t < s.anchor.until;
  if (cy && def.hexAt !== undefined && cy.c === def.hexAt && !anchored) {
    const chest = sovereignChest(state.level, power);
    const range = power.lagHex.range;
    const dist = (a: ActorState): number => {
      const c = centre(a);
      return Math.hypot(c.x - chest.x, c.y - chest.y);
    };
    const near = state.ghosts
      .map((a, i) => ({ i, d: dist(a), a }))
      .filter(
        (e) =>
          e.a.alive &&
          e.a.strain === 'none' &&
          !e.a.hijack &&
          !s.hexes.some((h) => h.target === e.i) &&
          e.d <= range
      )
      .sort((a, b) => a.d - b.d || a.i - b.i)[0];
    if (near) {
      s.hexes.push({
        target: near.i,
        at: t,
        landAt: t + power.lagHex.telegraph,
        until: t + power.lagHex.telegraph + power.lagHex.ticks,
        live: false,
      });
      state.events.push(`sovereign-hex-mark:${near.i}`);
    }
    // You are the present: it shows where it would have marked you.
    const p = state.player;
    if (p.alive && dist(p) <= range && (!near || dist(p) < near.d)) {
      state.events.push('sovereign-hex-preview:-1');
    }
  }
  s.hexes = s.hexes.filter((h) => {
    if (t >= h.until) {
      if (h.live) state.events.push(`sovereign-hex-end:${h.target}`);
      return false;
    }
    if (!h.live && t >= h.landAt) {
      const a = state.ghosts[h.target];
      if (!a || !a.alive || a.strain !== 'none' || a.hijack) {
        state.events.push(`sovereign-hex-fizzle:${h.target}`);
        return false;
      }
      h.live = true;
      state.events.push(`sovereign-hex:${h.target}`);
    }
    return true;
  });
};

/** The staff: offered in each wind-up; tied, the anchored king. */
const stepStaff = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  power: SovereignPower
): void => {
  const t = s.clock;
  const h = def.haste;
  const cy = sovereignHasteCycle(def, t);
  if (!h) return;
  const windup = cy !== null && cy.c < h.windup;
  if (s.anchor && t >= s.anchor.until) {
    for (const c of staffChains(state)) snapChain(state, c, 'tension');
    s.anchor = null;
    state.events.push('sovereign-unanchored');
  }
  const chains = staffChains(state);
  const tied = chains.filter((c) => c.phase === 'tied');
  if (
    !s.anchor &&
    windup &&
    cy &&
    tied.length > 0 &&
    s.anchoredCycle !== cy.k
  ) {
    s.anchor = { at: t, until: t + tetherTicks(state, power) };
    s.anchoredCycle = cy.k;
    s.run = null;
    if (s.held.length > 0) state.events.push(`sovereign-drop:${s.held.length}`);
    s.held = [];
    state.events.push(`sovereign-anchored:${tied[0]!.owner}`);
  }
  // Untied hooks are shaken off; the staff lifts when the haste begins.
  const seen: Record<number, number> = {};
  for (const c of staffChains(state)) {
    if (c.phase !== 'attached') continue;
    if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) {
      seen[c.id] = s.shake[c.id] ?? 0;
      continue;
    }
    const n = (s.shake[c.id] ?? 0) + 1;
    seen[c.id] = n;
    if (n > power.shakeTicks || (!windup && !s.anchor)) {
      state.events.push(`sovereign-shook:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  s.shake = seen;
  const ring = sovereignStaffRing(state.level, power);
  const point: ShacklePoint = {
    id: SOVEREIGN_STAFF,
    x: ring.x,
    y: ring.y,
    hookable: windup && !s.anchor && live(s),
  };
  state.shackles = (windup && live(s)) || s.anchor ? [point] : [];
};

/**
 * His turn, after every body, chain, arrow and pendulum has moved this
 * tick: gear rain, the heart's jam, scythe waves, the Hasted Hour's
 * catches, throws, hexes and staff, and the counting windows closing.
 */
export const stepSovereign = (
  state: SimulationState,
  ctx: SovereignContext
): void => {
  const s = state.sovereign;
  const power = sovereignPower(state.level);
  if (!s || !power || state.status !== 'running') return;
  const def = sovereignPhase(state.level, s.phase);
  if (!def || !live(s)) return;
  // Daily 89: the rehearsal's catch, throwbacks, hex and sweep.
  if (def.remix) {
    stepRemix(state, s, def, power, ctx);
    return;
  }
  if (def.gearRain) stepGears(state, s, ctx);
  if (state.status !== 'running') return;
  if (def.hour === 'freeze') stepJam(state, s, def);
  if (def.hour === 'rewind') stepWaves(state, s, def, ctx);
  if (state.status !== 'running') return;
  if (def.hour === 'haste') {
    stepStaff(state, s, def, power);
    resolveArrivals(state, s, def);
    stepThrows(state, s, power);
    stepThrown(state, s, power, ctx);
    if (state.status !== 'running') return;
    stepHexes(state, s, def, power);
  }
  closeWindow(state, s, power);
};

/** The open well (the exit) only once he has fallen. */
export const sovereignExitOpen = (s: SovereignState): boolean => s.defeated;

// ── HUD, tests and scripts ────────────────────────────────────────────────

/** Seals across the whole fight. */
export const sovereignSealCount = (level: LevelDef): number =>
  // Daily 89: a rehearsal's phases carry their own seals.
  remixSealTotal(level) ??
  (level.sovereign?.phases.length ?? 0) *
    (SOVEREIGN_ORDINARY_SEALS + SOVEREIGN_BREAK_SEALS);

/** The boss bar's pips (true = still standing). */
export const sovereignSealsIntact = (state: SimulationState): boolean[] => {
  const s = state.sovereign;
  const n = state.level.sovereign?.phases.length ?? 0;
  if (!s) return [];
  // Daily 89: a rehearsal's pips.
  if (remixSealTotal(state.level) !== null) return remixSealsIntact(state, s);
  const per = SOVEREIGN_ORDINARY_SEALS + SOVEREIGN_BREAK_SEALS;
  return Array.from({ length: n * per }, (_, i) => {
    const p = Math.floor(i / per);
    if (p < s.phase) return false;
    if (p > s.phase) return true;
    if (s.broken || s.defeated) return false;
    return i % per >= sealCount(s);
  });
};

/** Is his chest open to an arrow arriving now (for the HUD and scripts)? */
export const sovereignChestOpen = (
  state: SimulationState
): 'closed' | 'open' | 'break' => {
  const s = state.sovereign;
  const def = s ? sovereignPhase(state.level, s.phase) : null;
  if (!s || !def || !live(s)) return 'closed';
  // Daily 89: open while an unbroken seal's moment holds.
  if (def.remix) return remixChestOpen(s, def, def.remix);
  const t = s.clock;
  if (def.hour === 'freeze') {
    if (s.jam && t < s.jam.until) return 'break';
    return freezeOpening(s, def, t) && t >= s.armourUntil ? 'open' : 'closed';
  }
  if (def.hour === 'rewind' || def.hour === 'stutter') {
    if (s.win && t >= s.win.from && t < s.win.until) return 'break';
    if (def.hour === 'stutter' && chimeOpening(def, t) && t >= s.armourUntil) {
      return 'open';
    }
    return 'closed';
  }
  const p = sovereignHastePhase(s, def, t);
  if (p === 'anchored') return 'break';
  return p === 'overheat' && t >= s.armourUntil ? 'open' : 'closed';
};

const HOUR_NAME: Record<SovereignHour, string> = {
  freeze: 'The Frozen Hour',
  rewind: 'The Rewound Hour',
  haste: 'The Hasted Hour',
  stutter: 'The Last Hour',
};

/** The boss bar's state class and status line. */
export const sovereignBar = (
  state: SimulationState
): { state: string; status: string } => {
  const s = state.sovereign;
  const def = s ? sovereignPhase(state.level, s.phase) : null;
  if (!s || !def) return { state: 'calm', status: '' };
  if (s.defeated) return { state: 'defeated', status: 'The clock moves again' };
  // Daily 89: the rehearsal's pairing and what it is doing.
  if (def.remix) return remixBar(state, s, def, def.remix);
  const t = s.clock;
  const sec = (n: number): string => `${(Math.max(0, n) / 60).toFixed(1)}s`;
  const name = HOUR_NAME[def.hour];
  const open = sovereignChestOpen(state);
  if (def.hour === 'freeze') {
    if (s.jam && t < s.jam.until) {
      return {
        state: 'exposed',
        status: `${name} · heart jammed ${sec(s.jam.until - t)}`,
      };
    }
    if (open === 'open')
      return { state: 'exposed', status: `${name} · chest open` };
    if (sovereignFreezing(s, def, t)) {
      return { state: 'stop', status: `${name} · echoes frozen` };
    }
    const w = sovereignFreezeWindup(def, t);
    if (w !== null)
      return { state: 'windup', status: `${name} · freeze in ${sec(w)}` };
    return { state: 'calm', status: name };
  }
  if (def.hour === 'rewind') {
    const r = def.rewind!;
    if (open === 'break' && s.win) {
      return {
        state: 'exposed',
        status: `${name} · chest open · ${s.win.arrows}/${def.breakArrows ?? 4}`,
      };
    }
    const left = nextSovereignRewind(r, t + 1) - t;
    if (left <= r.telegraph) {
      return { state: 'windup', status: `${name} · rewind in ${sec(left)}` };
    }
    return { state: 'calm', status: name };
  }
  if (def.hour === 'haste') {
    const p = sovereignHastePhase(s, def, t);
    const status: Record<SovereignHastePhase, string> = {
      calm: name,
      windup: `${name} · staff planted`,
      hasted: `${name} · hasted`,
      overheat: `${name} · overheated`,
      anchored: `${name} · anchored ${sec((s.anchor?.until ?? t) - t)}`,
    };
    const look: Record<SovereignHastePhase, string> = {
      calm: 'calm',
      windup: 'windup',
      hasted: 'charged',
      overheat: 'exposed',
      anchored: 'exposed',
    };
    return { state: look[p], status: status[p] };
  }
  if (open === 'break' && s.win) {
    return {
      state: 'exposed',
      status: `${name} · Last Hour · ${s.win.arrows}/${def.breakArrows ?? 4}`,
    };
  }
  if (open === 'open')
    return { state: 'exposed', status: `${name} · chest open` };
  const next = sovereignNextChime(def, t);
  if (next && next.at - t <= (def.chimes?.windup ?? 36)) {
    return {
      state: 'windup',
      status: `${name} · ${next.kind === 'last' ? 'the Last Hour' : 'chime'} in ${sec(next.at - t)}`,
    };
  }
  return { state: 'calm', status: name };
};

export type SovereignWait = {
  until:
    | 'frozen'
    | 'thawed'
    | 'jammed'
    | 'open'
    | 'rewind'
    | 'ring'
    | 'anchored'
    | 'overheat'
    | 'defeated';
};

/** Scripted waits on his state (`presets.ts` `waitForSovereign`). */
export const sovereignWaitDone = (
  sim: SimulationState,
  w: SovereignWait
): boolean => {
  const s = sim.sovereign;
  const def = s ? sovereignPhase(sim.level, s.phase) : null;
  if (!s || !def) return true;
  const t = sim.tick;
  switch (w.until) {
    case 'frozen':
      return sovereignFreezing(s, def, t);
    case 'thawed':
      return !sovereignFreezing(s, def, t);
    case 'jammed':
      return s.jam !== null;
    case 'open':
      return sovereignChestOpen(sim) !== 'closed';
    case 'rewind':
      return def.rewind !== undefined && isSovereignRewindTick(def.rewind, t);
    case 'ring':
      return (sim.shackles ?? []).some(
        (p) => p.id === SOVEREIGN_STAFF && p.hookable
      );
    case 'anchored':
      return s.anchor !== null;
    case 'overheat':
      return sovereignHastePhase(s, def, t) === 'overheat';
    case 'defeated':
      return s.defeated;
  }
};

// ── Daily 89: the rehearsal remix (`SovereignPhaseDef.remix`) ────────────

/** The bow's shot, as `simulation.ts` steps it (`stepBow`). */
const SHOT_SPEED = 600;
const SHOT_HOLD_TICKS = 15;
const SHOT_COOLDOWN_TICKS = 30;

/** The remix's seals across the fight, or null for the campaign's hours. */
const remixSealTotal = (level: LevelDef): number | null => {
  const phases = level.sovereign?.phases ?? [];
  if (!phases.some((p) => p.remix)) return null;
  return phases.reduce((n, p) => n + (p.remix?.seals.length ?? 0), 0);
};

/** The Stopped Hour holds `t`: he and his projectiles stand still. */
export const sovereignStopped = (
  s: SovereignState,
  def: SovereignPhaseDef,
  t: number
): boolean => {
  const rx = def.remix;
  const st = rx?.stopped;
  if (!rx || !st || !live(s)) return false;
  const c = t % rx.cycle;
  return c >= st.from && c < st.to;
};

/** He catches now: hasted, and the hour isn't stopped. */
const remixCatching = (
  s: SovereignState,
  def: SovereignPhaseDef,
  t: number
): boolean =>
  def.haste !== undefined &&
  !sovereignStopped(s, def, t) &&
  sovereignHastePhase(s, def, t) === 'hasted';

/** Seal `seal`'s moment holds at `t` (whoever's arrow it is). */
const remixSealTime = (
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef,
  seal: SovereignRemixSeal,
  t: number
): boolean => {
  const c = t % rx.cycle;
  switch (seal.kind) {
    case 'overheat':
      return sovereignHastePhase(s, def, t) === 'overheat';
    case 'volley':
      return remixCatching(s, def, t);
    case 'window':
    case 'hits':
      return c >= seal.from && c < seal.to;
  }
};

const isBreakSeal = (seal: SovereignRemixSeal): boolean =>
  seal.kind === 'volley' || seal.kind === 'hits';

/**
 * A drawn bow the freeze caught looses on the thaw tick (45° if FIRE was
 * held 15 ticks), as if FIRE were let go; the recording's own release then
 * finds the bow cooling and comes to nothing.
 */
const looseOnThaw = (state: SimulationState, gh: ActorState): void => {
  const bow = gh.bow;
  if (!bow || !gh.alive || !bow.prevFire || bow.heldTicks <= 0) return;
  if (bow.cooldown > 0) return;
  const kind: ArrowKind | null =
    bow[bow.nocked] > 0 ? bow.nocked : bow.stun > 0 ? 'stun' : null;
  if (!kind) return;
  const up = bow.heldTicks >= SHOT_HOLD_TICKS;
  const diag = SHOT_SPEED * Math.SQRT1_2;
  bow[kind] -= 1;
  if (bow[bow.nocked] <= 0) bow.nocked = 'stun';
  bow.cooldown = SHOT_COOLDOWN_TICKS;
  bow.heldTicks = 0;
  bow.prevFire = false;
  state.shots.push({
    id: state.nextShotId,
    owner: gh.ghostIndex,
    kind,
    x: gh.x + ACTOR_W / 2,
    y: gh.y + ACTOR_H / 2,
    vx: gh.facing * (up ? diag : SHOT_SPEED),
    vy: up ? -diag : 0,
    travelled: 0,
  });
  state.nextShotId += 1;
  state.events.push(`shot-fired:${gh.ghostIndex}:${kind}:${up ? 45 : 0}`);
  state.events.push(`sovereign-loose:${gh.ghostIndex}`);
};

/** Start of a remixed tick: the thaw's looses, the Stopped Hour's edges. */
const remixTickStart = (
  state: SimulationState,
  s: SovereignState,
  rx: SovereignRemixDef,
  freezing: boolean
): void => {
  if (!live(s)) return;
  // `s.frozen` still holds last tick's flags: who thaws now.
  if (rx.pausesNock && !freezing) {
    state.ghosts.forEach((gh, i) => {
      if (s.frozen[i]) looseOnThaw(state, gh);
    });
  }
  const st = rx.stopped;
  const c = s.clock % rx.cycle;
  if (st && c === st.from) state.events.push('sovereign-stopped');
  if (st && c === st.to) state.events.push('sovereign-resumed');
};

/** A remixed seal breaks: armour, the stagger, and maybe the Phase Break. */
const remixSeal = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef,
  power: SovereignPower,
  shot: ShotState,
  k: number
): void => {
  const r = s.remix;
  const seal = rx.seals[k];
  if (!r || !seal) return;
  r.sealed[k] = true;
  const before = (state.level.sovereign?.phases ?? [])
    .slice(0, s.phase)
    .reduce((n, p) => n + (p.remix?.seals.length ?? 0), 0);
  const n = before + r.sealed.filter(Boolean).length;
  const what = isBreakSeal(seal) ? 'break' : 'ordinary';
  const who = String(shot.owner);
  s.armourUntil = s.clock + power.armourTicks;
  state.events.push(`sovereign-seal:${what}:${def.hour}:${who}:${n}`);
  state.events.push(`sovereign-chest:${what}:${shot.kind}:${who}`);
  s.hitAt = s.clock;
  s.reelUntil = s.clock + power.reelTicks;
  if (r.sealed.every(Boolean)) phaseBreak(state, s);
};

/** An arrow in the keyhole: the first unbroken seal it counts for. */
const remixKeyhole = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef,
  power: SovereignPower,
  shot: ShotState,
  snap: (why: string) => boolean
): boolean => {
  const r = s.remix;
  const t = s.clock;
  if (!r) return snap('closed');
  if (shot.kind === 'anchor' || shot.kind === 'resonance') return snap('kind');
  if (t < s.armourUntil) return snap('armour');
  let open = false;
  let present = false;
  for (let k = 0; k < rx.seals.length; k += 1) {
    const seal = rx.seals[k]!;
    if (!remixSealTime(s, def, rx, seal, t)) continue;
    if (seal.kind === 'volley' && !s.through.includes(shot.id)) continue;
    // After a rewind only the past can hit him.
    if (seal.kind === 'hits' && seal.rewound && !r.rewound.includes(shot.id)) {
      present = true;
      continue;
    }
    open = true;
    if (r.sealed[k]) continue;
    if (seal.kind === 'hits') {
      const who = r.owners[k]!;
      if (who.includes(shot.owner)) continue;
      who.push(shot.owner);
      state.events.push(
        `sovereign-mark:${who.length}:${seal.count}:${shot.owner}`
      );
      if (who.length < seal.count) {
        s.hitAt = t;
        return true;
      }
    }
    remixSeal(state, s, def, rx, power, shot, k);
    return true;
  }
  if (open) {
    state.events.push(`sovereign-chest:stagger:${shot.kind}:${shot.owner}`);
    s.hitAt = t;
    return true;
  }
  return snap(present ? 'present' : 'closed');
};

/**
 * An arrow in a remixed phase: hasted, he notes it entering his catch
 * zone; in the keyhole it counts toward a seal or snaps; on the rest of him
 * it snaps, unless its line runs on into the keyhole (the line test).
 */
const remixShotHit = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef,
  power: SovereignPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const chest = sovereignChest(state.level, power);
  const pending = s.pending.some((p) => p.id === shot.id);
  if (!pending && remixCatching(s, def, s.clock)) {
    const zr = power.catchZone;
    const inZone = (x - chest.x) ** 2 + (y - chest.y) ** 2 <= zr * zr;
    if (inZone && !s.seen.includes(shot.id)) {
      s.seen.push(shot.id);
      s.pending.push({ id: shot.id, owner: shot.owner });
      return false;
    }
  }
  if (pending) return false;
  const snap = (why: string): boolean => {
    state.events.push(`sovereign-snap:${why}:${shot.owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  if ((x - chest.x) ** 2 + (y - chest.y) ** 2 <= chest.r * chest.r) {
    return remixKeyhole(state, s, def, rx, power, shot, snap);
  }
  if (!boxHas(sovereignBody(state.level, power), x, y)) return false;
  if (aheadMiss(x, y, shot.vx, shot.vy, chest.x, chest.y) <= chest.r) {
    return false;
  }
  return snap('armour');
};

/** The tick an arrow was loosed (it flies 10 px a tick, from its loose tick on). */
const loosedAt = (shot: ShotState, t: number): number =>
  t - Math.round(shot.travelled / (SHOT_SPEED / 60)) + 1;

/**
 * Hasted, he takes this tick's arrivals: one caught; the rest of his
 * reset through (with `twins`, only those loosed on the caught one's tick).
 */
const remixArrivals = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef
): void => {
  if (s.run && s.clock > s.run.until) s.run = null;
  const arrivals = [...s.pending].sort(
    (a, b) => (a.owner < 0 ? 1e6 : a.owner) - (b.owner < 0 ? 1e6 : b.owner)
  );
  s.pending = [];
  const remove = new Set<number>();
  for (const a of arrivals) {
    const shot = state.shots.find((sh) => sh.id === a.id);
    if (!shot) continue;
    const twin = !def.remix?.twins || s.run?.loosed === loosedAt(shot, s.clock);
    if (s.run && twin) {
      s.through.push(a.id);
      state.events.push(`sovereign-through:reset:${a.owner}`);
      continue;
    }
    const side: -1 | 1 = shot.vx > 0 ? -1 : 1;
    const by = ownerActor(state, a.owner);
    s.held.push({
      shot: a.id,
      kind: shot.kind,
      owner: a.owner,
      side,
      at: s.clock,
      aim: by ? centre(by) : { x: shot.x, y: shot.y },
    });
    remove.add(a.id);
    s.run = {
      until: s.clock + (def.reset?.haste ?? 8),
      loosed: loosedAt(shot, s.clock),
    };
    state.events.push(`sovereign-catch:${a.owner}:${side}`);
  }
  if (remove.size > 0) {
    state.shots = state.shots.filter((sh) => !remove.has(sh.id));
  }
  const alive = new Set(state.shots.map((sh) => sh.id));
  s.through = s.through.filter((id) => alive.has(id));
  if (s.seen.length > MEMORY) s.seen = s.seen.slice(-MEMORY);
};

/**
 * His remixed turn: catches; throwbacks and the sweep (both still in the
 * Stopped Hour); the hex.
 */
const stepRemix = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  power: SovereignPower,
  ctx: SovereignContext
): void => {
  remixArrivals(state, s, def);
  if (!sovereignStopped(s, def, s.clock)) {
    stepThrows(state, s, power);
    stepThrown(state, s, power, ctx);
    if (state.status !== 'running') return;
    stepWaves(state, s, def, ctx);
    if (state.status !== 'running') return;
  }
  if (def.hexAt !== undefined) stepHexes(state, s, def, power);
};

const remixSealsIntact = (
  state: SimulationState,
  s: SovereignState
): boolean[] =>
  (state.level.sovereign?.phases ?? []).flatMap((p, k) =>
    (p.remix?.seals ?? []).map((_, j) => {
      if (k < s.phase) return false;
      if (k > s.phase) return true;
      if (s.broken || s.defeated) return false;
      return !(s.remix?.sealed[j] ?? false);
    })
  );

/** The first unbroken seal whose moment holds now (-1: none). */
const remixSealNow = (
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef
): number =>
  rx.seals.findIndex(
    (seal, i) => !s.remix?.sealed[i] && remixSealTime(s, def, rx, seal, s.clock)
  );

const remixChestOpen = (
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef
): 'closed' | 'open' | 'break' => {
  if (s.clock < s.armourUntil) return 'closed';
  const seal = rx.seals[remixSealNow(s, def, rx)];
  if (!seal) return 'closed';
  return isBreakSeal(seal) ? 'break' : 'open';
};

const remixBar = (
  state: SimulationState,
  s: SovereignState,
  def: SovereignPhaseDef,
  rx: SovereignRemixDef
): { state: string; status: string } => {
  const t = s.clock;
  const c = t % rx.cycle;
  const sec = (n: number): string => `${(Math.max(0, n) / 60).toFixed(1)}s`;
  const say = (look: string, what: string) => ({
    state: look,
    status: `${rx.name} · ${what}`,
  });
  const counted = (k: number): string => {
    const seal = rx.seals[k];
    if (seal?.kind !== 'hits') return '';
    return ` · ${s.remix?.owners[k]?.length ?? 0}/${seal.count}`;
  };
  const st = rx.stopped;
  if (st && sovereignStopped(s, def, t)) {
    const k = rx.seals.findIndex((x) => x.kind === 'hits');
    return say('exposed', `the Stopped Hour ${sec(st.to - c)}${counted(k)}`);
  }
  if (sovereignFreezing(s, def, t)) return say('stop', 'echoes frozen');
  if (sovereignChestOpen(state) !== 'closed') {
    const k = remixSealNow(s, def, rx);
    const seal = rx.seals[k];
    if (seal?.kind === 'volley') {
      const how = rx.twins ? 'arrows loosed together get' : 'a volley gets';
      return say('charged', `hasted: only ${how} through`);
    }
    if (seal?.kind === 'overheat') {
      return say('exposed', 'overheated: keyhole vented');
    }
    const via = seal?.kind === 'hits' && seal.rewound ? ' to the past' : '';
    return say('exposed', `keyhole open${via}${counted(k)}`);
  }
  const w = sovereignFreezeWindup(def, t);
  if (w !== null) return say('windup', `freeze in ${sec(w)}`);
  if (def.rewind) {
    const left = nextSovereignRewind(def.rewind, t + 1) - t;
    if (left <= def.rewind.telegraph) {
      return say('windup', `rewind in ${sec(left)}`);
    }
  }
  const next = sovereignNextChime(def, t);
  if (next && next.at - t <= (def.chimes?.windup ?? 36)) {
    return say('windup', `chime in ${sec(next.at - t)}`);
  }
  if (st && c < st.from && st.from - c <= 45) {
    return say('windup', `the Stopped Hour in ${sec(st.from - c)}`);
  }
  if (def.haste) {
    const p = sovereignHastePhase(s, def, t);
    if (p === 'windup') return say('windup', 'staff planted');
    if (p === 'hasted') return say('charged', 'hasted');
  }
  if (s.hexes.some((h) => !h.live)) return say('windup', 'Lag Hex');
  return say('calm', 'keyhole shut');
};
