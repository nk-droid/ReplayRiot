import type { TwinSwapPower } from './bosses';
import {
  dropHeldChain,
  shackleChains,
  snapChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import {
  crateRope,
  type LevelDef,
  type PlatformDef,
  type Point,
  type QuiverDef,
} from './levels';
import type {
  ActorState,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 114 · The Twinswap Jesters, Tick (cyan) and Tock (magenta): a boss
 * with two bodies that never walk. They only trade places.
 * Spec: plans/campaign/bosses/twinswap-jesters.md and stages/stage_114.md.
 * Introduces **swap** (twin swap, echo swap, dodge swap) and the
 * **coordinated strike** against two bodies.
 *
 * - **Coordinated strike:** a mask takes a Stun or Heavy Arrow only while
 *   it is exposed (after a toss, in a fumble, in the tangle heap). Both
 *   masks hit within `windowTicks` (30) = 2 seals; then both masks are
 *   armoured for `armourTicks` (one strike a window: a fumble, tangle or
 *   trip opens a new one). A lone hit gives nothing: the hit jester
 *   laughs and `dodgeTicks` (30) later they dodge-swap (P1–P2 a twin swap;
 *   P3 the other jester trades places with the nearest body).
 * - **Jingle-balls:** at each toss both jesters lob a brass ball at the
 *   body nearest each (you included). The ring is drawn at that body's
 *   feet when the wind-up starts; the ball lands 96 ticks later and kills
 *   whoever stands in its 80 × 40 impact (an echo is shot, you lose the
 *   attempt). Its chime purifies corrupted echoes within 80 px.
 * - **Twin swap** (P1, P3): the two exchange places after a 36-tick
 *   telegraph, while their brass ankle rings are hookable. An ankle tied
 *   to a post (a tether) makes the swap fail: both **fumble**, masks
 *   exposed, for the tether time (90; 180 Tempered), then the chain snaps.
 * - **Echo swap** (P2, and P3's dodge): the active jester (P2: Tick, then
 *   Tock, in turn) points at the **nearest body** (you included: the same
 *   rule for every body, so recording matches replay; ties: you, then the
 *   older echo; stalled and dead bodies are ignored) and 45 ticks later
 *   trades places with it. The jester lands where the body stood (it falls
 *   if that was mid-air) and bows, rooted and guarded, for 90 ticks. The
 *   body is **traded**: it plays on from the jester's spot for 60 ticks,
 *   then an echo stalls there (grey, world stone) and you lose the attempt
 *   (recorded, that run becomes an echo that stalls in the same place).
 * - **Chandelier** (P2): a hanging crate whose rope any arrow cuts. A
 *   jester under it when it falls takes the environmental takedown (P2's
 *   Phase Break); a body under it is crushed.
 * - **Jump rope** (P3): both on the floor, they spin the manacle chain
 *   across the floor between them (three bottom passes). A body on the
 *   ground in the zone within 8 ticks of a pass is caught. A stalled echo
 *   standing in the zone at a pass trips them (masks exposed, 120 ticks).
 * - **Bind** (P3): a bind (`bind.ts`) between the two ankles tangles them:
 *   they yank together over 30 ticks into a heap at their midpoint, masks
 *   low and exposed, for the tangle time (90; 180 Tempered); then the link
 *   snaps and they cartwheel back to their marks. The chain wraps up the
 *   Bind's maker and anyone standing between them: held fast (no move,
 *   jump or shot) until it snaps. The heap's masks need their partner hit
 *   within `heap.windowTicks` (18), tighter than the bow's 30-tick reload.
 * - **Contact** is harmless: bodies pass through them (they're dodgers).
 * Every rule reads the phase clock and positions, and treats you and your
 * echoes alike.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;
/** Daily 82: the gilt sheath's reach (the rope's own cut reach is 5). */
const GILT_REACH = 6;

export const JESTER_IDS = ['tick', 'tock'] as const;
export type JesterId = (typeof JESTER_IDS)[number];
/** Shackle point ids of their ankle rings (Tick, Tock). */
export const JESTER_ANKLES = ['jester-tick-ankle', 'jester-tock-ankle'];

/**
 * The act each phase plays. Daily 82: 'shuffle' (the rehearsal's three-way
 * shuffle: a toss, then Tock → Tick's spot, Tick → the nearest echo's, and
 * that echo → Tock's).
 */
export type JesterAct = 'twin' | 'switcheroo' | 'rope' | 'shuffle';
/** What exposes their masks, or (chandelier) takes them down. */
export type JesterStrikeKind =
  'toss' | 'fumble' | 'tangle' | 'trip' | 'chandelier';

/** One phase of the fight (one segment of the chamber). */
export type JestersPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  act: JesterAct;
  /** Their feet at the phase opening: Tick, then Tock. */
  marks: [Point, Point];
  /** Ticks per cycle (twin, switcheroo 300; rope 480). */
  cycleTicks?: number;
  /** Where in its cycle the act opens (P2 opens on its echo swap: 150). */
  offset?: number;
  /** The Phase Break. Daily 82: 'strike', a paired strike after a toss. */
  breakBy: 'tether' | 'chandelier' | 'bind' | 'strike';
  /** P2: the hanging crate that is the chandelier. */
  chandelier?: string;
  /** Platforms, crates, posts and rings only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
  /** Daily 82 (rehearsal): the phase holds only its two Break seals. */
  breakOnly?: boolean;
  /**
   * Daily 82 (rehearsal): a strike takes two archers: a mask hit by the
   * body that hit its partner doesn't pair. The heap then takes the
   * ordinary `windowTicks` (its tighter window kept one bow from it).
   */
  twoArchers?: boolean;
  /** Daily 82 (rehearsal): the tangle wraps nobody (its binder can shoot). */
  noWrap?: boolean;
  /**
   * Daily 82 (rehearsal): the chandelier's rope is sheathed in gilt except
   * at this knot: an arrow there cuts it, one anywhere else glances off.
   */
  knot?: Box;
  /** Daily 82 (rehearsal): platforms drawn as iron railings (presentation). */
  railing?: string[];
};

/** Daily 82: a three-way shuffle in its telegraph (target null: a twin swap). */
export type JesterShuffle = {
  /** The echo Tick will land on (its slot), or null (no echo: twin swap). */
  target: number | null;
  at: number;
  swapAt: number;
};

export type JesterBody = {
  id: JesterId;
  /** Feet (centre x, bottom y). */
  x: number;
  y: number;
  vy: number;
  facing: -1 | 1;
  /** Bowing after an echo swap (rooted, mask covered) until this clock. */
  bowUntil: number;
  /** Laughing at a lone hit until this clock. */
  laughUntil: number;
  /** Clock of the last hit on its mask (the hit frame). */
  hitAt: number;
};

/** A jingle-ball: the ring is drawn at wind-up, it lands at `lands`. */
export type JingleBall = {
  from: number;
  /** -1 you, i echo i. */
  target: number;
  /** The landing ring's centre (on the surface). */
  x: number;
  y: number;
  /** Where it leaves the hand (at release). */
  sx: number;
  sy: number;
  at: number;
  release: number;
  lands: number;
};

/** An echo swap in its telegraph. */
export type JesterTrade = {
  jester: number;
  /** -1 you, i echo i. */
  target: number;
  at: number;
  swapAt: number;
};

export type JestersMode = 'opening' | 'act' | 'fumble' | 'tangle' | 'trip';

export type JestersState = {
  phase: number;
  /** Phase clock (ticks since the segment started). */
  clock: number;
  /** The act's own clock: it stands still in fumbles and tangles. */
  act: number;
  mode: JestersMode;
  modeAt: number;
  modeUntil: number;
  jesters: [JesterBody, JesterBody];
  /** Tangle heap centre (feet), while tangled. */
  heap: Point | null;
  /** Where each stood when the tangle began (to yank from). */
  heapFrom: [Point, Point] | null;
  /** Masks armoured (white) until this clock after a strike. */
  armourUntil: number;
  /** Bodies wrapped in the tangle (held fast until it ends): owners. */
  wrapped: number[];
  /** A lone hit waiting for its partner: jester index and clock. */
  pending: { j: number; at: number; owner?: number } | null;
  trade: JesterTrade | null;
  /** Daily 82: the three-way shuffle in its telegraph. */
  shuffle?: JesterShuffle | null;
  /** Bodies traded away: slot (0 you, i + 1 echo i) → clock of the trade. */
  traded: Record<number, number>;
  balls: JingleBall[];
  /** Ticks each untied hook has hung on an ankle, by chain id. */
  shake: Record<number, number>;
  /** Last twin swap (the renderer's spiral). */
  swappedAt: number;
  chandelierDone: boolean;
  ordinary: number;
  breaks: number;
  strikeAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for their turn. */
export type JestersContext = {
  endClone: (ghost: ActorState, fate: 'shot') => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Strain) => void;
  purify: (idx: number) => void;
  solidPlatforms: PlatformDef[];
};

/** Seals each phase: an ordinary strike (2) and the Phase Break (2). */
export const JESTERS_ORDINARY_SEALS = 2;
export const JESTERS_BREAK_SEALS = 2;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's twin-swap power, if the Twinswap Jesters run it. */
export const jestersPower = (level: LevelDef): TwinSwapPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'twin-swap' && level.jesters?.length ? p : null;
};

