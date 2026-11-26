import { anchorPlatformHit } from './anchorArrow';
import type { ArrowCatchPower } from './bosses';
import {
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import { HASTE_MULTIPLIER } from './fields';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  ArrowKind,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 134 · The Quickhand Regent, who never drops a thing.
 * Spec: plans/campaign/bosses/quickhand-regent.md and stages/stage_134.md.
 * Introduces the **arrow catch** (capacity, reset, throwback) and the
 * **Lag Hex**; adds his haste, the haste dash and the overheat.
 *
 * - **Catch.** The first arrow (any kind) to enter his catch zone while he
 *   has a free hand is caught and removed. Capacity 1 (phases 1–2: one
 *   hand pair) or 2 (phase 3: all four hands). With his capacity used up
 *   his hands reset (24 ticks; 16 hasted, 30 overheated): arrows entering
 *   then are not caught, and one on his exposed mainspring is a hit. In
 *   phase 3 the second catch must come within one reset of the first, or
 *   the first pair frees itself. Arrows entering on the same tick are
 *   taken by owner slot, older echoes first, you last.
 * - **He watches the bow.** While a catch run lasts (his hands not all
 *   free again), an arrow from a bow he has caught from is swatted aside
 *   with no hand spent. So a volley takes two bows (three in phase 3):
 *   you never out-aim him, you out-number him.
 * - **Throwback.** 36 ticks after a catch the arrow is thrown back along
 *   the line to where its shooter's centre was at the catch, 12 px a tick:
 *   it kills you, shoots an echo, stops at stone, crates and statues; an
 *   Anchor Arrow bites stone as a 6 s ring. A stagger drops what he holds.
 * - **Cuffs.** The lower wrist that holds a caught arrow shows its brass
 *   cuff (a shackle point). Hook it and tie it to a post (or bind it):
 *   **tangled** for the tether time (90; 180 Tempered). Phases 1–2: no
 *   catch, no throw, no hex, no sweep, and (phase 1) the mainspring is
 *   open, armour or not: any arrow on it is the Break. Phase 3: that pair
 *   is out, capacity 1 (and a volley then only earns an ordinary seal).
 *   An untied hook is shaken off after 20 ticks.
 * - **Lag Hex.** At his hex tick he marks the nearest clean echo within
 *   400 px of his catch zone's centre (phase 3: the two nearest; ties: the
 *   older slot); 45 ticks later it lands: for 240 ticks the echo takes its
 *   whole turn only every other tick and holds still between, recording
 *   paused (the Lagwarden's freeze, one echo at a time), so it runs 120
 *   ticks late with no drift, and builds rift exposure only on its turns.
 * - **Haste dash** (phase 2): a 36-tick lane line, then he crosses the
 *   deck at 30 px a tick to a perch and back; his low lunge kills you and
 *   shoots echoes in it, and **slams** into stone in the lane (a stalled
 *   echo, a statue, an iron crate): dazed 120 ticks, the phase's Break.
 * - **Claw sweep.** Someone within 100 px of him on the dais: claws up 36
 *   ticks, then everyone still that close is killed or shot.
 *
 * Doc rule kept that treats you and echoes differently (flagged in
 * QUICKHAND_API.md): the Lag Hex marks only echoes. A recording you make
 * isn't hexed while you play it and can be when it replays; the hex shows
 * where it would have marked you (`quickhand-hex-preview:-1`).
 */

const ACTOR_W = 28;
const ACTOR_H = 38;

/** Shackle ids: his lower wrist cuffs (left, right). */
export const CUFF_IDS = ['quickhand-cuff-l', 'quickhand-cuff-r'] as const;

export type QuickhandBreak = 'tangle' | 'dash-slam' | 'untied-triple';

/**
 * Daily 83 (rehearsal): the Regent's Hands. His two lower hands each catch
 * one arrow (left first) and hold it `hold` ticks (`hastedHold` if he is
 * hasted at the catch) before the throw; a hand that holds can't catch. An
 * arrow from a third bow arriving while both hands hold passes ('full'): on
 * his open mainspring it's a seal. The throw's aim tracks its shooter until
 * `lockTicks` before the throw. A hit doesn't make him drop what he holds.
 * A tied wrist keeps its arrow for `tetherTicks` (Tempered doubles it); the
 * other hand still catches. A slam only dazes him: his mainspring is open
 * while he's dazed, and any arrow on it then is the Break.
 */
export type QuickhandHandsDef = {
  hold: number;
  hastedHold: number;
  lockTicks: number;
  tetherTicks: number;
  /** This phase's seals: ordinary third-arrow hits, and the Break's worth. */
  ordinary: number;
  breakSeals: number;
};

/** One phase of the fight (one segment of the chamber). */
export type QuickhandPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  cycleTicks: number;
  /** Arrows caught per reset: 1 (one hand pair) or 2 (all four hands). */
  capacity: 1 | 2;
  /** His hands' reset once his capacity is used: normal, hasted, overheated. */
  reset: { normal: number; haste?: number; overheat?: number };
  /** Phase 1: winding (mainspring open), cycle ticks [from, to). */
  winding?: [number, number];
  /** Phases 2–3: hasted, then overheated (mainspring open). */
  haste?: [number, number];
  overheat?: [number, number];
  /** Phase 2: the dash to a perch (feet x on `floorY`) and back. */
  dash?: {
    telegraphAt: number;
    at: number;
    backTelegraphAt: number;
    backAt: number;
    perches: { w: number; e: number };
    floorY: number;
    /**
     * Rift fields whose node crystal his lunge crushes: once it sweeps a
     * node, that field is dead for the rest of the phase (`corruption.ts`).
     */
    tramples?: string[];
  };
  /** The dais he stands on (the dash leaves it; it never stops him). */
  dais: string;
  /** Cycle tick he marks his Lag Hex, and how many echoes (default 1). */
  hexAt: number;
  hexTargets?: number;
  /** How the Phase Break is taken. */
  breakHit: QuickhandBreak;
  /** Platforms, posts, crates and rift fields only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
  /** Daily 83 (rehearsal): two hands that hold, and the third arrow. */
  hands?: QuickhandHandsDef;
};

/** An arrow in his claw: thrown at `aim` 36 ticks after `at`. */
export type QuickhandHeld = {
  shot: number;
  kind: ArrowKind;
  owner: number;
  /** -1: a left hand (the arrow came from the west); 1: a right hand. */
  side: -1 | 1;
  /** 0: the lower (cuffed) pair; 1: the upper pair (phase 3). */
  pair: 0 | 1;
  at: number;
  aim: Point;
  /** Daily 83: the clock it's thrown (its aim locks `lockTicks` before). */
  throwAt?: number;
};

export type QuickhandThrown = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ArrowKind;
  owner: number;
  travelled: number;
};

/** A Lag Hex: marked at `at`, lands at `landAt`, lasts until `until`. */
export type QuickhandHex = {
  target: number;
  at: number;
  landAt: number;
  until: number;
  live: boolean;
};

