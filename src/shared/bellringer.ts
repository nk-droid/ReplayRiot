import { INPUT_LEFT, INPUT_RIGHT, type InputBitmask } from './api';
import type { ReversalPower } from './bosses';
import {
  shackleChains,
  snapChain,
  strainChain,
  type ShacklePoint,
} from './chain';
import type {
  CrateDef,
  LevelDef,
  PlatformDef,
  Point,
  QuiverDef,
} from './levels';
import type {
  ActorState,
  CloneFate,
  CrateState,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 102 · The Bellringer of Reversal (the Bell Sanctum's finale, Region 5).
 * Spec: plans/campaign/bosses/bellringer-of-reversal.md, stages/stage_102.md.
 *
 * He stands still and rings the cracked bell on his back on a fixed clock:
 * an unavoidable **peal** at 120, then a **ring** every `cycle` ticks from
 * `firstRing`. Each ring telegraphs 90 ticks (wind-up, then charged), and
 * while it does, the bell's **crown loop** and **clapper ring** are brass
 * shackle points. Both tied (two chains) when the mallet lands: a **Hush**,
 * a dead clunk. He staggers 90, the **crack** is gold for the 180-tick damage
 * window and the two chains hold 120 before they snap. Otherwise the bell
 * rings: a lone tie strains red and snaps by over-tension, and the ring
 * applies the next **reversal** of the phase's cyclic `order`:
 *
 * - **Turnabout**: Left and Right swap for every body that plays inputs (you
 *   and your echoes alike: you record what replays) until the next Turnabout.
 * - **Upfall**: loose crates fall up, to the nearest stone underside or the
 *   world's top, until the next Upfall. A crate tied by a chain rises only
 *   until that chain is taut.
 * - **Counterlever**: every lever flips.
 * - **Unring**: echoes within `unringRadius` fracture to Loop (no purify).
 *
 * Every other ring also purifies echoes within `purifyRadius` (his bell is
 * still a bell). Seals: the Hush (chain), Stun/Resonance arrows in the crack
 * inside the window (weak point first; bronze and robes clang everything
 * else), and in P3 the **great weight**: a hemp lashing at its cleat cut by
 * an arrow drops it onto the hushed bell (two seals).
 *
 * His **Mallet Sweep** is the only lethal attack: a body whose centre stays
 * in front of him (`mallet.reach`) when no ring is winding up and he isn't
 * staggered gets a `mallet.telegraph` warning, then the sweep kills whoever
 * is still there (you fail; an echo is shot). Bodies alike.
 *
 * Every rule reads the phase clock and positions, deterministically.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
/** The engine's gravity and fall cap (`simulation.ts`), copied: no import cycle. */
const GRAVITY = 1150;
const MAX_FALL_SPEED = 640;
const DT = 1 / 60;
/** An arrow this close to the hemp lashing cuts it (the engine's rope rule). */
const HEMP_HALF = 5;

type Box = { x: number; y: number; w: number; h: number };

export type Reversal = 'turnabout' | 'upfall' | 'counterlever' | 'unring';

/** What breaks a seal: the Hush, a crack Stun, a crack Resonance, the weight. */
export type BellringerSeal = 'hush' | 'stun' | 'resonance' | 'weight';

/** P3: the tower's great counterweight, hanging over his bell. */
export type BellringerWeightDef = {
  /** Its box at rest (top-left). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The iron chain runs from its top centre over these wheels (drawn). */
  pulleys: Point[];
  /** Where the hemp lashing ties it off; the last `hempPx` before it is hemp. */
  cleat: Point;
  hempPx: number;
};

/** One phase of the fight (one segment of the chamber). */
export type BellringerPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** In order; the last is the Phase Break (`weight` breaks two at once). */
  seals: BellringerSeal[];
  /** Reversals, cyclic: [0] at the peal, then one per ring. */
  order: Reversal[];
  /** The first ring after the peal, then one every `cycle`. */
  firstRing: number;
  cycle: number;
  weight?: BellringerWeightDef;
  /** Pieces (platforms, plates, crates, posts, rings) only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
  /**
   * Daily 80 (rehearsal): where this phase's levers start, by id (their
   * authored `state` otherwise). The peal board's "LV at phase start".
   */
  levers?: Record<string, 'right' | 'left'>;
  /**
   * Daily 80 (rehearsal): the rosette shutter, a platform id. The crack
   * takes only arrows that flew through that platform's box (so only while
   * it is retracted); any other arrow clangs off it (`rosette`).
   */
  rosette?: string;
  /**
   * Daily 80 (rehearsal): the peal board on the tower wall (drawn): every
   * phase's row of reversals, this phase's lit with the next ring marked.
   */
  pealBoard?: { x: number; y: number; w: number; h: number };
};

export type WeightPhase = 'hung' | 'falling' | 'resting' | 'spent';

export type BellringerWeight = {
  phase: WeightPhase;
  x: number;
  y: number;
  vy: number;
  /** Clock of the cut / the landing. */
  cutAt: number;
  landedAt: number;
};

export type BellringerState = {
  phase: number;
  clock: number;
  /** The world toggles (part of the snapshot: replays rebuild them). */
  turnabout: boolean;
  upfall: boolean;
  /** Index of the next ring (0 = the peal). */
  nextRing: number;
  /** The last ring: when, which reversal, whether it was hushed. */
  lastRingAt: number;
  lastReversal: Reversal | null;
  lastHushed: boolean;
  /** Hush: chains hold until, stagger until, the crack's window until. */
  holdUntil: number;
  staggerUntil: number;
  windowUntil: number;
  rimUntil: number;
  windowHits: number;
  /** Chains strained by an unhushed ring (lone ties), by chain id. */
  straining: number[];
  /** Mallet Sweep: telegraph start (-1 none). */
  sweepAt: number;
  sealsBroken: number;
  hitAt: number;
  weight: BellringerWeight | null;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 80: arrows (shot ids) that flew through the rosette shutter. */
  rosetteShots?: number[];
};

/** The run's hooks for his turn. */
export type BellringerContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Strain) => void;
  purify: (idx: number) => void;
};