export const jestersPhase = (
  level: LevelDef,
  phase: number
): JestersPhaseDef | null => level.jesters?.[phase] ?? null;

export const isFinalJestersPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.jesters?.length ?? 1) - 1;

const cycleOf = (def: JestersPhaseDef): number =>
  def.cycleTicks ?? (def.act === 'rope' ? 480 : 300);

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates, posts and rings (plus what belongs to no layer), and the phase's
 * quiver. Other chambers come back unchanged.
 */
export const jestersPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.jesters;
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
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

const freshJester = (id: JesterId, at: Point, facing: -1 | 1): JesterBody => ({
  id,
  x: at.x,
  y: at.y,
  vy: 0,
  facing,
  bowUntil: -1,
  laughUntil: -1,
  hitAt: -1000,
});

export const createJestersState = (
  level: LevelDef,
  segment: number
): JestersState | null => {
  const def = jestersPhase(level, segment);
  const power = jestersPower(level);
  if (!def || !power) return null;
  const [a, b] = def.marks;
  return {
    phase: segment,
    clock: 0,
    act: 0,
    mode: 'opening',
    modeAt: 0,
    modeUntil: power.openingTicks,
    jesters: [
      freshJester('tick', a, a.x <= b.x ? 1 : -1),
      freshJester('tock', b, b.x >= a.x ? -1 : 1),
    ],
    heap: null,
    heapFrom: null,
    armourUntil: -1,
    wrapped: [],
    pending: null,
    trade: null,
    // Daily 82: the rehearsal's shuffle.
    ...(def.act === 'shuffle' ? { shuffle: null } : {}),
    traded: {},
    balls: [],
    shake: {},
    swappedAt: -1000,
    chandelierDone: false,
    ordinary: 0,
    breaks: 0,
    strikeAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

export type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const feet = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H,
});

/** Every body: you (owner -1), then each echo (owner i). */
const bodies = (state: SimulationState): Array<[ActorState, number]> => [
  [state.player, -1],
  ...state.ghosts.map((g, i): [ActorState, number] => [g, i]),
];

const bodyOf = (state: SimulationState, owner: number): ActorState | null =>
  owner < 0 ? state.player : (state.ghosts[owner] ?? null);

/** A stalled echo or a statue is world stone: never targeted or traded. */
const stone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

/** A live body the jesters can aim at or trade with. */
const loose = (a: ActorState): boolean => a.alive && !stone(a);

/** The nearest loose body to a point (feet to feet); ties: you, then older. */
const nearestBody = (state: SimulationState, at: Point): number | null => {
  let best: number | null = null;
  let bestD = Infinity;
  for (const [a, owner] of bodies(state)) {
    if (!loose(a)) continue;
    const f = feet(a);
    const d = Math.sqrt((f.x - at.x) ** 2 + (f.y - at.y) ** 2);
    if (d < bestD) {
      bestD = d;
      best = owner;
    }
  }
  return best;
};

/**
 * Daily 82: the echo nearest Tick (feet to feet; ties: the older), the one
 * a shuffle would take now. You are never shuffled; stalled echoes are
 * stone.
 */