/** An arrow he let through: why, and whether it beat two catches untied. */
export type QuickhandThrough = {
  id: number;
  owner: number;
  /** Daily 83: 'full', both hands held arrows (the third arrow). */
  why: 'reset' | 'tangle' | 'blind' | 'full';
  triple: boolean;
  tied: boolean;
};

export type QuickhandRun = {
  caught: number;
  owners: number[];
  /** The reset (or phase 3's second-catch window) runs to this clock. */
  until: number;
};

export type QuickhandDash = {
  /** Telegraph start, and the clock he goes. */
  at: number;
  go: number;
  to: number;
  back: boolean;
};

export type QuickhandMode = 'opening' | 'act';

export type QuickhandState = {
  phase: number;
  /** Phase clock (ticks since the segment started). */
  clock: number;
  /** The act's clock (after the opening). */
  act: number;
  mode: QuickhandMode;
  /** His feet. */
  x: number;
  y: number;
  facing: -1 | 1;
  home: Point;
  run: QuickhandRun | null;
  held: QuickhandHeld[];
  /** Arrows that entered his zone this tick (taken at the end of it). */
  pending: Array<{ id: number; owner: number }>;
  /** Shot ids that have entered his zone (recent ones). */
  seen: number[];
  through: QuickhandThrough[];
  thrown: QuickhandThrown[];
  tangle: { side: -1 | 1; at: number; until: number } | null;
  /** Ticks each untied hook has hung on a cuff, by chain id. */
  shake: Record<number, number>;
  hexes: QuickhandHex[];
  /** Which echoes hold still this tick (Lag Hex), for rift exposure. */
  hexRest: boolean[];
  sweep: { at: number; resolve: number } | null;
  sweepReady: number;
  dash: QuickhandDash | null;
  dazedUntil: number;
  /** After a slam: walking home (harmless). */
  returning: boolean;
  armourUntil: number;
  reelUntil: number;
  hitAt: number;
  slamAt: number;
  /** Rift fields his dash has trampled dead (phase 2's vent). */
  trampled: string[];
  ordinary: number;
  breaks: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for his turn. */
export type QuickhandContext = {
  endClone: (ghost: ActorState, fate: 'shot') => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  solidPlatforms: PlatformDef[];
};

/** Seals each phase: two ordinary (volleys) and the Phase Break (2). */
export const QUICKHAND_ORDINARY_SEALS = 2;
export const QUICKHAND_BREAK_SEALS = 2;

/** Daily 83: a phase's ordinary seals and the Break's worth (2 and 2 unless remixed). */
export const quickhandPhaseSeals = (
  def: QuickhandPhaseDef | null | undefined
): { ordinary: number; breaks: number } => ({
  ordinary: def?.hands?.ordinary ?? QUICKHAND_ORDINARY_SEALS,
  breaks: def?.hands?.breakSeals ?? QUICKHAND_BREAK_SEALS,
});

/** A tangle goes red for its last second. */
const RED_TICKS = 60;
/** Most shot ids remembered (seen / through). */
const MEMORY = 24;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's arrow-catch power, if the Quickhand Regent runs it. */
export const quickhandPower = (level: LevelDef): ArrowCatchPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'arrow-catch' && level.quickhand?.length ? p : null;
};

export const quickhandPhase = (
  level: LevelDef,
  phase: number
): QuickhandPhaseDef | null => level.quickhand?.[phase] ?? null;

export const isFinalQuickhandPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.quickhand?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * posts, crates and rift fields (plus what belongs to no layer), and the
 * phase's quiver. Other chambers come back unchanged.
 */
export const quickhandPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.quickhand;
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
    ...(level.riftFields ? { riftFields: level.riftFields.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createQuickhandState = (
  level: LevelDef,
  segment: number,
  ghostCount: number
): QuickhandState | null => {
  const def = quickhandPhase(level, segment);
  const power = quickhandPower(level);
  if (!def || !power) return null;
  const home = { x: level.boss?.x ?? 960, y: level.boss?.y ?? 400 };
  return {
    phase: segment,
    clock: 0,
    act: 0,
    mode: 'opening',
    x: home.x,
    y: home.y,
    facing: level.boss?.faceLeft ? -1 : 1,
    home,
    run: null,
    held: [],
    pending: [],
    seen: [],
    through: [],
    thrown: [],
    tangle: null,
    shake: {},
    hexes: [],
    hexRest: Array.from({ length: ghostCount }, () => false),
    sweep: null,
    sweepReady: 0,
    dash: null,
    dazedUntil: -1,
    returning: false,
    armourUntil: -1,
    reelUntil: -1,
    hitAt: -1000,
    slamAt: -1000,
    trampled: [],
    ordinary: 0,
    breaks: 0,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── The schedule ──────────────────────────────────────────────────────────

/** Where the act is in its cycle, and which cycle. */
export const quickhandCycle = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): { c: number; k: number } => ({
  c: g.act % def.cycleTicks,
  k: Math.floor(g.act / def.cycleTicks),
});

const inWin = (c: number, w: [number, number] | undefined): boolean =>
  Boolean(w) && c >= w![0] && c < w![1];

const acting = (g: QuickhandState): boolean =>
  g.mode === 'act' && !g.broken && !g.defeated;

export const quickhandWinding = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): boolean => acting(g) && inWin(quickhandCycle(g, def).c, def.winding);

export const quickhandHasted = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): boolean => acting(g) && inWin(quickhandCycle(g, def).c, def.haste);

export const quickhandOverheated = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): boolean => acting(g) && inWin(quickhandCycle(g, def).c, def.overheat);

export const quickhandDazed = (g: QuickhandState): boolean =>
  g.clock < g.dazedUntil;

/** He is moving at dash speed (not in its telegraph). */
export const quickhandDashing = (g: QuickhandState): boolean =>
  g.dash !== null && g.clock >= g.dash.go;

const atHome = (g: QuickhandState): boolean =>
  g.x === g.home.x && g.y === g.home.y;

/** His hands' reset now: hasted 24 / 1.5 = 16 unless the phase says. */
export const quickhandReset = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): number => {
  if (quickhandOverheated(g, def))
    return def.reset.overheat ?? def.reset.normal;
  if (quickhandHasted(g, def)) {
    return def.reset.haste ?? Math.round(def.reset.normal / HASTE_MULTIPLIER);
  }
  return def.reset.normal;
};

/** Hands he can catch with: a tangle stops all (phases 1–2) or a pair. */
export const quickhandCapacity = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): number => {
  // Daily 83: two hands; a tied one is out, the other still catches.
  if (def.hands) return g.tangle ? 1 : 2;
  if (!g.tangle) return def.capacity;
  return def.capacity > 1 ? def.capacity - 1 : 0;
};

/** Whether a tangle stops everything (phases 1–2: one pair, held fast). */
const tangleStopsAll = (g: QuickhandState, def: QuickhandPhaseDef): boolean =>
  g.tangle !== null && def.capacity <= 1 && !def.hands;