/** The two shackle points' ids. */
export const BELL_CROWN = 'bellringer-crown';
export const BELL_CLAPPER = 'bellringer-clapper';

export const REVERSAL_NAMES: Record<Reversal, string> = {
  turnabout: 'Turnabout',
  upfall: 'Upfall',
  counterlever: 'Counterlever',
  unring: 'Unring',
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's reversal power, if the Bellringer runs it. */
export const bellringerPower = (level: LevelDef): ReversalPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'reversal' && level.bellringer?.length ? p : null;
};

export const bellringerPhase = (
  level: LevelDef,
  phase: number
): BellringerPhaseDef | null => level.bellringer?.[phase] ?? null;

export const isFinalBellringerPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.bellringer?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * plates, crates, posts and rings (plus what belongs to no layer), and the
 * phase's quiver. Other chambers come back unchanged.
 */
export const bellringerPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.bellringer;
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
  // Daily 80: the phase's own lever start states.
  const starts = phases[segment]?.levers;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    switches: level.switches.filter(keep),
    crates: level.crates.filter(keep),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
    ...(starts && level.levers
      ? {
          levers: level.levers.map((lv) => ({
            ...lv,
            state: starts[lv.id] ?? lv.state,
          })),
        }
      : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createBellringerState = (
  level: LevelDef,
  segment: number
): BellringerState | null => {
  const def = bellringerPhase(level, segment);
  const power = bellringerPower(level);
  if (!def || !power) return null;
  const w = def.weight;
  return {
    phase: segment,
    clock: 0,
    turnabout: false,
    upfall: false,
    nextRing: 0,
    lastRingAt: -1000,
    lastReversal: null,
    lastHushed: false,
    holdUntil: -1,
    staggerUntil: -1,
    windowUntil: -1,
    rimUntil: -1,
    windowHits: 0,
    straining: [],
    sweepAt: -1,
    sealsBroken: 0,
    hitAt: -1000,
    weight: w
      ? { phase: 'hung', x: w.x, y: w.y, vy: 0, cutAt: -1, landedAt: -1 }
      : null,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    ...(def.rosette ? { rosetteShots: [] } : {}),
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

/** His feet (he never moves). */
export const bellringerFeet = (level: LevelDef): Point => ({
  x: level.boss?.x ?? 0,
  y: level.boss?.y ?? 0,
});

const at = (level: LevelDef, o: { dx: number; dy: number }): Point => {
  const f = bellringerFeet(level);
  return { x: f.x + o.dx, y: f.y + o.dy };
};

const boxAt = (
  level: LevelDef,
  o: { dx: number; dy: number; w: number; h: number }
): Box => {
  const f = bellringerFeet(level);
  return { x: f.x + o.dx, y: f.y + o.dy, w: o.w, h: o.h };
};

export const bellCrownPoint = (level: LevelDef, p: ReversalPower): Point =>
  at(level, p.crown);
export const bellClapperPoint = (level: LevelDef, p: ReversalPower): Point =>
  at(level, p.clapper);
export const bellCrackPoint = (level: LevelDef, p: ReversalPower): Point =>
  at(level, p.crack);
/** Where his rings purify (and Unring fractures) from: the bell's middle. */
export const bellRingCentre = (level: LevelDef, p: ReversalPower): Point =>
  at(level, p.ringCentre);
export const bellringerBody = (level: LevelDef, p: ReversalPower): Box =>
  boxAt(level, p.body);
export const bellringerBell = (level: LevelDef, p: ReversalPower): Box =>
  boxAt(level, p.bell);

const inBox = (x: number, y: number, b: Box): boolean =>
  x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

/** Every body: you (owner -1), then each echo (owner i). */
const bodies = (state: SimulationState): Array<[ActorState, number]> => [
  [state.player, -1],
  ...state.ghosts.map((g, i): [ActorState, number] => [g, i]),
];

const nearSegment = (
  x: number,
  y: number,
  a: Point,
  b: Point,
  r: number
): boolean => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  let f = len2 > 0 ? ((x - a.x) * vx + (y - a.y) * vy) / len2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - x;
  const dy = a.y + vy * f - y;
  return dx * dx + dy * dy <= r * r;
};

/** Whether the ray from (x, y) along (vx, vy) passes within r of c, ahead. */
const rayMeetsCircle = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  c: Point,
  r: number
): boolean => {
  const len2 = vx * vx + vy * vy;
  if (len2 <= 0) return false;
  const f = ((c.x - x) * vx + (c.y - y) * vy) / len2;
  if (f < 0) return false;
  const dx = x + vx * f - c.x;
  const dy = y + vy * f - c.y;
  return dx * dx + dy * dy <= r * r;
};

/** The great weight's chain: its top centre, over the wheels, to the cleat. */
export const weightRope = (
  def: BellringerWeightDef,
  w: { x: number; y: number }
): Point[] => [{ x: w.x + def.w / 2, y: w.y }, ...def.pulleys, def.cleat];

/** The hemp lashing: the last `hempPx` of the rope before the cleat. */
export const weightHemp = (def: BellringerWeightDef): [Point, Point] => {
  const prev = def.pulleys[def.pulleys.length - 1] ?? {
    x: def.x + def.w / 2,
    y: def.y,
  };
  const dx = prev.x - def.cleat.x;
  const dy = prev.y - def.cleat.y;
  const len = Math.hypot(dx, dy) || 1;
  const f = Math.min(1, def.hempPx / len);
  return [{ x: def.cleat.x + dx * f, y: def.cleat.y + dy * f }, def.cleat];
};

// ── The ring clock ────────────────────────────────────────────────────────

/** Tick of ring k (0 = the peal). */
export const ringTick = (
  def: BellringerPhaseDef,
  power: ReversalPower,
  k: number
): number => (k === 0 ? power.peal : def.firstRing + (k - 1) * def.cycle);

/** Its telegraph: the peal's, or a ring's 90-tick wind-up. */
export const ringTelegraph = (power: ReversalPower, k: number): number =>
  k === 0 ? power.pealTelegraph : power.windup;

/** The reversal ring k applies (unhushed). */
export const ringReversal = (def: BellringerPhaseDef, k: number): Reversal =>
  def.order[k % def.order.length] ?? 'turnabout';

/** Ticks to the next strike, and the telegraph's start. */
export const nextRingInfo = (
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower
): { k: number; at: number; from: number; reversal: Reversal } => {
  const k = g.nextRing;
  const tick = ringTick(def, power, k);
  return {
    k,
    at: tick,
    from: tick - ringTelegraph(power, k),
    reversal: ringReversal(def, k),
  };
};

/** A ring (not the peal) is winding up: the shackle points are offered. */
export const bellringerWindup = (
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower
): boolean => {
  if (g.broken || g.defeated) return false;
  const n = nextRingInfo(g, def, power);
  return n.k > 0 && g.clock >= n.from && g.clock < n.at;
};

/** The peal or a ring is telegraphing (the bell glows). */
export const bellringerTelling = (
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower
): boolean => {
  if (g.broken || g.defeated) return false;
  const n = nextRingInfo(g, def, power);
  return g.clock >= n.from && g.clock < n.at;
};

export const bellringerStaggered = (g: BellringerState): boolean =>
  g.clock < g.staggerUntil;

export const bellringerInWindow = (g: BellringerState): boolean =>
  g.clock < g.windowUntil;

export const bellringerRimmed = (g: BellringerState): boolean =>
  !bellringerInWindow(g) && g.clock < g.rimUntil;

/** The next seal to break, or null once the phase is broken. */
export const bellringerNextSeal = (
  g: BellringerState,
  def: BellringerPhaseDef
): BellringerSeal | null => def.seals[g.sealsBroken] ?? null;

/** The crack takes an arrow now (gold): a Hush window with an arrow seal next. */
export const bellringerCrackOpen = (state: SimulationState): boolean => {
  const g = state.bellringer;
  const power = bellringerPower(state.level);
  const def = g ? bellringerPhase(state.level, g.phase) : null;
  if (!g || !power || !def || g.broken || g.defeated) return false;
  const next = bellringerNextSeal(g, def);
  return (
    bellringerInWindow(g) &&
    (next === 'stun' || next === 'resonance') &&
    g.windowHits < power.windowCap
  );
};

/** The bell is hushed (the window after a Hush): the weight's mark. */
export const bellringerHushed = (g: BellringerState): boolean =>
  g.lastHushed && bellringerInWindow(g);

// ── Reversals ─────────────────────────────────────────────────────────────

const swapLeftRight = (input: InputBitmask): InputBitmask => {
  const left = (input & INPUT_LEFT) !== 0;
  const right = (input & INPUT_RIGHT) !== 0;
  let out = input & ~(INPUT_LEFT | INPUT_RIGHT);
  if (left) out |= INPUT_RIGHT;
  if (right) out |= INPUT_LEFT;
  return out;
};

/**
 * Turnabout: the input a body plays this tick. Left and Right swap for you
 * and for every echo replaying its inputs (a Loop or Mirror echo too); a
 * feral or a hijacked puppet isn't playing inputs, so it isn't turned.
 */
export const bellringerInput = (
  state: SimulationState,
  actor: ActorState,
  input: InputBitmask
): InputBitmask => {
  const g = state.bellringer;
  if (!g?.turnabout || actor.strain === 'feral' || actor.hijack) return input;
  return swapLeftRight(input);
};

/**
 * Scripted solutions (`presets.ts`): a waypoint's Left/Right means the way
 * you want to go; under Turnabout the key that gets you there is the other.
 */
export const bellringerKeys = (
  state: SimulationState,
  input: InputBitmask
): InputBitmask => (state.bellringer?.turnabout ? swapLeftRight(input) : input);

/** The highest a crate may rise while its tied chains stay within length. */
const tiedCeiling = (state: SimulationState, crate: CrateState): number => {
  let top = -Infinity;
  for (const c of state.chain?.chains ?? []) {
    if (c.phase !== 'tied' || !c.tie || c.target?.kind !== 'crate') continue;
    if (c.target.id !== crate.id) continue;
    const bx = crate.x + c.target.ox;
    const dx = bx - c.tie.x;
    const reach = Math.sqrt(Math.max(0, c.length * c.length - dx * dx));
    // The bite may sit no higher than tie.y - reach.
    top = Math.max(top, c.tie.y - reach - c.target.oy);
  }
  return top;
};

/**
 * Upfall: one crate's turn under reversed gravity (instead of the engine's
 * fall). It accelerates up, stops under stone (it rises through one-way
 * ledges, as a sprung crate does) or at the world's top, and a chain tied on
 * it lets it rise only until it goes taut.
 */
export const stepUpfallCrate = (
  state: SimulationState,
  crate: CrateState,
  platforms: readonly PlatformDef[]
): void => {
  const prevTop = crate.y;
  crate.vy = Math.max(crate.vy - GRAVITY * DT, -MAX_FALL_SPEED);
  crate.y += crate.vy * DT;
  for (const plat of platforms) {
    if (plat.style === 'ledge') continue;
    const overX =
      crate.x + crate.size > plat.x && crate.x < plat.x + plat.width;
    if (!overX) continue;
    const underside = plat.y + plat.height;
    if (prevTop >= underside && crate.y < underside) {
      crate.y = underside;
      crate.vy = 0;
    }
  }
  if (crate.y < 0) {
    crate.y = 0;
    crate.vy = 0;
  }
  const ceiling = tiedCeiling(state, crate);
  if (crate.y < ceiling) {
    crate.y = Math.min(prevTop, ceiling);
    crate.vy = 0;
  }
};

/** Counterlever: every lever flips (and publishes its circuit next tick). */
const counterlever = (state: SimulationState): void => {
  for (const lv of state.level.levers ?? []) {
    const st = state.levers[lv.id];
    if (!st) continue;
    st.state = st.state === 'right' ? 'left' : 'right';
    state.events.push(`lever-flipped:${lv.id}:${st.state}`);
  }
};

/** Echoes (live, clean or corrupted) whose centre is within r of c. */
const echoesWithin = (state: SimulationState, c: Point, r: number): number[] =>
  state.ghosts.flatMap((gh, i) => {
    if (!gh.alive) return [];
    const p = centre(gh);
    return (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= r * r ? [i] : [];
  });

const applyReversal = (
  state: SimulationState,
  g: BellringerState,
  power: ReversalPower,
  r: Reversal,
  ctx: BellringerContext
): void => {
  const c = bellRingCentre(state.level, power);
  switch (r) {
    case 'turnabout':
      g.turnabout = !g.turnabout;
      state.events.push(`reversal:turnabout:${g.turnabout ? 'on' : 'off'}`);
      break;
    case 'upfall':
      g.upfall = !g.upfall;
      for (const cr of state.crates) cr.vy = 0;
      state.events.push(`reversal:upfall:${g.upfall ? 'on' : 'off'}`);
      break;
    case 'counterlever':
      state.events.push('reversal:counterlever');
      counterlever(state);
      break;
    case 'unring':
      state.events.push('reversal:unring');
      for (const i of echoesWithin(state, c, power.unringRadius)) {
        ctx.fracture(i, 'loop');
      }
      return;
  }
  // His bell is still a bell: it purifies what's near.
  for (const i of echoesWithin(state, c, power.purifyRadius)) ctx.purify(i);
};

// ── Seals ─────────────────────────────────────────────────────────────────

/** The shot hook's context: an arrow's seal never kills or corrupts. */
const NO_CTX: BellringerContext = {
  endClone: () => undefined,
  failRun: () => undefined,
  fracture: () => undefined,
  purify: () => undefined,
};

/** All three reversals snap back (levers to their authored states). */
const restoreWorld = (state: SimulationState, g: BellringerState): void => {
  g.turnabout = false;
  g.upfall = false;
  for (const lv of state.level.levers ?? []) {
    const st = state.levers[lv.id];
    if (st && st.state !== lv.state) {
      st.state = lv.state;
      state.events.push(`lever-flipped:${lv.id}:${st.state}`);
    }
  }
};

const phaseBreak = (
  state: SimulationState,
  g: BellringerState,
  ctx: BellringerContext
): void => {
  // The bell rings clean once: every echo in the tower is purified.
  state.ghosts.forEach((gh, i) => {
    if (gh.alive && gh.strain !== 'none') ctx.purify(i);
  });
  if (!isFinalBellringerPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  restoreWorld(state, g);
  state.events.push('bellringer-defeated');
};

const breakSeal = (
  state: SimulationState,
  g: BellringerState,
  def: BellringerPhaseDef,
  kind: BellringerSeal,
  owner: number,
  ctx: BellringerContext
): boolean => {
  if (bellringerNextSeal(g, def) !== kind) return false;
  g.sealsBroken += 1;
  g.hitAt = g.clock;
  state.events.push(`bellringer-seal:${kind}:${owner}:${g.sealsBroken}`);
  if (g.sealsBroken >= def.seals.length) phaseBreak(state, g, ctx);
  return true;
};

// ── His turn ──────────────────────────────────────────────────────────────

const pointChains = (state: SimulationState) => [
  ...shackleChains(state, BELL_CROWN),
  ...shackleChains(state, BELL_CLAPPER),
];

const tiedAt = (state: SimulationState, id: string): boolean =>
  shackleChains(state, id).some((c) => c.phase === 'tied');

/** The mallet lands on the bell: a Hush, or a ring and its reversal. */
const strike = (
  state: SimulationState,
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower,
  ctx: BellringerContext
): void => {
  const k = g.nextRing;
  const reversal = ringReversal(def, k);
  g.nextRing += 1;
  g.lastRingAt = g.clock;
  g.lastReversal = reversal;
  if (k > 0 && tiedAt(state, BELL_CROWN) && tiedAt(state, BELL_CLAPPER)) {
    g.lastHushed = true;
    g.holdUntil = g.clock + power.holdTicks;
    g.staggerUntil = g.clock + power.staggerTicks;
    g.windowUntil = g.clock + power.damageWindowTicks;
    g.rimUntil = g.windowUntil + power.staggerCooldownTicks;
    g.windowHits = 0;
    g.sweepAt = -1;
    state.events.push(`bellringer-hush:${reversal}`);
    breakSeal(state, g, def, 'hush', -1, ctx);
    return;
  }
  g.lastHushed = false;
  state.events.push(`bellringer-ring:${k}:${reversal}`);
  // The bell swings against a lone tie (it strains red, then snaps); a
  // chain only held there is torn away.
  for (const c of pointChains(state)) {
    if (c.phase === 'tied') {
      if (!g.straining.includes(c.id)) g.straining.push(c.id);
      state.events.push(`bellringer-lone:${c.owner}`);
    } else {
      state.events.push(`bellringer-tore:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  applyReversal(state, g, power, reversal, ctx);
};

/** The lone ties strain until they snap; a Hush's chains snap at its end. */
const stepChainsOnBell = (state: SimulationState, g: BellringerState): void => {
  const live = new Set(pointChains(state).map((c) => c.id));
  g.straining = g.straining.filter((id) => live.has(id));
  for (const c of pointChains(state)) {
    if (g.straining.includes(c.id)) strainChain(c);
  }
  if (g.holdUntil >= 0 && g.clock >= g.holdUntil) {
    g.holdUntil = -1;
    for (const c of pointChains(state)) {
      state.events.push(`bellringer-hush-snap:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
};

/** The crown loop and clapper ring: offered in a wind-up, held after. */
const publish = (
  state: SimulationState,
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower
): void => {
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  const offered = bellringerWindup(g, def, power);
  const points: ShacklePoint[] = [];
  const add = (id: string, p: Point): void => {
    if (offered || shackleChains(state, id).length > 0) {
      points.push({ id, x: p.x, y: p.y, hookable: offered });
    }
  };
  add(BELL_CROWN, bellCrownPoint(state.level, power));
  add(BELL_CLAPPER, bellClapperPoint(state.level, power));
  state.shackles = points;
};

/** The zone his mallet sweeps (in front of him: he faces east). */
export const malletZone = (level: LevelDef, power: ReversalPower): Box => {
  const f = bellringerFeet(level);
  return {
    x: f.x,
    y: f.y - power.mallet.height,
    w: power.mallet.reach,
    h: power.mallet.height + 40,
  };
};

const inMalletZone = (zone: Box, a: ActorState): boolean => {
  const p = centre(a);
  return (
    a.alive &&
    p.x >= zone.x &&
    p.x <= zone.x + zone.w &&
    p.y >= zone.y &&
    p.y <= zone.y + zone.h
  );
};

/** Mallet Sweep: warn whoever loiters in front of him, then sweep. */
const stepMallet = (
  state: SimulationState,
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower,
  ctx: BellringerContext
): void => {
  const m = power.mallet;
  const zone = malletZone(state.level, power);
  const busy = bellringerTelling(g, def, power) || bellringerStaggered(g);
  if (g.sweepAt >= 0) {
    const t = g.clock - g.sweepAt;
    // A ring's wind-up (or a Hush) takes the mallet back first.
    if (busy && t < m.telegraph) {
      g.sweepAt = -1;
      state.events.push('bellringer-sweep-cancel');
      return;
    }
    if (t === m.telegraph) {
      state.events.push('bellringer-sweep');
      state.ghosts.forEach((gh, i) => {
        if (!inMalletZone(zone, gh)) return;
        ctx.endClone(gh, 'shot');
        if (!gh.alive) state.events.push(`clone-shot:${i}:bellringer`);
      });
      if (inMalletZone(zone, state.player)) {
        ctx.failRun('bellringer', 'Swept by his mallet!');
      }
    }
    if (t >= m.telegraph + m.recover) g.sweepAt = -1;
    return;
  }
  if (busy) return;
  if (bodies(state).some(([a]) => inMalletZone(zone, a))) {
    g.sweepAt = g.clock;
    state.events.push('bellringer-sweep-windup');
  }
};

/** P3: the great weight falls, crushes whoever is under it, hits the bell. */
const stepWeight = (
  state: SimulationState,
  g: BellringerState,
  def: BellringerPhaseDef,
  power: ReversalPower,
  ctx: BellringerContext
): void => {
  const w = g.weight;
  const wd = def.weight;
  if (!w || !wd || w.phase !== 'falling') return;
  w.vy = Math.min(w.vy + power.weightFall.accel, power.weightFall.maxSpeed);
  w.y += w.vy;
  const box: Box = { x: w.x, y: w.y, w: wd.w, h: wd.h };
  const bell = bellringerBell(state.level, power);
  const feet = bellringerFeet(state.level);
  const overBell = box.x < bell.x + bell.w && box.x + box.w > bell.x;
  if (overBell && box.y + box.h >= bell.y && !g.defeated) {
    if (bellringerHushed(g)) {
      w.y = bell.y - wd.h;
      w.phase = 'resting';
      w.landedAt = g.clock;
      state.events.push('bellringer-weight-smash');
      breakSeal(state, g, def, 'weight', -1, ctx);
      breakSeal(state, g, def, 'weight', -1, ctx);
      return;
    }
    if (w.cutAt >= 0 && w.landedAt < 0) {
      // A ringing bell throws it off: it falls on to the floor, spent.
      w.landedAt = g.clock;
      state.events.push('bellringer-weight-wasted');
    }
  }
  if (box.y + box.h >= feet.y) {
    w.y = feet.y - wd.h;
    w.phase = 'spent';
    state.events.push('bellringer-weight-floor');
  }
  const crush: Box = { x: w.x, y: w.y, w: wd.w, h: wd.h };
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || !boxesOverlap(crush, actorBox(gh))) return;
    ctx.endClone(gh, 'shot');
    if (!gh.alive) state.events.push(`clone-shot:${i}:bellringer`);
  });
  if (state.player.alive && boxesOverlap(crush, actorBox(state.player))) {
    ctx.failRun('bellringer', 'Crushed by the great weight!');
  }
};

/**
 * The Bellringer's turn, after every body, chain and arrow moved this tick:
 * the weight, the ring clock (strike: Hush or ring + reversal), the chains
 * on his bell, his mallet, and the shackle points for the chain. Arrows hit
 * him in `bellringerShotHit`.
 */
export const stepBellringer = (
  state: SimulationState,
  ctx: BellringerContext
): void => {
  const g = state.bellringer;
  const power = bellringerPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = bellringerPhase(state.level, g.phase);
  if (!def) return;
  // Daily 80: forget rosette arrows that have landed.
  if (g.rosetteShots?.length) {
    g.rosetteShots = g.rosetteShots.filter((id) =>
      state.shots.some((s) => s.id === id)
    );
  }
  if (g.broken || g.defeated) {
    publish(state, g, def, power);
    g.clock += 1;
    return;
  }
  stepWeight(state, g, def, power, ctx);
  if (state.status !== 'running' || g.defeated) {
    publish(state, g, def, power);
    g.clock += 1;
    return;
  }
  if (g.clock === ringTick(def, power, g.nextRing)) {
    strike(state, g, def, power, ctx);
    if (state.status !== 'running') return;
  }
  stepChainsOnBell(state, g);
  stepMallet(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  publish(state, g, def, power);
  g.clock += 1;
};

/**
 * An arrow (any owner) in one of the shot's sub-steps: the hemp lashing (it
 * cuts and flies on), the crack (weak point first), then the bell's bronze
 * and his robes (they clang it off). True when he stopped it.
 */
export const bellringerShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.bellringer;
  const power = state.level ? bellringerPower(state.level) : null;
  if (!g || !power || g.broken) return false;
  const def = bellringerPhase(state.level, g.phase);
  if (!def) return false;
  const owner = shot.owner;
  // Daily 80: an arrow in the rosette shutter's box flew through it.
  const rs = def.rosette
    ? state.level.platforms.find((p) => p.id === def.rosette)
    : undefined;
  const through = g.rosetteShots;
  if (rs && through && !through.includes(shot.id)) {
    if (inBox(x, y, { x: rs.x, y: rs.y, w: rs.width, h: rs.height })) {
      through.push(shot.id);
    }
  }
  const w = g.weight;
  if (w && def.weight && w.phase === 'hung') {
    const [a, b] = weightHemp(def.weight);
    if (nearSegment(x, y, a, b, HEMP_HALF)) {
      w.phase = 'falling';
      w.cutAt = g.clock;
      state.events.push(`bellringer-rope-cut:${owner}`);
    }
  }
  if (g.defeated) return false;
  const clang = (why: string): boolean => {
    state.events.push(`bellringer-clang:${why}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const crack = bellCrackPoint(state.level, power);
  const r = power.crack.r;
  const open = bellringerCrackOpen(state);
  if ((x - crack.x) ** 2 + (y - crack.y) ** 2 <= r * r) {
    if (!open) return clang(bellringerRimmed(g) ? 'rim' : 'shut');
    // Daily 80: only an arrow through the rosette reaches the crack.
    if (rs && !through?.includes(shot.id)) return clang('rosette');
    const next = bellringerNextSeal(g, def);
    if (shot.kind !== next) return clang('kind');
    g.windowHits += 1;
    state.events.push(`bellringer-crack:${owner}:${shot.kind}`);
    // A Phase Break here ends the segment at once: nothing left to purify.
    breakSeal(state, g, def, next, owner, NO_CTX);
    return true;
  }
  // Weak point first: an arrow whose path still crosses the crack flies on.
  if (open && rayMeetsCircle(x, y, shot.vx, shot.vy, crack, r)) return false;
  if (
    inBox(x, y, bellringerBell(state.level, power)) ||
    inBox(x, y, bellringerBody(state.level, power))
  ) {
    return clang('bronze');
  }
  return false;
};

/** The exit portal opens once he is defeated (last phase). */
export const bellringerExitOpen = (g: BellringerState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type BellringerWait = {
  until: 'windup' | 'hush' | 'exposed' | 'idle' | 'defeated';
};

/** Whether a `waitForBellringer` waypoint is done. */
export const bellringerWaitDone = (
  sim: SimulationState,
  w: BellringerWait
): boolean => {
  const g = sim.bellringer;
  const power = bellringerPower(sim.level);
  const def = g ? bellringerPhase(sim.level, g.phase) : null;
  if (!g || !power || !def || g.broken) return true;
  switch (w.until) {
    case 'windup':
      return bellringerWindup(g, def, power);
    case 'hush':
      return bellringerHushed(g);
    case 'exposed':
      return bellringerCrackOpen(sim);
    case 'idle':
      return !bellringerTelling(g, def, power) && g.sweepAt < 0;
    case 'defeated':
      return g.defeated;
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const bellringerSealCount = (level: LevelDef): number =>
  (level.bellringer ?? []).reduce((n, p) => n + p.seals.length, 0);

/** The boss bar's pips (true = still standing). */
export const bellringerSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.bellringer;
  if (!g) return [];
  return (state.level.bellringer ?? []).flatMap((p, i) =>
    p.seals.map((_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** The reversals in force now (for the HUD). */
export const activeReversals = (g: BellringerState): Reversal[] => [
  ...(g.turnabout ? (['turnabout'] as const) : []),
  ...(g.upfall ? (['upfall'] as const) : []),
];

/** What the boss bar says: its state class and status line. */
export const bellringerBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.bellringer;
  const def = g ? bellringerPhase(state.level, g.phase) : null;
  const power = bellringerPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The false bell is broken')
      : say('vulnerable', 'The bell splits · to the forge door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  const on = activeReversals(g).map((r) => REVERSAL_NAMES[r]);
  const tail = on.length > 0 ? ` · ${on.join(' + ')} on` : '';
  const next = bellringerNextSeal(g, def);
  if (bellringerHushed(g)) {
    const left = secs(g.windowUntil - g.clock);
    if (next === 'weight') {
      return say('vulnerable', `Hushed · ${left}s · drop the great weight`);
    }
    if (next === 'resonance') {
      return say('vulnerable', `Hushed · ${left}s · Resonance in the crack`);
    }
    if (bellringerCrackOpen(state)) {
      // Daily 80: the crack takes only arrows through the rosette.
      const via = def.rosette ? ' through the rosette' : '';
      return say('vulnerable', `Hushed · ${left}s · Stun the crack${via}`);
    }
    return say('calm', `Hushed · ${left}s`);
  }
  const n = nextRingInfo(g, def, power);
  const rev = REVERSAL_NAMES[n.reversal];
  if (g.clock >= n.from && g.clock < n.at) {
    if (n.k === 0) return say('windup', `The peal · ${rev}${tail}`);
    return say(
      'windup',
      `Ringing ${rev} in ${secs(n.at - g.clock)}s · tie crown and clapper${tail}`
    );
  }
  if (g.sweepAt >= 0) return say('windup', `Mallet Sweep · step back${tail}`);
  return say('calm', `Next ring: ${rev} in ${secs(n.at - g.clock)}s${tail}`);
};

/** For tests and renderers: the crate def of a crate state. */
export const crateDefOf = (
  level: LevelDef,
  crate: { id: string }
): CrateDef | undefined => level.crates.find((c) => c.id === crate.id);