export const jestersShuffleTarget = (state: SimulationState): number | null => {
  const g = state.jesters;
  if (!g) return null;
  const at = { x: g.jesters[0].x, y: g.jesters[0].y };
  let best: number | null = null;
  let bestD = Infinity;
  for (let i = 0; i < state.ghosts.length; i += 1) {
    const a = state.ghosts[i]!;
    if (!loose(a)) continue;
    const f = feet(a);
    const d = Math.sqrt((f.x - at.x) ** 2 + (f.y - at.y) ** 2);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
};

/** A jester's body box (feet-anchored). */
export const jesterBox = (j: JesterBody, power: TwinSwapPower): Box => ({
  x: j.x - power.body.w / 2,
  y: j.y - power.body.h,
  w: power.body.w,
  h: power.body.h,
});

/** The tangle heap's box. */
export const heapBox = (heap: Point, power: TwinSwapPower): Box => ({
  x: heap.x - power.heap.w / 2,
  y: heap.y - power.heap.h,
  w: power.heap.w,
  h: power.heap.h,
});

/** The top of whatever stands under (x, y) (platforms, landed crates). */
const surfaceBelow = (
  state: SimulationState,
  solid: readonly PlatformDef[],
  x: number,
  y: number
): number | null => {
  let best: number | null = null;
  for (const p of solid) {
    if (x < p.x || x > p.x + p.width || p.y < y - 1) continue;
    if (best === null || p.y < best) best = p.y;
  }
  for (const c of state.crates) {
    if (c.hung || x < c.x || x > c.x + c.size || c.y < y - 1) continue;
    if (best === null || c.y < best) best = c.y;
  }
  return best;
};

/** Each jester's mask centre now (in the heap: low, side by side). */
export const jesterMask = (
  g: JestersState,
  power: TwinSwapPower,
  j: number
): Point => {
  const jb = g.jesters[j]!;
  if (g.mode === 'tangle' && g.heap && heapFormed(g, power)) {
    const other = g.jesters[1 - j]!;
    const side = jb.x < other.x || (jb.x === other.x && j === 0) ? -1 : 1;
    return {
      x: g.heap.x + side * power.heap.maskApart,
      y: g.heap.y - power.heap.maskUp,
    };
  }
  return { x: jb.x, y: jb.y - power.mask.up };
};

const heapFormed = (g: JestersState, power: TwinSwapPower): boolean =>
  g.mode === 'tangle' && g.clock - g.modeAt >= power.yankTicks;

// ── The act's schedule (cycle ticks, from the boss doc) ───────────────────

type Schedule = {
  toss: number;
  /** Ankles offered: [from, to) windows. */
  hookable: Array<[number, number]>;
  /** The twin swap's tick (its telegraph is the hookable window before). */
  twinSwap: number | null;
  /** P2: the echo swap's telegraph start. */
  trade: number | null;
  /** P3: the rope's turns and its bottom passes. */
  rope: { from: number; to: number; passes: number[] } | null;
  /** Daily 82: the three-way shuffle's telegraph start. */
  shuffle?: number;
};

const SCHEDULES: Record<JesterAct, Schedule> = {
  twin: {
    toss: 0,
    hookable: [[228, 264]],
    twinSwap: 264,
    trade: null,
    rope: null,
  },
  switcheroo: { toss: 0, hookable: [], twinSwap: null, trade: 150, rope: null },
  rope: {
    toss: 252,
    hookable: [
      [0, 36],
      [384, 420],
    ],
    twinSwap: 420,
    trade: null,
    rope: { from: 36, to: 252, passes: [72, 144, 216] },
  },
  // Daily 82: toss at 0, the shuffle telegraphed 150–194 (ankles offered).
  shuffle: {
    toss: 0,
    hookable: [[150, 195]],
    twinSwap: null,
    trade: null,
    rope: null,
    shuffle: 150,
  },
};

/** Where the act is in its cycle, and which cycle. */
export const jestersCycle = (
  g: JestersState,
  def: JestersPhaseDef
): { c: number; k: number } => {
  const n = g.act + (def.offset ?? 0);
  const cycle = cycleOf(def);
  return { c: n % cycle, k: Math.floor(n / cycle) };
};

const inWindow = (c: number, w: [number, number]): boolean =>
  c >= w[0] && c < w[1];

/** Their ankle rings are offered (the swap and rope wind-ups). */
export const jestersHookable = (
  g: JestersState,
  def: JestersPhaseDef
): boolean => {
  if (g.mode !== 'act' || g.broken || g.defeated) return false;
  const { c } = jestersCycle(g, def);
  return SCHEDULES[def.act].hookable.some((w) => inWindow(c, w));
};

/** Exposure after a toss: the masks' 72 ticks, unless armoured. */
const tossExposed = (
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower
): boolean => {
  if (g.mode !== 'act') return false;
  const { c } = jestersCycle(g, def);
  const release = SCHEDULES[def.act].toss + power.toss.windup;
  return c >= release && c < release + power.exposeTicks;
};

/** What exposes the masks now (null: guarded). */
export const jestersExposure = (
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower
): Exclude<JesterStrikeKind, 'chandelier'> | null => {
  if (g.broken || g.defeated || g.clock < g.armourUntil) return null;
  if (g.mode === 'fumble') return 'fumble';
  if (g.mode === 'trip') return 'trip';
  if (g.mode === 'tangle') return heapFormed(g, power) ? 'tangle' : null;
  return tossExposed(g, def, power) ? 'toss' : null;
};

/** Whether one jester's mask takes an arrow now. */
export const jesterMaskOpen = (
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  j: number
): boolean => {
  const kind = jestersExposure(g, def, power);
  if (!kind) return false;
  const jb = g.jesters[j]!;
  return kind !== 'toss' || (g.clock >= jb.bowUntil && jb.vy === 0);
};

/** The rope zone now (x span on the floor), or null with no rope. */
export const jestersRopeZone = (
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower
): { x1: number; x2: number; y: number } | null => {
  const [a, b] = g.jesters;
  if (def.act !== 'rope' || Math.abs(a.y - b.y) > 1) return null;
  const x1 = Math.min(a.x, b.x) + power.rope.inset;
  const x2 = Math.max(a.x, b.x) - power.rope.inset;
  if (x2 - x1 < 40 || x2 - x1 > power.rope.maxSpan) return null;
  return { x1, x2, y: a.y };
};

/** The rope's phase now: 0 at a bottom pass, or null while it isn't spun. */
export const jestersRopeTurn = (
  g: JestersState,
  def: JestersPhaseDef
): number | null => {
  const rope = SCHEDULES[def.act].rope;
  if (!rope || g.mode !== 'act') return null;
  const { c } = jestersCycle(g, def);
  if (c < rope.from || c >= rope.to) return null;
  return ((c - rope.passes[0]! + 36) % 72) / 72;
};

// ── Seals ─────────────────────────────────────────────────────────────────

const breakKinds = (def: JestersPhaseDef): JesterStrikeKind[] =>
  def.breakBy === 'tether'
    ? ['fumble']
    : def.breakBy === 'chandelier'
      ? ['chandelier']
      : // Daily 82: a paired strike after a toss.
        def.breakBy === 'strike'
        ? ['toss']
        : ['tangle', 'trip'];

/** Ordinary seals a phase holds (Daily 82: none in a `breakOnly` phase). */
const ordinarySeals = (def: JestersPhaseDef): number =>
  def.breakOnly ? 0 : JESTERS_ORDINARY_SEALS;

const phaseBreak = (state: SimulationState, g: JestersState): void => {
  state.shackles = [];
  g.balls = [];
  g.trade = null;
  if (g.shuffle) g.shuffle = null;
  g.wrapped = [];
  if (!isFinalJestersPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('jesters-defeated');
};

/**
 * A strike landed (both masks inside the window, or the chandelier on one):
 * the phase's Break seals if it is the Break's kind, else ordinary seals.
 */
const strike = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  kind: JesterStrikeKind,
  who: string
): void => {
  const isBreak = breakKinds(def).includes(kind);
  let seal: 'break' | 'ordinary' | null = null;
  if (isBreak && g.breaks < JESTERS_BREAK_SEALS) seal = 'break';
  else if (kind !== 'chandelier' && g.ordinary < ordinarySeals(def)) {
    seal = 'ordinary';
  }
  g.pending = null;
  g.strikeAt = g.clock;
  g.armourUntil = g.clock + power.armourTicks;
  for (const j of g.jesters) j.laughUntil = -1;
  if (!seal) {
    state.events.push(`jesters-strike:${kind}:none:${who}`);
    return;
  }
  for (let n = 0; n < 2; n += 1) {
    if (seal === 'break') g.breaks += 1;
    else g.ordinary += 1;
    state.events.push(
      `jesters-seal:${seal}:${kind}:${who}:${g.ordinary + g.breaks}`
    );
  }
  state.events.push(`jesters-strike:${kind}:${seal}:${who}`);
  if (g.ordinary >= ordinarySeals(def) && g.breaks >= JESTERS_BREAK_SEALS) {
    phaseBreak(state, g);
  }
};

// ── Moving bodies ─────────────────────────────────────────────────────────

/** Untied hooks on a jester's ankle let go when it moves (its chain zips). */
const releaseAnkle = (state: SimulationState, j: number): void => {
  for (const c of shackleChains(state, JESTER_ANKLES[j]!)) {
    if (c.phase === 'attached') snapChain(state, c, 'tension');
  }
};

/** Tied chains on an ankle that hold it to the world (not to its twin). */
const tethers = (state: SimulationState, j: number): ChainState[] =>
  shackleChains(state, JESTER_ANKLES[j]!).filter(
    (c) => c.phase === 'tied' && !isTwinBind(c)
  );

const isTwinBind = (c: ChainState): boolean =>
  Boolean(
    c.bind &&
    c.target?.kind === 'shackle' &&
    c.bind.b.kind === 'shackle' &&
    JESTER_ANKLES.includes(c.target.id) &&
    JESTER_ANKLES.includes(c.bind.b.id) &&
    c.target.id !== c.bind.b.id
  );

/** Binds between the two ankles (the tangle). */
const twinBinds = (state: SimulationState): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) => c.phase === 'tied' && isTwinBind(c)
  );