/** Whether his hands can catch now. */
export const quickhandCanCatch = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): boolean =>
  acting(g) &&
  !quickhandDazed(g) &&
  g.clock >= g.reelUntil &&
  !quickhandDashing(g) &&
  !g.returning &&
  quickhandCapacity(g, def) > 0;

/**
 * Whether his mainspring takes a hit now: winding (phase 1) or overheated
 * (phases 2–3), unarmoured; phase 1's tangle opens it, armour or not.
 */
export const quickhandExposed = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): boolean => {
  // Daily 83: slammed and dazed, his mainspring is open for the Break.
  if (def.hands && acting(g) && quickhandDazed(g)) {
    return def.breakHit === 'dash-slam' && g.breaks < def.hands.breakSeals;
  }
  if (!acting(g) || quickhandDazed(g) || g.clock < g.reelUntil) return false;
  if (def.breakHit === 'tangle' && g.tangle && !def.hands) return true;
  if (g.clock < g.armourUntil) return false;
  return quickhandWinding(g, def) || quickhandOverheated(g, def);
};

/** A hand's glow: white free, red holding, grey resetting (or tangled). */
export type HandGlow = 'free' | 'holding' | 'reset' | 'tangled';

/** His hands' glows, lower pair then upper pair, each [left, right]. */
export const quickhandHands = (
  g: QuickhandState,
  def: QuickhandPhaseDef
): HandGlow[][] => {
  const pairs = def.capacity > 1 ? 2 : 1;
  // Daily 83: each hand is free until it holds; no shared reset.
  const resetting =
    !def.hands && g.run !== null && g.run.caught >= quickhandCapacity(g, def);
  return Array.from({ length: pairs }, (_, pair) =>
    ([-1, 1] as const).map((side): HandGlow => {
      if (g.tangle && pair === 0 && g.tangle.side === side) return 'tangled';
      if (g.held.some((h) => h.side === side && h.pair === pair)) {
        return 'holding';
      }
      if (resetting || !quickhandCanCatch(g, def)) return 'reset';
      return 'free';
    })
  );
};

// ── Geometry ──────────────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number };

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const boxHas = (b: Box, x: number, y: number): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

/** A stalled echo or a statue is world stone. */
const stone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

export const quickhandZone = (g: QuickhandState, power: ArrowCatchPower) => ({
  x: g.x,
  y: g.y - power.catchZone.up,
  r: power.catchZone.radius,
});

export const quickhandMainspring = (
  g: QuickhandState,
  power: ArrowCatchPower
): Point & { r: number } => ({
  x: g.x,
  y: g.y - power.mainspring.up,
  r: power.mainspring.radius,
});

export const quickhandBody = (
  g: QuickhandState,
  power: ArrowCatchPower
): Box => ({
  x: g.x - power.body.w / 2,
  y: g.y - power.body.h,
  w: power.body.w,
  h: power.body.h,
});

/** A hand: the lower pair's wrist cuffs, or the upper pair's claws. */
export const quickhandHand = (
  g: QuickhandState,
  power: ArrowCatchPower,
  side: -1 | 1,
  pair: 0 | 1
): Point =>
  pair === 0
    ? { x: g.x + side * power.cuffs.out, y: g.y - power.cuffs.up }
    : { x: g.x + side * power.upperHands.out, y: g.y - power.upperHands.up };

/** His dash's lunge box at feet x on the deck. */
const dashBox = (x: number, floorY: number, power: ArrowCatchPower): Box => ({
  x: x - power.body.w / 2,
  y: floorY - power.dash.h,
  w: power.body.w,
  h: power.dash.h,
});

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

// ── Chains on his cuffs ───────────────────────────────────────────────────

/** Chains hooked or tied to a cuff (a bind with an end there counts). */
const cuffChains = (state: SimulationState, id: string): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      ((c.target?.kind === 'shackle' && c.target.id === id) ||
        (c.bind?.b.kind === 'shackle' && c.bind.b.id === id))
  );

/** World-owned chains holding a cuff: tied ones and binds. */
const tethers = (state: SimulationState, id: string): ChainState[] =>
  cuffChains(state, id).filter((c) => c.phase === 'tied');

const cuffId = (side: -1 | 1): string => CUFF_IDS[side < 0 ? 0 : 1];

const tetherTicks = (
  state: SimulationState,
  power: ArrowCatchPower,
  def: QuickhandPhaseDef
): number =>
  // Daily 83: the remix's own hold.
  (def.hands?.tetherTicks ?? power.tetherTicks) *
  (state.level.chain?.tempered ? 2 : 1);

/** Hooks hanging on a cuff (not tied) let go. */
const releaseCuff = (state: SimulationState, side: -1 | 1): void => {
  for (const c of cuffChains(state, cuffId(side))) {
    if (c.phase === 'attached') snapChain(state, c, 'tension');
  }
};

const snapCuffs = (state: SimulationState): void => {
  for (const id of CUFF_IDS) {
    for (const c of cuffChains(state, id)) snapChain(state, c, 'tension');
  }
};

/** Untied hooks on his cuffs are shaken off after `shakeTicks`. */
const stepShake = (
  state: SimulationState,
  g: QuickhandState,
  power: ArrowCatchPower
): void => {
  const seen: Record<number, number> = {};
  for (const id of CUFF_IDS) {
    for (const c of cuffChains(state, id)) {
      if (c.phase !== 'attached') continue;
      // A bind's second hook is on its way: it isn't dangling.
      if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) {
        seen[c.id] = g.shake[c.id] ?? 0;
        continue;
      }
      const n = (g.shake[c.id] ?? 0) + 1;
      seen[c.id] = n;
      if (n > power.shakeTicks) {
        state.events.push(`quickhand-shook:${c.owner}`);
        snapChain(state, c, 'tension');
      }
    }
  }
  g.shake = seen;
};

/** The lower hand on a side holds an arrow (its cuff shows). */
const cuffShows = (g: QuickhandState, side: -1 | 1): boolean =>
  g.held.some((h) => h.side === side && h.pair === 0);

/** His cuffs as shackle points: hookable while their hand holds. */
const publish = (state: SimulationState, g: QuickhandState): void => {
  const power = quickhandPower(state.level);
  if (!power) return;
  const free =
    acting(g) && !quickhandDazed(g) && !quickhandDashing(g) && !g.returning;
  state.shackles = ([-1, 1] as const).map((side): ShacklePoint => ({
    id: cuffId(side),
    ...quickhandHand(g, power, side, 0),
    hookable: free && !g.tangle && cuffShows(g, side),
  }));
};

// ── Seals ─────────────────────────────────────────────────────────────────

const sealCount = (g: QuickhandState): number => g.ordinary + g.breaks;

const phaseDone = (g: QuickhandState, def: QuickhandPhaseDef): boolean => {
  const need = quickhandPhaseSeals(def);
  return g.ordinary >= need.ordinary && g.breaks >= need.breaks;
};