const twinSwap = (state: SimulationState, g: JestersState): void => {
  const [a, b] = g.jesters;
  releaseAnkle(state, 0);
  releaseAnkle(state, 1);
  const ax = a.x;
  const ay = a.y;
  a.x = b.x;
  a.y = b.y;
  b.x = ax;
  b.y = ay;
  a.vy = 0;
  b.vy = 0;
  a.facing = a.x <= b.x ? 1 : -1;
  b.facing = b.x >= a.x ? -1 : 1;
  g.swappedAt = g.clock;
  state.events.push('jesters-swap:twin');
};

/** A tied ankle makes the swap fail: both fumble for the tether time. */
const tryTwinSwap = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower
): void => {
  const held = [0, 1].filter((j) => tethers(state, j).length > 0);
  if (held.length === 0) {
    twinSwap(state, g);
    return;
  }
  g.mode = 'fumble';
  g.modeAt = g.clock;
  g.modeUntil = g.clock + tetherTicks(state, power);
  g.pending = null;
  // A new window: last window's armour doesn't carry into it.
  g.armourUntil = -1;
  state.events.push(`jesters-fumble:${held.join(',')}`);
};

const tetherTicks = (state: SimulationState, power: TwinSwapPower): number =>
  power.tetherTicks * (state.level.chain?.tempered ? 2 : 1);

/** The echo swap: the jester and the body trade places. */
const trade = (
  state: SimulationState,
  g: JestersState,
  t: JesterTrade,
  power: TwinSwapPower
): void => {
  const a = bodyOf(state, t.target);
  const jb = g.jesters[t.jester]!;
  if (!a || !loose(a)) {
    state.events.push(`jesters-trade-fizzle:${t.jester}:${t.target}`);
    return;
  }
  releaseAnkle(state, t.jester);
  // The body lets go of whatever it held: it is somewhere else now.
  const held = (state.chain?.chains ?? []).find(
    (c) =>
      c.owner === t.target &&
      (c.phase === 'attached' || c.phase === 'flying') &&
      !c.bind
  );
  if (held) dropHeldChain(state, held);
  const was = feet(a);
  a.x = jb.x - ACTOR_W / 2;
  a.y = jb.y - ACTOR_H;
  a.prevX = a.x;
  a.vx = 0;
  a.vy = 0;
  a.rideIdx = -1;
  a.knockTicks = 0;
  a.onGround = false;
  jb.x = was.x;
  jb.y = was.y;
  jb.vy = 0;
  jb.bowUntil = g.clock + power.bowTicks;
  g.traded[t.target + 1] = g.clock;
  state.events.push(`jesters-swap:trade:${t.jester}:${t.target}`);
};

/**
 * Daily 82: the three-way shuffle. Tock takes Tick's spot, Tick the echo's
 * and the echo Tock's, where it plays on from its recording; 60 ticks later
 * it stalls (`traded`). With no echo (or a tied ankle) it is a twin swap.
 */
const shuffle = (
  state: SimulationState,
  g: JestersState,
  s: JesterShuffle,
  power: TwinSwapPower
): void => {
  const a = s.target === null ? null : (state.ghosts[s.target] ?? null);
  const held = [0, 1].some((j) => tethers(state, j).length > 0);
  if (!a || !loose(a) || s.target === null || held) {
    tryTwinSwap(state, g, power);
    return;
  }
  releaseAnkle(state, 0);
  releaseAnkle(state, 1);
  // The echo lets go of whatever it held: it is somewhere else now.
  const grip = (state.chain?.chains ?? []).find(
    (c) =>
      c.owner === s.target &&
      (c.phase === 'attached' || c.phase === 'flying') &&
      !c.bind
  );
  if (grip) dropHeldChain(state, grip);
  const [tick, tock] = g.jesters;
  const was = feet(a);
  a.x = tock.x - ACTOR_W / 2;
  a.y = tock.y - ACTOR_H;
  a.prevX = a.x;
  a.vx = 0;
  a.vy = 0;
  a.rideIdx = -1;
  a.knockTicks = 0;
  a.onGround = false;
  tock.x = tick.x;
  tock.y = tick.y;
  tock.vy = 0;
  tick.x = was.x;
  tick.y = was.y;
  tick.vy = 0;
  tick.facing = tick.x <= tock.x ? 1 : -1;
  tock.facing = tock.x >= tick.x ? -1 : 1;
  g.swappedAt = g.clock;
  g.traded[s.target + 1] = g.clock;
  state.events.push(`jesters-swap:shuffle:${s.target}`);
};

/** Jesters swapped into mid-air drop to whatever is below. */
const stepFalls = (
  state: SimulationState,
  g: JestersState,
  solid: readonly PlatformDef[]
): void => {
  if (g.mode === 'tangle') return;
  for (const jb of g.jesters) {
    const floor = surfaceBelow(state, solid, jb.x, jb.y);
    if (floor !== null && Math.abs(floor - jb.y) < 0.5 && jb.vy === 0) {
      jb.y = floor;
      continue;
    }
    jb.vy = Math.min(jb.vy + GRAVITY * DT, MAX_FALL);
    const next = jb.y + jb.vy * DT;
    if (floor !== null && next >= floor) {
      jb.y = floor;
      jb.vy = 0;
      state.events.push(`jesters-land:${jb.id}`);
    } else {
      jb.y = Math.min(next, state.level.height ?? 540);
    }
  }
};

// ── Their turn ────────────────────────────────────────────────────────────

/** Start a toss: each jester picks the body nearest it and draws a ring. */
const startToss = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower,
  solid: readonly PlatformDef[]
): void => {
  g.jesters.forEach((jb, j) => {
    if (jb.vy !== 0) return;
    const target = nearestBody(state, { x: jb.x, y: jb.y });
    if (target === null) return;
    const a = bodyOf(state, target)!;
    const f = feet(a);
    const y = surfaceBelow(state, solid, f.x, f.y) ?? f.y;
    g.balls.push({
      from: j,
      target,
      x: f.x,
      y,
      sx: jb.x + jb.facing * 18,
      sy: jb.y - power.mask.up - 30,
      at: g.clock,
      release: g.clock + power.toss.windup,
      lands: g.clock + power.toss.windup + power.toss.flight,
    });
    state.events.push(`jesters-toss:${j}:${target}:${Math.round(f.x)}`);
  });
};

/** A ball lands: its impact kills, its chime purifies. */
const landBalls = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower,
  ctx: JestersContext
): void => {
  const landing = g.balls.filter((b) => b.lands === g.clock);
  g.balls = g.balls.filter((b) => b.lands > g.clock);
  for (const ball of landing) {
    const zone: Box = {
      x: ball.x - power.toss.zone.w / 2,
      y: ball.y - power.toss.zone.h,
      w: power.toss.zone.w,
      h: power.toss.zone.h,
    };
    state.events.push(
      `jesters-chime:${Math.round(ball.x)}:${Math.round(ball.y)}`
    );
    for (const [a, owner] of bodies(state)) {
      if (!loose(a) || !overlaps(actorBox(a), zone)) continue;
      if (owner < 0) {
        ctx.failRun('jesters', 'Struck by a jingle-ball');
        return;
      }
      ctx.endClone(a, 'shot');
      if (!a.alive) state.events.push(`clone-shot:${owner}:jingle`);
    }
    state.ghosts.forEach((gh, i) => {
      if (!gh.alive || gh.strain === 'none') return;
      const f = feet(gh);
      const d = Math.sqrt(
        (f.x - ball.x) ** 2 + (f.y - ACTOR_H / 2 - ball.y) ** 2
      );
      if (d <= power.toss.chime) ctx.purify(i);
    });
  }
};

/** Traded bodies: 60 ticks on, an echo stalls and you lose the attempt. */
const stepTraded = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower,
  ctx: JestersContext
): void => {
  for (const [slotKey, at] of Object.entries(g.traded)) {
    if (g.clock !== at + power.tradeStallTicks) continue;
    const slot = Number(slotKey);
    if (slot === 0) {
      if (state.player.alive) {
        state.events.push('jesters-traded:-1');
        ctx.failRun('jesters', 'Traded away by the jesters');
        return;
      }
      continue;
    }
    const gh = state.ghosts[slot - 1];
    if (!gh?.alive || gh.strain !== 'none') continue;
    state.events.push(`jesters-traded:${slot - 1}`);
    ctx.fracture(slot - 1, 'stall');
  }
};

/** The chandelier: a jester under it is taken down, a body crushed. */
const stepChandelier = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  ctx: JestersContext
): void => {
  if (!def.chandelier || g.chandelierDone) return;
  const crate = state.crates.find((c) => c.id === def.chandelier);
  if (!crate || crate.hung) return;
  const box: Box = { x: crate.x, y: crate.y, w: crate.size, h: crate.size };
  // Cut this tick: it starts to fall next tick. Landed: it's a wreck.
  if (crate.vy <= 0) {
    const hungAt = state.level.crates.find((c) => c.id === crate.id)?.y;
    if (hungAt === undefined || crate.y > hungAt) {
      g.chandelierDone = true;
      state.events.push('jesters-chandelier-down');
    }
    return;
  }
  for (const [a, owner] of bodies(state)) {
    if (!a.alive || !overlaps(actorBox(a), box)) continue;
    if (owner < 0) {
      ctx.failRun('jesters', 'Crushed by the chandelier');
      return;
    }
    if (stone(a)) continue;
    ctx.endClone(a, 'shot');
    if (!a.alive) state.events.push(`clone-shot:${owner}:chandelier`);
  }
  for (let j = 0; j < 2; j += 1) {
    const jb = g.jesters[j]!;
    if (!overlaps(jesterBox(jb, power), box)) continue;
    g.chandelierDone = true;
    jb.hitAt = g.clock;
    state.events.push(`jesters-crushed:${j}`);
    strike(state, g, def, power, 'chandelier', `chandelier:${j}`);
    return;
  }
};

/** Untied hooks on an ankle are shaken off after `shakeTicks`. */
const stepShake = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower
): void => {
  const seen: Record<number, number> = {};
  for (const id of JESTER_ANKLES) {
    for (const c of shackleChains(state, id)) {
      if (c.phase !== 'attached') continue;
      // A bind's second hook is on its way: it isn't dangling.
      if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) {
        seen[c.id] = g.shake[c.id] ?? 0;
        continue;
      }
      const n = (g.shake[c.id] ?? 0) + 1;
      seen[c.id] = n;
      if (n > power.shakeTicks) {
        state.events.push(`jesters-shook:${c.owner}`);
        snapChain(state, c, 'tension');
      }
    }
  }
  g.shake = seen;
};