const phaseBreak = (state: SimulationState, g: QuickhandState): void => {
  state.shackles = [];
  g.thrown = [];
  g.held = [];
  g.hexes = [];
  g.sweep = null;
  g.dash = null;
  if (!isFinalQuickhandPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('quickhand-defeated');
};

const takeBreak = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  kind: string,
  who: string
): boolean => {
  const worth = quickhandPhaseSeals(def).breaks;
  if (g.breaks >= worth) return false;
  for (let n = 0; n < worth; n += 1) {
    g.breaks += 1;
    state.events.push(`quickhand-seal:break:${kind}:${who}:${sealCount(g)}`);
  }
  return true;
};

/** Drops what his hands hold (no throw). */
const dropHeld = (
  state: SimulationState,
  g: QuickhandState,
  which?: (h: QuickhandHeld) => boolean
): void => {
  const gone = g.held.filter((h) => !which || which(h));
  if (gone.length === 0) return;
  g.held = g.held.filter((h) => which && !which(h));
  state.events.push(`quickhand-drop:${gone.length}`);
  for (const side of [-1, 1] as const) {
    if (!cuffShows(g, side) && !(g.tangle && g.tangle.side === side)) {
      releaseCuff(state, side);
    }
  }
};

/** Cancels his pending attacks: hex marks not yet landed, the sweep. */
const cancelAttacks = (state: SimulationState, g: QuickhandState): void => {
  const marked = g.hexes.filter((h) => !h.live);
  if (marked.length > 0) state.events.push('quickhand-hex-cancel');
  g.hexes = g.hexes.filter((h) => h.live);
  g.sweep = null;
};

const endTangle = (
  state: SimulationState,
  g: QuickhandState,
  why: 'snap' | 'free' | 'struck' | 'dash'
): void => {
  const t = g.tangle;
  if (!t) return;
  for (const c of cuffChains(state, cuffId(t.side))) {
    snapChain(state, c, 'tension');
  }
  g.tangle = null;
  g.run = null;
  state.events.push(`quickhand-untangled:${why}`);
  // The tangled claw lets its arrow fall.
  dropHeld(state, g, (h) => h.side === t.side && h.pair === 0);
};

/**
 * Daily 83: what a hit on his open mainspring earns in the remix. Dazed by
 * a slam, any arrow is the Break; otherwise only the third arrow (through
 * two full hands) seals: the Break with a hand tied (phase 1), else ordinary.
 */
const handsSeal = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  hands: QuickhandHandsDef,
  who: string,
  entry: QuickhandThrough | undefined
): 'break' | 'ordinary' | 'stagger' => {
  if (def.breakHit === 'dash-slam' && quickhandDazed(g)) {
    return takeBreak(state, g, def, 'slam', who) ? 'break' : 'stagger';
  }
  if (entry?.why !== 'full') return 'stagger';
  if (def.breakHit === 'tangle' && g.tangle) {
    const broke = takeBreak(state, g, def, 'tangle', who);
    endTangle(state, g, 'struck');
    if (broke) return 'break';
  }
  if (g.ordinary >= hands.ordinary) return 'stagger';
  g.ordinary += 1;
  state.events.push(`quickhand-seal:ordinary:volley:${who}:${sealCount(g)}`);
  return 'ordinary';
};

/** A hit on his mainspring: the seal (or Break) and the stagger. */
const springHit = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower,
  shot: ShotState,
  entry: QuickhandThrough | undefined
): void => {
  const who = String(shot.owner);
  g.hitAt = g.clock;
  let what: 'break' | 'ordinary' | 'stagger' = 'stagger';
  if (def.hands) {
    what = handsSeal(state, g, def, def.hands, who, entry);
  } else if (def.breakHit === 'tangle' && g.tangle) {
    if (takeBreak(state, g, def, 'tangle', who)) what = 'break';
    endTangle(state, g, 'struck');
  } else if (entry?.why === 'reset') {
    if (
      def.breakHit === 'untied-triple' &&
      entry.triple &&
      !entry.tied &&
      takeBreak(state, g, def, 'triple', who)
    ) {
      what = 'break';
    } else if (g.ordinary < quickhandPhaseSeals(def).ordinary) {
      g.ordinary += 1;
      state.events.push(
        `quickhand-seal:ordinary:volley:${who}:${sealCount(g)}`
      );
      what = 'ordinary';
    }
  }
  state.events.push(`quickhand-spring:${what}:${shot.kind}:${who}`);
  // The stagger: what he holds falls, his hands start over, armour 240.
  g.armourUntil = g.clock + power.armourTicks;
  g.reelUntil = g.clock + power.reelTicks;
  g.run = null;
  // Daily 83: he never drops a thing: what his hands hold is still thrown.
  if (!def.hands) dropHeld(state, g);
  cancelAttacks(state, g);
  if (phaseDone(g, def)) phaseBreak(state, g);
};

// ── Arrows ────────────────────────────────────────────────────────────────

/**
 * An arrow in one of the shot's sub-steps. Entering his catch zone it is
 * noted (he takes it, swats it or lets it through at the end of the tick,
 * by owner slot); one he let through hits his open mainspring (weak point
 * first) or snaps on bone. True when he stopped it.
 */