/** The Bind: two ankles linked → they tangle into a heap. */
const stepTangle = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower
): void => {
  const binds = twinBinds(state);
  if (g.mode !== 'tangle') {
    if (binds.length === 0 || (g.mode !== 'act' && g.mode !== 'opening')) {
      return;
    }
    const [a, b] = g.jesters;
    g.mode = 'tangle';
    g.modeAt = g.clock;
    g.modeUntil = g.clock + power.yankTicks + tangleTicks(state, power);
    g.heap = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) };
    g.heapFrom = [
      { x: a.x, y: a.y },
      { x: b.x, y: b.y },
    ];
    g.pending = null;
    g.trade = null;
    if (g.shuffle) g.shuffle = null;
    g.armourUntil = -1;
    state.events.push(`jesters-tangle:${Math.round(g.heap.x)}`);
    // Daily 82: a `noWrap` tangle holds nobody.
    if (!jestersPhase(state.level, g.phase)?.noWrap)
      wrap(state, g, power, binds);
    hold(state, g);
    return;
  }
  hold(state, g);
  const heap = g.heap!;
  const from = g.heapFrom!;
  const t = Math.min(1, (g.clock - g.modeAt) / power.yankTicks);
  g.jesters.forEach((jb, j) => {
    const f = from[j]!;
    const side =
      f.x < from[1 - j]!.x || (f.x === from[1 - j]!.x && j === 0) ? -1 : 1;
    const to = heap.x + side * power.heap.maskApart;
    jb.x = f.x + (to - f.x) * t;
    jb.y = f.y + (heap.y - f.y) * t;
    jb.vy = 0;
  });
  if (g.clock >= g.modeUntil || binds.length === 0) {
    untangle(state, g);
  }
};

const tangleTicks = (state: SimulationState, power: TwinSwapPower): number =>
  power.tangleTicks * (state.level.chain?.tempered ? 2 : 1);

/**
 * The tangle's chain wraps up the Bind's maker and whoever stands between
 * the twins (their ankles' span, up to their height): held fast until the
 * link snaps. So the binder can't also strike the heap.
 */
const wrap = (
  state: SimulationState,
  g: JestersState,
  power: TwinSwapPower,
  binds: ChainState[]
): void => {
  const [a, b] = g.jesters;
  const floor = Math.max(a.y, b.y);
  const span: Box = {
    x: Math.min(a.x, b.x),
    y: floor - power.body.h,
    w: Math.abs(a.x - b.x),
    h: power.body.h,
  };
  const makers = new Set(binds.map((c) => c.owner));
  g.wrapped = bodies(state)
    .filter(([body, owner]) => {
      if (!loose(body)) return false;
      return makers.has(owner) || overlaps(actorBox(body), span);
    })
    .map(([, owner]) => owner);
  for (const owner of g.wrapped) state.events.push(`jesters-wrapped:${owner}`);
};

/** Wrapped bodies can't move, jump or loose an arrow (same for everyone). */
const hold = (state: SimulationState, g: JestersState): void => {
  for (const owner of g.wrapped) {
    const body = bodyOf(state, owner);
    if (!body || !loose(body)) continue;
    body.knockTicks = 2;
    body.knockVx = 0;
    body.vx = 0;
    if (body.bow) body.bow.cooldown = Math.max(body.bow.cooldown, 2);
  }
};

/** The link snaps and they cartwheel back to their marks. */
const untangle = (state: SimulationState, g: JestersState): void => {
  for (const c of twinBinds(state)) snapChain(state, c, 'tension');
  const def = jestersPhase(state.level, g.phase);
  g.jesters.forEach((jb, j) => {
    const mark = def?.marks[j] ?? { x: jb.x, y: jb.y };
    jb.x = mark.x;
    jb.y = mark.y;
    jb.vy = 0;
  });
  const [a, b] = g.jesters;
  a.facing = a.x <= b.x ? 1 : -1;
  b.facing = b.x >= a.x ? -1 : 1;
  g.mode = 'act';
  g.modeAt = g.clock;
  g.heap = null;
  g.heapFrom = null;
  g.wrapped = [];
  state.events.push('jesters-untangle');
};

/** The jump rope's bottom pass: grounded bodies in the zone are caught. */
const ropePass = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  ctx: JestersContext,
  exact: boolean
): void => {
  const zone = jestersRopeZone(g, def, power);
  if (!zone) return;
  const inZone = (a: ActorState): boolean =>
    a.x + ACTOR_W > zone.x1 &&
    a.x < zone.x2 &&
    Math.abs(a.y + ACTOR_H - zone.y) <= 2;
  // A statue or stalled echo standing in the zone stops the rope: they trip.
  if (exact && state.ghosts.some((gh) => stone(gh) && inZone(gh))) {
    g.mode = 'trip';
    g.modeAt = g.clock;
    g.modeUntil = g.clock + power.tripTicks;
    g.armourUntil = -1;
    state.events.push('jesters-trip');
    return;
  }
  for (const [a, owner] of bodies(state)) {
    if (!loose(a) || !a.onGround || !inZone(a)) continue;
    if (owner < 0) {
      ctx.failRun('jesters', 'Caught by the jump rope');
      return;
    }
    ctx.endClone(a, 'shot');
    if (!a.alive) state.events.push(`clone-shot:${owner}:rope`);
  }
};

/** The act's events this cycle tick. */
const stepAct = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  ctx: JestersContext
): void => {
  const sched = SCHEDULES[def.act];
  const { c, k } = jestersCycle(g, def);
  if (c === sched.toss) startToss(state, g, power, ctx.solidPlatforms);
  if (sched.twinSwap !== null && c === sched.twinSwap) {
    tryTwinSwap(state, g, power);
  }
  // Daily 82: the shuffle picks its echo on the telegraph's first tick.
  if (sched.shuffle !== undefined && c === sched.shuffle && !g.shuffle) {
    const target = jestersShuffleTarget(state);
    g.shuffle = {
      target,
      at: g.clock,
      swapAt: g.clock + power.tradeTelegraph,
    };
    state.events.push(`jesters-shuffle:${target ?? 'twin'}`);
  }
  if (sched.trade !== null && c === sched.trade && !g.trade) {
    const j = k % 2;
    const jb = g.jesters[j]!;
    const target = nearestBody(state, { x: jb.x, y: jb.y });
    if (target !== null) {
      g.trade = {
        jester: j,
        target,
        at: g.clock,
        swapAt: g.clock + power.tradeTelegraph,
      };
      state.events.push(`jesters-point:${j}:${target}`);
    }
  }
  if (sched.rope && g.mode === 'act') {
    for (const pass of sched.rope.passes) {
      if (c === pass - power.rope.hupLead) {
        state.events.push('jesters-hup');
      }
      if (c >= pass - power.rope.hitHalf && c < pass + power.rope.hitHalf) {
        ropePass(state, g, def, power, ctx, c === pass);
        if (state.status !== 'running' || g.mode !== 'act') break;
      }
    }
  }
};

/** A lone hit's partner never came: they dodge. */
const stepDodge = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower
): void => {
  const p = g.pending;
  if (!p || g.clock - p.at < power.dodgeTicks) return;
  g.pending = null;
  if (g.mode !== 'act') return;
  state.events.push(`jesters-dodge:${p.j}`);
  if (def.act !== 'rope') {
    tryTwinSwap(state, g, power);
    return;
  }
  // P3: the other jester trades places with the body nearest it.
  if (g.trade) return;
  const j = 1 - p.j;
  const jb = g.jesters[j]!;
  const target = nearestBody(state, { x: jb.x, y: jb.y });
  if (target === null) return;
  g.trade = {
    jester: j,
    target,
    at: g.clock,
    swapAt: g.clock + power.tradeTelegraph,
  };
  state.events.push(`jesters-point:${j}:${target}`);
};

const publish = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower
): void => {
  const hookable = jestersHookable(g, def);
  state.shackles = g.jesters.map((jb, j): ShacklePoint => ({
    id: JESTER_ANKLES[j]!,
    x: jb.x,
    y: jb.y - power.ankle.up,
    hookable,
    catchBox: {
      x: jb.x - power.body.w / 2,
      y: jb.y - power.ankle.catchH,
      w: power.body.w,
      h: power.ankle.catchH,
    },
  }));
};

/**
 * The Twinswap Jesters' turn, after every body, chain, crate and arrow
 * moved this tick: falls, the chandelier, jingle-balls landing, traded
 * bodies, the shove, fumbles and the tangle, the act's schedule (tosses,
 * swaps, the rope), dodges, and their ankle rings. Arrows hit their masks
 * in `jestersShotHit`.
 */
export const stepJesters = (
  state: SimulationState,
  ctx: JestersContext
): void => {
  const g = state.jesters;
  const power = jestersPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = jestersPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepFalls(state, g, ctx.solidPlatforms);
  stepChandelier(state, g, def, power, ctx);
  if (state.status !== 'running' || g.broken || g.defeated) {
    g.clock += 1;
    return;
  }
  landBalls(state, g, power, ctx);
  if (state.status !== 'running') return;
  stepTraded(state, g, power, ctx);
  if (state.status !== 'running') return;
  stepShake(state, g, power);
  stepTangle(state, g, power);
  if ((g.mode === 'fumble' || g.mode === 'trip') && g.clock >= g.modeUntil) {
    for (let j = 0; j < 2; j += 1) {
      for (const c of tethers(state, j)) snapChain(state, c, 'tension');
    }
    g.mode = 'act';
    g.modeAt = g.clock;
    state.events.push('jesters-recover');
  }
  if (g.mode === 'opening' && g.clock >= g.modeUntil) {
    g.mode = 'act';
    g.modeAt = g.clock;
    state.events.push('jesters-act');
  }
  if (g.trade && g.clock >= g.trade.swapAt) {
    const t = g.trade;
    g.trade = null;
    if (g.mode === 'act') trade(state, g, t, power);
  }
  // Daily 82: the three-way shuffle lands.
  if (g.shuffle && g.clock >= g.shuffle.swapAt) {
    const sh = g.shuffle;
    g.shuffle = null;
    if (g.mode === 'act') shuffle(state, g, sh, power);
  }
  if (g.mode === 'act') {
    stepAct(state, g, def, power, ctx);
    if (state.status !== 'running') return;
  }
  stepDodge(state, g, def, power);
  publish(state, g, def, power);
  if (g.mode === 'act') g.act += 1;
  g.clock += 1;
};

// ── Arrows ────────────────────────────────────────────────────────────────

/** Distance from (cx, cy) to the arrow's path ahead of (x, y). */
const aheadMiss = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  cx: number,
  cy: number
): number => {
  const v = Math.sqrt(vx * vx + vy * vy) || 1;
  const ux = vx / v;
  const uy = vy / v;
  const t = Math.max(0, (cx - x) * ux + (cy - y) * uy);
  return Math.sqrt((x + ux * t - cx) ** 2 + (y + uy * t - cy) ** 2);
};

/**
 * An arrow (any owner) in one of the shot's sub-steps. An exposed mask
 * takes a Stun or Heavy Arrow (weak point first: an arrow whose path runs
 * on into an exposed mask flies through the body to it); a guarded mask,
 * a hat or a body snaps it. True when they stopped it.
 */