export const quickhandShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.quickhand;
  const power = state.level ? quickhandPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = quickhandPhase(state.level, g.phase);
  if (!def) return false;
  if (g.pending.some((p) => p.id === shot.id)) return false;
  const zone = quickhandZone(g, power);
  const inZone = (x - zone.x) ** 2 + (y - zone.y) ** 2 <= zone.r * zone.r;
  if (inZone && !g.seen.includes(shot.id)) {
    g.seen.push(shot.id);
    g.pending.push({ id: shot.id, owner: shot.owner });
    return false;
  }
  const snap = (why: string): boolean => {
    state.events.push(`quickhand-snap:${why}:${shot.owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const spring = quickhandMainspring(g, power);
  if ((x - spring.x) ** 2 + (y - spring.y) ** 2 <= spring.r * spring.r) {
    if (!quickhandExposed(g, def)) {
      return snap(g.clock < g.armourUntil ? 'armour' : 'closed');
    }
    const entry = g.through.find((t) => t.id === shot.id);
    springHit(state, g, def, power, shot, entry);
    return true;
  }
  if (!boxHas(quickhandBody(g, power), x, y)) return false;
  // Weak point first: flying on into the mainspring, it passes the body.
  if (aheadMiss(x, y, shot.vx, shot.vy, spring.x, spring.y) <= spring.r) {
    return false;
  }
  return snap('bone');
};

/** Who goes first among arrows entering on one tick: older echoes, you last. */
const slotOrder = (owner: number): number => (owner < 0 ? 1e6 : owner);

/** The actor that loosed an arrow (you: -1). */
const shooter = (state: SimulationState, owner: number): ActorState | null =>
  owner < 0 ? state.player : (state.ghosts[owner] ?? null);

/**
 * Daily 83: the remix's arrivals. A bow whose arrow he holds is swatted;
 * otherwise a free hand (left first) catches and holds; with both hands
 * holding, the arrow passes ('full').
 */
const resolveHandArrivals = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  hands: QuickhandHandsDef
): void => {
  const arrivals = [...g.pending].sort(
    (a, b) => slotOrder(a.owner) - slotOrder(b.owner)
  );
  g.pending = [];
  const remove = new Set<number>();
  for (const a of arrivals) {
    const shot = state.shots.find((s) => s.id === a.id);
    if (!shot) continue;
    const through = (why: QuickhandThrough['why']): void => {
      g.through.push({
        id: a.id,
        owner: a.owner,
        why,
        triple: false,
        tied: g.tangle !== null,
      });
      state.events.push(`quickhand-through:${why}:${a.owner}`);
    };
    if (!quickhandCanCatch(g, def)) {
      through('blind');
      continue;
    }
    if (g.held.some((h) => h.owner === a.owner)) {
      // He watches that bow: swatted aside, no hand spent.
      remove.add(a.id);
      state.events.push(`quickhand-swat:${a.owner}`);
      continue;
    }
    const side = ([-1, 1] as const).find(
      (s) => !g.held.some((h) => h.side === s)
    );
    if (side === undefined) {
      through('full');
      continue;
    }
    const by = shooter(state, a.owner);
    const hold = quickhandHasted(g, def) ? hands.hastedHold : hands.hold;
    g.held.push({
      shot: a.id,
      kind: shot.kind,
      owner: a.owner,
      side,
      pair: 0,
      at: g.clock,
      aim: by ? centre(by) : { x: shot.x, y: shot.y },
      throwAt: g.clock + hold,
    });
    remove.add(a.id);
    g.facing = side;
    state.events.push(`quickhand-catch:${a.owner}:${side}:0`);
  }
  if (remove.size > 0)
    state.shots = state.shots.filter((s) => !remove.has(s.id));
  const live = new Set(state.shots.map((s) => s.id));
  g.through = g.through.filter((t) => live.has(t.id));
  if (g.seen.length > MEMORY) g.seen = g.seen.slice(-MEMORY);
};

/** He takes this tick's arrivals: catches, swats, or lets them through. */
const resolveArrivals = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef
): void => {
  if (def.hands) {
    resolveHandArrivals(state, g, def, def.hands);
    return;
  }
  if (g.run && g.clock > g.run.until) g.run = null;
  const arrivals = [...g.pending].sort(
    (a, b) => slotOrder(a.owner) - slotOrder(b.owner)
  );
  g.pending = [];
  const remove = new Set<number>();
  for (const a of arrivals) {
    const shot = state.shots.find((s) => s.id === a.id);
    if (!shot) continue;
    const through = (why: QuickhandThrough['why']): void => {
      g.through.push({
        id: a.id,
        owner: a.owner,
        why,
        triple: (g.run?.caught ?? 0) >= 2,
        tied: g.tangle !== null,
      });
      state.events.push(`quickhand-through:${why}:${a.owner}`);
    };
    if (!quickhandCanCatch(g, def)) {
      through(tangleStopsAll(g, def) ? 'tangle' : 'blind');
      continue;
    }
    if (g.run && g.run.owners.includes(a.owner)) {
      // He watches that bow: swatted aside, no hand spent.
      remove.add(a.id);
      state.events.push(`quickhand-swat:${a.owner}`);
      continue;
    }
    const cap = quickhandCapacity(g, def);
    if (g.run && g.run.caught >= cap) {
      through('reset');
      continue;
    }
    // Caught.
    const side: -1 | 1 = shot.vx > 0 ? -1 : 1;
    const lowerFree = !(g.tangle && def.capacity > 1);
    const pair: 0 | 1 =
      def.capacity > 1 && (!lowerFree || (g.run?.caught ?? 0) > 0) ? 1 : 0;
    const by = shooter(state, a.owner);
    const aim = by ? centre(by) : { x: shot.x, y: shot.y };
    g.held.push({
      shot: a.id,
      kind: shot.kind,
      owner: a.owner,
      side,
      pair,
      at: g.clock,
      aim,
    });
    remove.add(a.id);
    const reset = quickhandReset(g, def);
    g.run = g.run
      ? {
          caught: g.run.caught + 1,
          owners: [...g.run.owners, a.owner],
          until: g.clock + reset,
        }
      : { caught: 1, owners: [a.owner], until: g.clock + reset };
    g.facing = side;
    state.events.push(`quickhand-catch:${a.owner}:${side}:${pair}`);
  }
  if (remove.size > 0)
    state.shots = state.shots.filter((s) => !remove.has(s.id));
  const live = new Set(state.shots.map((s) => s.id));
  g.through = g.through.filter((t) => live.has(t.id));
  if (g.seen.length > MEMORY) g.seen = g.seen.slice(-MEMORY);
};

/** Held arrows thrown back 36 ticks after their catch (a tangled claw holds). */
const stepThrows = (
  state: SimulationState,
  g: QuickhandState,
  power: ArrowCatchPower,
  def: QuickhandPhaseDef
): void => {
  const keep: QuickhandHeld[] = [];
  for (const h of g.held) {
    const tangled = g.tangle?.side === h.side && h.pair === 0;
    const throwAt = h.throwAt ?? h.at + power.throwback.holdTicks;
    // Daily 83: the aim follows its shooter until it locks.
    const lock = def.hands ? throwAt - def.hands.lockTicks : -1;
    if (!tangled && g.clock <= lock) {
      const by = shooter(state, h.owner);
      if (by) h.aim = centre(by);
    }
    if (tangled || g.clock < throwAt) {
      keep.push(h);
      continue;
    }
    const from = quickhandHand(g, power, h.side, h.pair);
    const dx = h.aim.x - from.x;
    const dy = h.aim.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    g.thrown.push({
      x: from.x,
      y: from.y,
      vx: (dx / d) * power.throwback.pxPerTick,
      vy: (dy / d) * power.throwback.pxPerTick,
      kind: h.kind,
      owner: h.owner,
      travelled: 0,
    });
    g.facing = h.side;
    state.events.push(`quickhand-throw:${h.owner}:${h.side}`);
  }
  const before = g.held.length;
  g.held = keep;
  if (keep.length !== before) {
    for (const side of [-1, 1] as const) {
      if (!cuffShows(g, side) && !(g.tangle && g.tangle.side === side)) {
        releaseCuff(state, side);
      }
    }
  }
};

/** Throwbacks fly: stone, crates and statues stop them; they kill and shoot. */
const stepThrown = (
  state: SimulationState,
  g: QuickhandState,
  power: ArrowCatchPower,
  ctx: QuickhandContext
): void => {
  const W = state.level.width ?? 960;
  const H = state.level.height ?? 540;
  const kept: QuickhandThrown[] = [];
  for (const t of g.thrown) {
    let live = true;
    for (let s = 0; s < 3 && live; s += 1) {
      const px = t.x;
      const py = t.y;
      t.x += t.vx / 3;
      t.y += t.vy / 3;
      t.travelled += power.throwback.pxPerTick / 3;
      if (t.x < -40 || t.x > W + 40 || t.y < -40 || t.y > H + 40) {
        live = false;
        break;
      }
      if (t.travelled > power.throwback.range) {
        live = false;
        break;
      }
      const host = ctx.solidPlatforms.find(
        (p) =>
          p.style !== 'ledge' &&
          t.x > p.x &&
          t.x < p.x + p.width &&
          t.y > p.y &&
          t.y < p.y + p.height
      );
      const crate = state.crates.find(
        (c) =>
          t.x > c.x && t.x < c.x + c.size && t.y > c.y && t.y < c.y + c.size
      );
      const statue = state.ghosts.find(
        (a) => stone(a) && boxHas(actorBox(a), t.x, t.y)
      );
      if (host || crate || statue) {
        live = false;
        if (host && t.kind === 'anchor') {
          // An Anchor Arrow bites stone as a 6 s ring (`anchorArrow.ts`).
          const fake: ShotState = {
            id: -1,
            owner: t.owner,
            kind: 'anchor',
            x: t.x,
            y: t.y,
            vx: t.vx,
            vy: t.vy,
            travelled: 0,
          };
          anchorPlatformHit(state, fake, px, py, ctx.solidPlatforms);
        }
        state.events.push(
          `quickhand-throw-snap:${Math.round(t.x)}:${Math.round(t.y)}`
        );
        break;
      }
      const p = state.player;
      if (p.alive && boxHas(actorBox(p), t.x, t.y)) {
        state.events.push('quickhand-throw-hit:-1');
        ctx.failRun('quickhand', 'Struck by your own arrow, thrown back');
        return;
      }
      for (let i = 0; i < state.ghosts.length; i += 1) {
        const gh = state.ghosts[i]!;
        if (!gh.alive || stone(gh) || !boxHas(actorBox(gh), t.x, t.y)) continue;
        ctx.endClone(gh, 'shot');
        if (!gh.alive) {
          state.events.push(`quickhand-throw-hit:${i}`);
          state.events.push(`clone-shot:${i}:throwback`);
        }
        live = false;
        break;
      }
    }
    if (live) kept.push(t);
  }
  g.thrown = kept;
};

// ── Lag Hex ───────────────────────────────────────────────────────────────

/** An echo the hex can mark: alive, clean, not carried, not hexed now. */
const hexable = (g: QuickhandState, a: ActorState, i: number): boolean =>
  a.alive &&
  a.strain === 'none' &&
  !a.hijack &&
  !g.hexes.some((h) => h.target === i);

const markHex = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower
): void => {
  const zone = quickhandZone(g, power);
  const range = power.lagHex.range;
  const dist = (a: ActorState): number => {
    const c = centre(a);
    return Math.hypot(c.x - zone.x, c.y - zone.y);
  };
  const near = state.ghosts
    .map((a, i) => ({ i, d: dist(a), ok: hexable(g, a, i) }))
    .filter((e) => e.ok && e.d <= range)
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, def.hexTargets ?? 1);
  for (const e of near) {
    g.hexes.push({
      target: e.i,
      at: g.clock,
      landAt: g.clock + power.lagHex.telegraph,
      until: g.clock + power.lagHex.telegraph + power.lagHex.ticks,
      live: false,
    });
    state.events.push(`quickhand-hex-mark:${e.i}`);
  }
  // You are the present: it shows where it would have marked you.
  const p = state.player;
  if (p.alive) {
    const d = dist(p);
    const room = near.length < (def.hexTargets ?? 1);
    const nearer = near.some((e) => d < e.d);
    if (d <= range && (room || nearer)) {
      state.events.push('quickhand-hex-preview:-1');
    }
  }
};

/** Marks land (or fizzle), and finished hexes end. */
const stepHexes = (state: SimulationState, g: QuickhandState): void => {
  g.hexes = g.hexes.filter((h) => {
    if (g.clock >= h.until) {
      if (h.live) state.events.push(`quickhand-hex-end:${h.target}`);
      return false;
    }
    if (!h.live && g.clock >= h.landAt) {
      const a = state.ghosts[h.target];
      if (!a || !a.alive || a.strain !== 'none' || a.hijack) {
        state.events.push(`quickhand-hex-fizzle:${h.target}`);
        return false;
      }
      h.live = true;
      state.events.push(`quickhand-hex:${h.target}`);
    }
    return true;
  });
};

/**
 * Echo `i`'s Lag Hex, at the start of its turn (`simulation.ts`): true
 * when it holds still this tick (every other tick of a live hex: its
 * whole turn waits, recording and all, like the Lagwarden's freeze).
 */
export const quickhandHexRests = (
  state: SimulationState,
  i: number
): boolean => {
  const g = state.quickhand;
  if (!g) return false;
  const rest = g.hexes.some(
    (h) =>
      h.live &&
      h.target === i &&
      g.clock > h.landAt &&
      g.clock < h.until &&
      (g.clock - h.landAt) % 2 === 1
  );
  g.hexRest[i] = rest;
  return rest;
};

/** Whether echo `i` is under a live Lag Hex (client, tests). */
export const quickhandHexed = (g: QuickhandState, i: number): boolean =>
  g.hexes.some((h) => h.live && h.target === i);

// ── Claw sweep ────────────────────────────────────────────────────────────

const sweepCentre = (g: QuickhandState, power: ArrowCatchPower): Point => ({
  x: g.x,
  y: g.y - power.body.h / 2,
});

const withinSweep = (
  g: QuickhandState,
  power: ArrowCatchPower,
  a: ActorState
): boolean => {
  if (!a.alive || stone(a)) return false;
  const c = centre(a);
  const s = sweepCentre(g, power);
  return Math.hypot(c.x - s.x, c.y - s.y) <= power.sweep.radius;
};

const stepSweep = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower,
  ctx: QuickhandContext
): void => {
  const able =
    acting(g) &&
    atHome(g) &&
    !g.dash &&
    !g.returning &&
    !quickhandDazed(g) &&
    g.clock >= g.reelUntil &&
    !tangleStopsAll(g, def);
  if (!able) {
    g.sweep = null;
    return;
  }
  const bodies = [state.player, ...state.ghosts];
  if (!g.sweep) {
    if (g.clock < g.sweepReady) return;
    if (!bodies.some((a) => withinSweep(g, power, a))) return;
    g.sweep = { at: g.clock, resolve: g.clock + power.sweep.telegraph };
    state.events.push('quickhand-sweep-raise');
    return;
  }
  if (g.clock < g.sweep.resolve) return;
  g.sweep = null;
  g.sweepReady = g.clock + power.sweep.cooldown;
  state.events.push('quickhand-sweep');
  state.ghosts.forEach((gh, i) => {
    if (!withinSweep(g, power, gh)) return;
    ctx.endClone(gh, 'shot');
    if (!gh.alive) state.events.push(`clone-shot:${i}:sweep`);
  });
  if (withinSweep(g, power, state.player)) {
    ctx.failRun('quickhand', 'Swept by the Regent’s claws');
  }
};

// ── Haste dash ────────────────────────────────────────────────────────────

/** What would stop his lunge between two feet x: the nearest stone. */
const dashBlocker = (
  state: SimulationState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower,
  ctx: QuickhandContext,
  from: number,
  to: number,
  floorY: number
): { x: number; what: string } | null => {
  const dir = to > from ? 1 : -1;
  const half = power.body.w / 2;
  const a = dashBox(Math.min(from, to), floorY, power);
  const swept: Box = {
    x: a.x,
    y: a.y,
    w: Math.abs(to - from) + power.body.w,
    h: a.h,
  };
  const start = dashBox(from, floorY, power);
  const boxes: Array<{ b: Box; what: string }> = [];
  for (const p of ctx.solidPlatforms) {
    if (p.style === 'ledge' || p.id === def.dais) continue;
    boxes.push({
      b: { x: p.x, y: p.y, w: p.width, h: p.height },
      what: p.id.startsWith('stall-') ? 'stall' : 'wall',
    });
  }
  for (const c of state.crates) {
    if (c.hung || !c.heavy) continue;
    boxes.push({ b: { x: c.x, y: c.y, w: c.size, h: c.size }, what: c.id });
  }
  state.ghosts.forEach((gh) => {
    if (gh.fate === 'petrified')
      boxes.push({ b: actorBox(gh), what: 'statue' });
  });
  let best: { x: number; what: string } | null = null;
  for (const { b, what } of boxes) {
    if (!overlaps(swept, b) || overlaps(start, b)) continue;
    // His front meets its near face.
    const stop = dir > 0 ? b.x - half : b.x + b.w + half;
    if (!best || (dir > 0 ? stop < best.x : stop > best.x)) {
      best = { x: stop, what };
    }
  }
  return best;
};

const startDash = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  to: number,
  back: boolean
): void => {
  const d = def.dash!;
  const lead = back ? d.backAt - d.backTelegraphAt : d.at - d.telegraphAt;
  g.dash = { at: g.clock, go: g.clock + lead, to, back };
  g.facing = to < g.x ? -1 : 1;
  state.events.push(`quickhand-dash-aim:${Math.round(to)}`);
};

/** The slam: dazed, what he holds falls, the phase's Break. */
const slam = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower,
  what: string
): void => {
  g.dash = null;
  g.slamAt = g.clock;
  g.dazedUntil = g.clock + power.dash.dazeTicks;
  g.armourUntil = Math.max(g.armourUntil, g.dazedUntil);
  g.run = null;
  dropHeld(state, g);
  cancelAttacks(state, g);
  state.events.push(`quickhand-slam:${what}:${Math.round(g.x)}`);
  // Daily 83: the slam only dazes; an arrow on him dazed is the Break.
  if (def.hands) return;
  if (def.breakHit === 'dash-slam' && takeBreak(state, g, def, 'slam', what)) {
    if (phaseDone(g, def)) phaseBreak(state, g);
  }
};

const stepDash = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower,
  ctx: QuickhandContext
): void => {
  const d = def.dash;
  if (!d) return;
  // Walking home after a slam (harmless).
  if (g.returning && !quickhandDazed(g)) {
    if (g.x !== g.home.x) {
      const step = Math.min(power.dash.returnPx, Math.abs(g.home.x - g.x));
      g.facing = g.home.x < g.x ? -1 : 1;
      g.x += g.facing * step;
    }
    if (g.x === g.home.x) {
      g.y = g.home.y;
      g.returning = false;
      state.events.push('quickhand-home');
    }
    return;
  }
  if (quickhandDazed(g)) return;
  const { c, k } = quickhandCycle(g, def);
  if (!g.dash && g.mode === 'act') {
    if (c === d.telegraphAt && atHome(g)) {
      startDash(state, g, def, k % 2 === 0 ? d.perches.w : d.perches.e, false);
    } else if (c === d.backTelegraphAt && !atHome(g)) {
      startDash(state, g, def, g.home.x, true);
    }
  }
  const dash = g.dash;
  if (!dash || g.clock < dash.go) return;
  if (g.clock === dash.go) {
    // A chain on him at haste speed breaks at once.
    if (g.tangle) endTangle(state, g, 'dash');
    snapCuffs(state);
    dropHeld(state, g);
    g.run = null;
    state.events.push(`quickhand-dash:${Math.round(dash.to)}`);
  }
  const from = g.x;
  const dir = dash.to > from ? 1 : -1;
  const to =
    Math.abs(dash.to - from) <= power.dash.pxPerTick
      ? dash.to
      : from + dir * power.dash.pxPerTick;
  const block = dashBlocker(state, def, power, ctx, from, to, d.floorY);
  const end = block ? block.x : to;
  g.y = d.floorY;
  g.x = end;
  g.facing = dir;
  // Whoever his lunge sweeps through: you die, an echo is shot.
  const lo = Math.min(from, end) - power.body.w / 2;
  const swept: Box = {
    x: lo,
    y: d.floorY - power.dash.h,
    w: Math.abs(end - from) + power.body.w,
    h: power.dash.h,
  };
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || stone(gh) || !overlaps(swept, actorBox(gh))) return;
    ctx.endClone(gh, 'shot');
    if (!gh.alive) {
      state.events.push(`quickhand-dash-hit:${i}`);
      state.events.push(`clone-shot:${i}:dash`);
    }
  });
  // The vent's node crystal under his lunge is crushed: the field dies.
  for (const id of d.tramples ?? []) {
    const f = (state.level.riftFields ?? []).find((r) => r.id === id);
    if (!f || g.trampled.includes(id)) continue;
    if (!boxHas(swept, f.nodeAt.x, f.nodeAt.y)) continue;
    g.trampled.push(id);
    state.events.push(`quickhand-trample:${id}`);
  }
  if (state.player.alive && overlaps(swept, actorBox(state.player))) {
    state.events.push('quickhand-dash-hit:-1');
    ctx.failRun('quickhand', 'Run down by the Regent’s haste dash');
    return;
  }
  if (block) {
    slam(state, g, def, power, block.what);
    g.returning = true;
    return;
  }
  if (g.x === dash.to) {
    g.dash = null;
    if (dash.back) g.y = g.home.y;
    state.events.push(`quickhand-perch:${Math.round(g.x)}`);
  }
};

// ── Tangle ────────────────────────────────────────────────────────────────

const stepTangle = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower
): void => {
  if (!g.tangle) {
    for (const side of [-1, 1] as const) {
      if (tethers(state, cuffId(side)).length === 0) continue;
      if (!cuffShows(g, side)) continue;
      g.tangle = {
        side,
        at: g.clock,
        until: g.clock + tetherTicks(state, power, def),
      };
      g.run = null;
      const owner = tethers(state, cuffId(side))[0]?.owner ?? -1;
      state.events.push(`quickhand-tangle:${side}:${owner}`);
      // Held fast, he can't hex or sweep (phases 1–2).
      if (tangleStopsAll(g, def)) cancelAttacks(state, g);
      return;
    }
    return;
  }
  const held = tethers(state, cuffId(g.tangle.side));
  if (held.length === 0) {
    endTangle(state, g, 'free');
    return;
  }
  if (g.clock >= g.tangle.until) {
    endTangle(state, g, 'snap');
    return;
  }
  if (g.tangle.until - g.clock <= RED_TICKS)
    for (const c of held) strainChain(c);
};

// ── His turn ──────────────────────────────────────────────────────────────

const stepSchedule = (
  state: SimulationState,
  g: QuickhandState,
  def: QuickhandPhaseDef,
  power: ArrowCatchPower
): void => {
  if (g.mode !== 'act') return;
  const { c } = quickhandCycle(g, def);
  if (def.winding && c === def.winding[0]) state.events.push('quickhand-wind');
  if (def.haste && c === def.haste[0]) state.events.push('quickhand-haste');
  if (def.overheat && c === def.overheat[0]) {
    state.events.push('quickhand-overheat');
  }
  if (c === def.hexAt) {
    // Dazed by a slam, or held fast by a tangle, he can't point.
    const blocked = quickhandDazed(g) || tangleStopsAll(g, def);
    if (!blocked) markHex(state, g, def, power);
  }
};

/**
 * The Quickhand Regent's turn, after every body, chain and arrow moved
 * this tick: he takes this tick's arrivals, throws what he has held long
 * enough, his throwbacks fly, cuffs are shaken or tangle, he hexes, dashes
 * and sweeps on his clock.
 */
export const stepQuickhand = (
  state: SimulationState,
  ctx: QuickhandContext
): void => {
  const g = state.quickhand;
  const power = quickhandPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = quickhandPhase(state.level, g.phase);
  if (!def) return;
  g.hexRest = g.hexRest.map(() => false);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.thrown = [];
    g.pending = [];
    g.clock += 1;
    return;
  }
  if (g.mode === 'opening' && g.clock >= power.openingTicks) {
    g.mode = 'act';
    state.events.push('quickhand-act');
  }
  resolveArrivals(state, g, def);
  stepThrown(state, g, power, ctx);
  if (state.status !== 'running') return;
  stepShake(state, g, power);
  stepTangle(state, g, def, power);
  stepThrows(state, g, power, def);
  stepHexes(state, g);
  stepSchedule(state, g, def, power);
  stepDash(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  stepSweep(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  if (g.run && g.clock > g.run.until) g.run = null;
  publish(state, g);
  if (g.mode === 'act') g.act += 1;
  g.clock += 1;
};

/** The toll gate opens once he is defeated (last phase). */
export const quickhandExitOpen = (g: QuickhandState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) and the boss bar ────────────────────

/** Daily 83: one phase's seals (4 unless remixed). */
const phaseSealTotal = (def: QuickhandPhaseDef): number => {
  const s = quickhandPhaseSeals(def);
  return s.ordinary + s.breaks;
};

/** Seals across the whole fight (4 a phase; daily 83: the remix's own). */
export const quickhandSealCount = (level: LevelDef): number =>
  (level.quickhand ?? []).reduce((n, def) => n + phaseSealTotal(def), 0);

/** The boss bar's pips (true = still standing). */
export const quickhandSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.quickhand;
  if (!g) return [];
  return (state.level.quickhand ?? []).flatMap((def, i) =>
    Array.from({ length: phaseSealTotal(def) }, (__, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= sealCount(g);
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const quickhandBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.quickhand;
  const def = g ? quickhandPhase(state.level, g.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The mainspring snaps')
      : say('vulnerable', 'The toll gate lifts · go!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.mode === 'opening') {
    // Daily 83: the remix shows two.
    return say('calm', `He flexes ${def.hands ? 'two' : 'four'} hands…`);
  }
  const need: string[] = [];
  const seals = quickhandPhaseSeals(def);
  if (g.ordinary < seals.ordinary) {
    need.push(
      def.hands
        ? 'fill both hands, then a third arrow'
        : def.capacity > 1
          ? 'three arrows at once'
          : 'two arrows at once'
    );
  }
  if (g.breaks < seals.breaks) {
    need.push(
      def.breakHit === 'tangle'
        ? 'tie the hand that holds'
        : def.breakHit === 'dash-slam'
          ? def.hands
            ? 'wall his dash, then hit him dazed'
            : 'wall his dash'
          : 'an untied triple volley'
    );
  }
  const list = need.join(' + ');
  if (quickhandDazed(g)) {
    return say(
      'vulnerable',
      `Slammed · dazed ${secs(g.dazedUntil - g.clock)}s`
    );
  }
  if (g.tangle) {
    return say(
      quickhandExposed(g, def) ? 'vulnerable' : 'windup',
      `Tangled · ${secs(g.tangle.until - g.clock)}s · ${list}`
    );
  }
  if (g.dash) return say('windup', `Haste dash! · ${list}`);
  if (g.sweep) return say('windup', 'Claws raised · get off the dais');
  if (g.hexes.some((h) => !h.live)) return say('windup', `Lag Hex · ${list}`);
  if (quickhandExposed(g, def)) {
    return say(
      'vulnerable',
      `${quickhandOverheated(g, def) ? 'Overheated' : 'Winding'} · ${list}`
    );
  }
  if (quickhandHasted(g, def)) return say('stop', `Hasted · ${list}`);
  return say('calm', list);
};

export type QuickhandWait = {
  until:
    | 'act'
    | 'exposed'
    | 'holding'
    | 'cuff-l'
    | 'cuff-r'
    | 'tangled'
    | 'free'
    | 'dazed'
    | 'home';
};

/** Whether a `waitForRegent` waypoint is done. */
export const quickhandWaitDone = (
  sim: SimulationState,
  w: QuickhandWait
): boolean => {
  const g = sim.quickhand;
  const def = g ? quickhandPhase(sim.level, g.phase) : null;
  if (!g || !def || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'act':
      return g.mode === 'act';
    case 'exposed':
      return quickhandExposed(g, def);
    case 'holding':
      return g.held.length > 0;
    case 'cuff-l':
      return cuffShows(g, -1);
    case 'cuff-r':
      return cuffShows(g, 1);
    case 'tangled':
      return g.tangle !== null;
    case 'free':
      // Daily 83: both hands empty.
      return (
        (def.hands ? g.held.length === 0 : g.run === null) &&
        quickhandCanCatch(g, def)
      );
    case 'dazed':
      return quickhandDazed(g);
    case 'home':
      return atHome(g) && !g.dash;
  }
};