export const jestersShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.jesters;
  const power = state.level ? jestersPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = jestersPhase(state.level, g.phase);
  if (!def) return false;
  const owner = shot.owner;
  const snap = (why: string): boolean => {
    state.events.push(`jesters-snap:${why}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  // Daily 82: the chandelier's gilt rope: only its knot cuts.
  if (def.knot && knotShotHit(state, def, def.knot, x, y)) {
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  }
  const r = g.mode === 'tangle' ? power.heap.maskRadius : power.mask.radius;
  for (let j = 0; j < 2; j += 1) {
    const m = jesterMask(g, power, j);
    if ((x - m.x) ** 2 + (y - m.y) ** 2 > r * r) continue;
    if (!jesterMaskOpen(g, def, power, j)) return snap('guarded');
    if (shot.kind !== 'stun' && shot.kind !== 'heavy') return snap('kind');
    maskHit(state, g, def, power, j, owner);
    return true;
  }
  const boxes: Box[] =
    g.mode === 'tangle' && g.heap && heapFormed(g, power)
      ? [heapBox(g.heap, power)]
      : g.jesters.map((jb) => jesterBox(jb, power));
  const inside = boxes.some(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  );
  if (!inside) return false;
  // Weak point first: flying on into an exposed mask, it passes the body.
  for (let j = 0; j < 2; j += 1) {
    if (!jesterMaskOpen(g, def, power, j)) continue;
    const m = jesterMask(g, power, j);
    if (aheadMiss(x, y, shot.vx, shot.vy, m.x, m.y) <= r) return false;
  }
  return snap('body');
};

/** Distance from (x, y) to the segment a–b. */
const segmentMiss = (x: number, y: number, a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t =
    l2 > 0
      ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2))
      : 0;
  return Math.sqrt((a.x + dx * t - x) ** 2 + (a.y + dy * t - y) ** 2);
};

/**
 * Daily 82: an arrow at the chandelier's hanging rope. In the knot it cuts
 * the rope; anywhere else on the rope (a hair wider than the rope's own cut
 * reach, so it is seen first) the gilt sheath turns it. True when it stops.
 */
const knotShotHit = (
  state: SimulationState,
  def: JestersPhaseDef,
  knot: Box,
  x: number,
  y: number
): boolean => {
  const crate = state.crates.find((c) => c.id === def.chandelier);
  const cdef = state.level.crates.find((c) => c.id === def.chandelier);
  if (!crate?.hung || !cdef) return false;
  if (
    x >= knot.x &&
    x <= knot.x + knot.w &&
    y >= knot.y &&
    y <= knot.y + knot.h
  ) {
    crate.hung = false;
    state.events.push(`jesters-knot:${crate.id}`, `crate-cut:${crate.id}`);
    return true;
  }
  const rope = crateRope(cdef, crate);
  if (!rope) return false;
  for (let k = 1; k < rope.length; k += 1) {
    if (segmentMiss(x, y, rope[k - 1]!, rope[k]!) <= GILT_REACH) {
      state.events.push(`jesters-gilt:${Math.round(x)}`);
      return true;
    }
  }
  return false;
};

/** A mask hit: a strike if its partner was hit inside the window. */
const maskHit = (
  state: SimulationState,
  g: JestersState,
  def: JestersPhaseDef,
  power: TwinSwapPower,
  j: number,
  owner: number
): void => {
  const kind = jestersExposure(g, def, power);
  if (!kind) return;
  g.jesters[j]!.hitAt = g.clock;
  state.events.push(`jesters-mask:${j}:${owner}`);
  const p = g.pending;
  const window =
    kind === 'tangle' && !def.twoArchers
      ? power.heap.windowTicks
      : power.windowTicks;
  // Daily 82: with `twoArchers` the partner's arrow is another body's.
  const solo =
    def.twoArchers === true && p !== null && p.j !== j && p.owner === owner;
  if (p && p.j !== j && g.clock - p.at <= window && !solo) {
    strike(state, g, def, power, kind, `${p.j}+${j}:${owner}`);
    return;
  }
  if (solo) state.events.push(`jesters-solo:${owner}`);
  if (p && (p.j === j || solo)) return;
  g.pending = def.twoArchers ? { j, at: g.clock, owner } : { j, at: g.clock };
  if (kind === 'toss') g.jesters[j]!.laughUntil = g.clock + power.dodgeTicks;
};

/** The exit opens once they are defeated (last phase). */
export const jestersExitOpen = (g: JestersState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type JestersWait = {
  until:
    | 'act'
    | 'exposed'
    | 'hookable'
    | 'fumble'
    | 'heap'
    | 'trade'
    | 'swapped'
    | 'down'
    /** Daily 82: a three-way shuffle is in its telegraph. */
    | 'shuffle';
};

/** Whether a `waitForJesters` waypoint is done. */
export const jestersWaitDone = (
  sim: SimulationState,
  w: JestersWait
): boolean => {
  const g = sim.jesters;
  const def = g ? jestersPhase(sim.level, g.phase) : null;
  const power = jestersPower(sim.level);
  if (!g || !def || !power || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'act':
      return g.mode === 'act';
    case 'exposed':
      return jestersExposure(g, def, power) !== null;
    case 'hookable':
      return jestersHookable(g, def);
    case 'fumble':
      return g.mode === 'fumble' || g.mode === 'trip';
    case 'heap':
      return jestersExposure(g, def, power) === 'tangle';
    case 'trade':
      return g.trade !== null;
    case 'swapped':
      return g.clock - g.swappedAt <= 1;
    case 'down':
      return g.chandelierDone;
    case 'shuffle':
      return Boolean(g.shuffle);
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals a phase holds (4; Daily 82: 2 in a `breakOnly` phase). */
const phaseSeals = (def: JestersPhaseDef): number =>
  ordinarySeals(def) + JESTERS_BREAK_SEALS;

/** Seals across the whole fight (4 a phase). */
export const jestersSealCount = (level: LevelDef): number =>
  (level.jesters ?? []).reduce((n, def) => n + phaseSeals(def), 0);

/** The boss bar's pips (true = still standing). */
export const jestersSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.jesters;
  if (!g) return [];
  return (state.level.jesters ?? []).flatMap((def, i) =>
    Array.from({ length: phaseSeals(def) }, (__, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.ordinary + g.breaks;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const jestersBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.jesters;
  const def = g ? jestersPhase(state.level, g.phase) : null;
  const power = jestersPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The act is over')
      : say('vulnerable', 'The curtain falls · to the door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  const need = (): string => {
    const parts: string[] = [];
    if (g.ordinary < ordinarySeals(def)) parts.push('a paired strike');
    if (g.breaks < JESTERS_BREAK_SEALS) {
      parts.push(
        def.breakBy === 'tether'
          ? 'a tether'
          : def.breakBy === 'chandelier'
            ? 'the chandelier'
            : // Daily 82: two archers, both masks.
              def.breakBy === 'strike'
              ? 'a paired strike'
              : 'a Bind'
      );
    }
    return parts.join(' + ');
  };
  if (g.mode === 'opening') return say('calm', 'Places, please…');
  if (g.mode === 'fumble' || g.mode === 'trip') {
    return say(
      'vulnerable',
      `${g.mode === 'trip' ? 'Tripped' : 'Fumbling'} · ${secs(g.modeUntil - g.clock)}s · hit both masks`
    );
  }
  if (g.mode === 'tangle') {
    return heapFormed(g, power)
      ? say(
          'vulnerable',
          `Tangled · ${secs(g.modeUntil - g.clock)}s · hit both masks`
        )
      : say('windup', 'Bound · they tangle');
  }
  if (g.trade) {
    return say(
      'windup',
      `${g.trade.jester === 0 ? 'Tick' : 'Tock'} points · trade in ${secs(g.trade.swapAt - g.clock)}s`
    );
  }
  // Daily 82: the shuffle's telegraph.
  if (g.shuffle) {
    const left = secs(g.shuffle.swapAt - g.clock);
    return say(
      'windup',
      g.shuffle.target === null
        ? `No echo to shuffle · twin swap in ${left}s`
        : `Shuffle in ${left}s · Tick takes echo ${g.shuffle.target + 1}'s spot`
    );
  }
  if (g.pending) return say('windup', 'One mask hit · the other, quick!');
  const kind = jestersExposure(g, def, power);
  if (kind === 'toss') return say('vulnerable', `Masks open · ${need()}`);
  if (jestersHookable(g, def)) {
    return say('windup', 'Ankle rings offered · tie or Bind');
  }
  if (g.clock < g.armourUntil) return say('calm', `Masks armoured · ${need()}`);
  return say('calm', `Juggling · ${need()}`);
};
