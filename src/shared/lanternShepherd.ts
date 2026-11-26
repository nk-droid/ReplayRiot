import { INPUT_LEFT, INPUT_NONE, INPUT_RIGHT, type InputBitmask } from './api';
import type { FeralBeamPower } from './bosses';
import {
  CHAIN_TIE_RANGE,
  chainHand,
  chainHolderPoint,
  shackleChains,
  snapChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import { gloomFlag, inGloom, isLit, litLanterns, setGloomFlag } from './gloom';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 110 · The Lantern Shepherd (the Crystal Caverns' finale, Region 6).
 * Spec: plans/campaign/bosses/lantern-shepherd.md and stages/stage_110.md.
 * Introduces the **feral-beam** (`corrupted_clones.md` §4.4, the Feral
 * strain).
 *
 * - **Feral Beam:** while his eye-lantern is lit it casts a band of light
 *   `length` × `height` along the floor from the lantern, cut at the first
 *   stone that rises into it. A body inside it `exposureTicks` running is
 *   taken: an echo turns Feral, and you (the live runner) are lost, so an
 *   echo you are recording turns Feral exactly there on replay. Leaving the
 *   band (above it, behind a blocker, out of its reach) resets the count.
 *   The same rule for every body. P1 and P3 alternate west / east; in P2
 *   the eye watches your eldest clean echo (you, when none is left) and
 *   the beam turns to its side.
 * - **Kindle:** at set ticks he raises the lantern (`kindleTicks`): a Stun
 *   Arrow in it puts it out, the first seal of the phase. **Darkness**
 *   (`darknessTicks`): the beam is off, the cavern's gloom zone is on (the
 *   gloom flag `boss-darkness`), and ferals sense bodies only within 80 px
 *   or inside a lit lantern crystal.
 * - **Search:** in Darkness he lowers his antlers (two brass antler rings,
 *   shackle points) and walks toward the nearest lit lantern crystal (P1,
 *   P2: he stops under it) or the nearest feral (P3: he stops `feralStop`
 *   short of it). With nothing to seek he stands sniffing.
 * - **Bind:** `ties` antler rings tied at the phase's bind posts (P2: both
 *   antlers, one post each) → **Bound** for `tetherTicks` (Tempered Links).
 *   Every knot needs a keeper: a clean live body with its hand within 24 px
 *   of it, or after `graceTicks` he wrenches that chain off. Bound on one
 *   chain he strains away from it, facing away from the post.
 * - **Finishers** (the Phase Breaks), only while Bound: P1 a Stun into his
 *   skull face, from in front of it; P2 the pillar's tip crystal struck
 *   while he's bound beside it (its flare); P3 a Resonance Arrow into the
 *   dark lantern, from in front.
 * - **Herd Call** (P3): every `herd.every` ticks from `herd.first`, with a
 *   feral loose: for `telegraph` ticks a red line runs from each feral to
 *   the spot where its quarry (`feralTarget`) stands; then it charges that
 *   spot straight, without hopping, until it arrives or `chargeTicks` pass.
 *   It stops at walls and falls into pits.
 * Every rule reads the phase clock and positions, and treats you and your
 * echoes alike (ties: you, then the older echo).
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
/** His footprint for walls (he walks through bodies, never through stone). */
const FOOT_HALF = 20;
/** A feral tears this long first (`feral.ts` `FERAL_TEAR_TICKS`). */
const FERAL_TEAR = 45;
/** A charging feral within this of its spot (x) has arrived. */
const HERD_ARRIVE = 8;

/** What breaks a seal, in order each phase: Darkness, Bind, the finisher. */
export type ShepherdSeal =
  'darkness' | 'bind' | 'skull' | 'flare' | 'resonance';

/** One phase of the fight (one segment of the chamber). */
export type ShepherdPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** The cavern floor (his feet, the beam's base). */
  floorY: number;
  startX: number;
  /** `alternate`: west/east every `alternateTicks`; `watch`: the eldest. */
  beam: 'alternate' | 'watch';
  alternateTicks?: number;
  /** The first side the alternating beam faces (default west). */
  firstDir?: -1 | 1;
  /** Kindles at `at`, then every `every` (skipped while dark). */
  kindle: { at: number; every: number };
  /** Default the power's. */
  darknessTicks?: number;
  /** Herd Calls (only while a feral is loose). */
  herd?: { first: number; every: number };
  /** What he walks toward in Darkness. */
  seek: 'light' | 'feral';
  /** Posts a Bind may be tied at. */
  bindPosts: string[];
  /** Antler rings that must be tied (default 1; P2 2). */
  ties?: number;
  /** The Phase Break. */
  finisher: 'skull' | 'flare' | 'resonance';
  /** P2: the lantern crystal whose strike is the flare. */
  flareLantern?: string;
  /** Platforms, posts and rings only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
  /**
   * Daily 81 (rehearsal): rings a Binding Clasp bind may tie his antlers
   * to. A bind keeps its own knot (no keeper), and two binds may share a
   * ring (each is its own chain).
   */
  bindRings?: string[];
  /** Daily 81: only an echo's hook takes his antler rings (yours fly through). */
  antlerLayer?: 'echo';
  /** Daily 81: the phase's seals in order (default Darkness, Bind, finisher). */
  seals?: ShepherdSeal[];
  /** Daily 81: the flare breaks its seal only while these plates are held. */
  flareRequires?: string[];
};

export type ShepherdMode = 'lit' | 'kindle' | 'dark' | 'bound' | 'relight';

export type ShepherdHerd = {
  mode: 'none' | 'telegraph' | 'charge';
  /** Clock the telegraph (or charge) began. */
  at: number;
  /** Each charging feral's spot (by echo index); removed on arrival. */
  points: Record<number, Point>;
  /** Index of the next call. */
  next: number;
};

export type ShepherdState = {
  phase: number;
  clock: number;
  mode: ShepherdMode;
  modeAt: number;
  /** His feet x and facing. */
  x: number;
  facing: -1 | 1;
  /** The side the beam faces, and when it last swung (off while it swings). */
  beamDir: -1 | 1;
  beamSwungAt: number;
  /** P2: the body the eye watches (-1 you, i echo). */
  watched: number;
  /** Consecutive ticks in the beam: slot 0 you, i + 1 echo i. */
  exposure: number[];
  /** Clock of the next Kindle. */
  nextKindle: number;
  darkUntil: number;
  /** Searching: where he's heading (null: sniffing) and whether he's there. */
  seekX: number | null;
  arrived: boolean;
  boundAt: number;
  boundUntil: number;
  /** While Bound: the antler rings, frozen where they were tied. */
  boundRings: Record<string, Point>;
  /** Ticks each tied antler chain's knot has gone unkept, by chain id. */
  unkept: Record<number, number>;
  herd: ShepherdHerd;
  sealsBroken: number;
  hitAt: number;
  flareAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for his turn. */
export type ShepherdContext = {
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Strain) => void;
  purify: (idx: number) => void;
  /** Whom a feral hunts now (`feral.ts`, darkness sensing included). */
  feralTarget: (feral: ActorState) => ActorState | null;
  solidPlatforms: PlatformDef[];
};

/** His shackle points (the brass rings on his antler tips). */
export const SHEPHERD_ANTLERS = [
  'shepherd-antler-front',
  'shepherd-antler-rear',
];
/** The gloom flag his Darkness sets (`GLOOM_API.md`). */
export const SHEPHERD_DARK_FLAG = 'boss-darkness';

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's feral-beam power, if the Lantern Shepherd runs it. */
export const shepherdPower = (level: LevelDef): FeralBeamPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'feral-beam' && level.shepherd?.length ? p : null;
};

export const shepherdPhase = (
  level: LevelDef,
  phase: number
): ShepherdPhaseDef | null => level.shepherd?.[phase] ?? null;

export const isFinalShepherdPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.shepherd?.length ?? 1) - 1;

/** The phase's gloom flag (`p1`, `p2`, …): lanterns' `activeInPhases`. */
export const shepherdPhaseFlag = (level: LevelDef, phase: number): string =>
  level.segments?.[phase]?.id ?? `p${phase + 1}`;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * posts and rings (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const shepherdPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.shepherd;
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

export const createShepherdState = (
  level: LevelDef,
  segment: number
): ShepherdState | null => {
  const def = shepherdPhase(level, segment);
  const power = shepherdPower(level);
  if (!def || !power) return null;
  const dir = def.firstDir ?? -1;
  return {
    phase: segment,
    clock: 0,
    mode: 'lit',
    modeAt: 0,
    x: def.startX,
    facing: dir,
    beamDir: dir,
    beamSwungAt: -1000,
    watched: -2,
    exposure: [],
    nextKindle: def.kindle.at,
    darkUntil: -1,
    seekX: null,
    arrived: false,
    boundAt: -1,
    boundUntil: -1,
    boundRings: {},
    unkept: {},
    herd: { mode: 'none', at: -1000, points: {}, next: 0 },
    sealsBroken: 0,
    hitAt: -1000,
    flareAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number };

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

/** Every body: you (owner -1), then each echo (owner i). */
const bodies = (state: SimulationState): Array<[ActorState, number]> => [
  [state.player, -1],
  ...state.ghosts.map((g, i): [ActorState, number] => [g, i]),
];

/** A clean body: you, or a live echo with no strain and no thread. */
const clean = (a: ActorState): boolean =>
  a.alive && a.strain === 'none' && !a.hijack;

/** His lantern is out (Darkness, or Bound in it). */
export const shepherdDark = (g: ShepherdState): boolean =>
  !g.broken && !g.defeated && (g.mode === 'dark' || g.mode === 'bound');

/** The beam is lit (not swinging, not out, not relighting). */
export const shepherdBeamOn = (
  g: ShepherdState,
  power: FeralBeamPower
): boolean =>
  !g.broken &&
  !g.defeated &&
  (g.mode === 'lit' || g.mode === 'kindle') &&
  g.clock - g.beamSwungAt >= power.beam.swingTicks;

/** Stone that rises into the band: blockers, statues and stalled echoes. */
const beamBlockers = (
  state: SimulationState,
  solid: readonly PlatformDef[]
): Box[] => [
  ...solid
    .filter((p) => p.style !== 'ledge')
    .map((p) => ({ x: p.x, y: p.y, w: p.width, h: p.height })),
  ...state.ghosts
    .filter((g) => g.fate === 'petrified' || (g.alive && g.strain === 'stall'))
    .map((g) => ({ x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H })),
];

/**
 * The beam's band now (world box), or null while it is off: from the
 * lantern along the floor in the beam's direction, cut at the first stone
 * rising into it.
 */
export const shepherdBeamBand = (
  state: SimulationState,
  solid: readonly PlatformDef[] = state.level.platforms
): Box | null => {
  const g = state.shepherd;
  const power = shepherdPower(state.level);
  const def = g ? shepherdPhase(state.level, g.phase) : null;
  if (!g || !power || !def || !shepherdBeamOn(g, power)) return null;
  const dir = g.beamDir;
  const from = g.x + power.beam.lanternAhead * dir;
  const top = def.floorY - power.beam.height;
  let x0 = dir < 0 ? from - power.beam.length : from;
  let x1 = dir < 0 ? from : from + power.beam.length;
  for (const b of beamBlockers(state, solid)) {
    if (b.y >= def.floorY || b.y + b.h <= top) continue;
    if (dir < 0 && b.x + b.w <= from && b.x + b.w > x0) x0 = b.x + b.w;
    if (dir > 0 && b.x >= from && b.x < x1) x1 = b.x;
  }
  return { x: x0, y: top, w: Math.max(0, x1 - x0), h: power.beam.height };
};

const inBox = (a: ActorState, b: Box): boolean =>
  a.x + ACTOR_W > b.x &&
  a.x < b.x + b.w &&
  a.y + ACTOR_H > b.y &&
  a.y < b.y + b.h;

/** The raised Kindle lantern, the bound skull, the dark lantern. */
const point = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  o: { ahead: number; up: number },
  facing: -1 | 1 = g.facing
): Point => ({ x: g.x + o.ahead * facing, y: def.floorY - o.up });

export const shepherdLantern = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): Point =>
  point(
    g,
    def,
    g.mode === 'kindle' ? power.lantern.raised : power.lantern.held
  );

export const shepherdSkull = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): Point => point(g, def, power.skull);

export const shepherdDarkLantern = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): Point => point(g, def, power.darkLantern);

/** His antler rings now (frozen where they were tied while Bound). */
export const shepherdAntlerRings = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): Array<{ id: string; at: Point }> =>
  SHEPHERD_ANTLERS.map((id, i) => ({
    id,
    at:
      g.boundRings[id] ??
      point(g, def, i === 0 ? power.antlers.front : power.antlers.rear),
  }));

/** The finisher target exposed now (Bound), or null. */
export const shepherdFinisherPoint = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): Point | null => {
  if (g.mode !== 'bound' || g.broken || g.defeated) return null;
  if (def.finisher === 'skull') return shepherdSkull(g, def, power);
  if (def.finisher === 'resonance') return shepherdDarkLantern(g, def, power);
  return null;
};

// ── Seals ─────────────────────────────────────────────────────────────────

/** The phase's seals, in order. */
export const shepherdSeals = (def: ShepherdPhaseDef): ShepherdSeal[] =>
  // Daily 81: a phase may list its own (a rehearsal's Bind breaks none).
  def.seals ?? ['darkness', 'bind', def.finisher];

export const shepherdNextSeal = (
  g: ShepherdState,
  def: ShepherdPhaseDef
): ShepherdSeal | null => shepherdSeals(def)[g.sealsBroken] ?? null;

const setMode = (g: ShepherdState, mode: ShepherdMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
};

const phaseBreak = (
  state: SimulationState,
  g: ShepherdState,
  ctx: Pick<ShepherdContext, 'purify'> | null
): void => {
  state.shackles = [];
  if (!isFinalShepherdPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('shepherd-defeated');
  // The eye is purified and closes: his flock comes back to itself.
  state.ghosts.forEach((gh, i) => {
    if (gh.alive && gh.strain === 'feral') ctx?.purify(i);
  });
  setGloomFlag(state, SHEPHERD_DARK_FLAG, false);
};

const breakSeal = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  kind: ShepherdSeal,
  owner: number | string,
  ctx: Pick<ShepherdContext, 'purify'> | null
): boolean => {
  if (shepherdNextSeal(g, def) !== kind) return false;
  g.sealsBroken += 1;
  g.hitAt = g.clock;
  state.events.push(`shepherd-seal:${kind}:${owner}:${g.sealsBroken}`);
  if (g.sealsBroken >= shepherdSeals(def).length) phaseBreak(state, g, ctx);
  return true;
};

// ── His turn ──────────────────────────────────────────────────────────────

/** The next scheduled Kindle after `after`. */
const kindleAfter = (def: ShepherdPhaseDef, after: number): number => {
  const { at, every } = def.kindle;
  if (after < at) return at;
  return at + (Math.floor((after - at) / every) + 1) * every;
};

/** P2: the eldest clean body (echoes in recording order, then you). */
const eldestClean = (state: SimulationState): number => {
  const i = state.ghosts.findIndex(clean);
  return i >= 0 ? i : -1;
};

/** The side the beam should face this tick. */
const wantedBeamDir = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef
): -1 | 1 => {
  if (def.beam === 'watch') {
    g.watched = eldestClean(state);
    const a = g.watched < 0 ? state.player : state.ghosts[g.watched];
    if (!a) return g.beamDir;
    const cx = a.x + ACTOR_W / 2;
    if (cx < g.x) return -1;
    if (cx > g.x) return 1;
    return g.beamDir;
  }
  const span = def.alternateTicks ?? 240;
  const first = def.firstDir ?? -1;
  return Math.floor(g.clock / span) % 2 === 0 ? first : first === -1 ? 1 : -1;
};

/** The beam: exposure for every body; an echo turns Feral, you are lost. */
const stepBeam = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  ctx: ShepherdContext
): void => {
  if (g.mode === 'lit' || g.mode === 'kindle') {
    const want = wantedBeamDir(state, g, def);
    if (want !== g.beamDir) {
      g.beamDir = want;
      g.beamSwungAt = g.clock;
      state.events.push(`shepherd-beam:${want}`);
    }
    if (g.mode === 'lit') g.facing = g.beamDir;
  }
  const band = shepherdBeamBand(state, ctx.solidPlatforms);
  for (const [a, owner] of bodies(state)) {
    const slot = owner + 1;
    if (!band || !clean(a) || !inBox(a, band)) {
      g.exposure[slot] = 0;
      continue;
    }
    const n = (g.exposure[slot] ?? 0) + 1;
    g.exposure[slot] = n;
    if (n < power.beam.exposureTicks) continue;
    g.exposure[slot] = 0;
    if (owner < 0) {
      state.events.push('shepherd-took:-1');
      ctx.failRun(
        'shepherd',
        'The eye’s light took you. An echo here turns Feral.'
      );
      return;
    }
    state.events.push(`shepherd-took:${owner}`);
    ctx.fracture(owner, 'feral');
  }
};

/** Stone in his way: he stops short of a wall rising into his legs. */
const blocked = (
  g: ShepherdState,
  def: ShepherdPhaseDef,
  solid: readonly PlatformDef[],
  nx: number
): boolean =>
  solid.some(
    (p) =>
      p.style !== 'ledge' &&
      p.y < def.floorY &&
      p.y + p.height > def.floorY - 60 &&
      nx + FOOT_HALF > p.x &&
      nx - FOOT_HALF < p.x + p.width &&
      !(g.x + FOOT_HALF > p.x && g.x - FOOT_HALF < p.x + p.width)
  );

/** Where his search heads now, or null (nothing to seek: he sniffs). */
const seekTarget = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): number | null => {
  let best: number | null = null;
  let bestD = Infinity;
  if (def.seek === 'light') {
    for (const l of litLanterns(state)) {
      const d = Math.abs(l.x - g.x);
      if (d < bestD) {
        bestD = d;
        best = l.x;
      }
    }
    return best;
  }
  for (const f of state.ghosts) {
    if (!f.alive || f.strain !== 'feral') continue;
    const fx = f.x + ACTOR_W / 2;
    const d = Math.abs(fx - g.x);
    if (d < bestD) {
      bestD = d;
      const side = g.x >= fx ? 1 : -1;
      best = fx + side * power.search.feralStop;
    }
  }
  return best;
};

const toDarkness = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  owner: number,
  ctx: Pick<ShepherdContext, 'purify'> | null
): void => {
  setMode(g, 'dark');
  g.darkUntil = g.clock + (def.darknessTicks ?? power.darknessTicks);
  g.seekX = null;
  g.arrived = false;
  g.exposure = [];
  g.herd = { ...g.herd, mode: 'none', points: {} };
  state.events.push(`shepherd-lantern-out:${owner}`);
  setGloomFlag(state, SHEPHERD_DARK_FLAG, true);
  breakSeal(state, g, def, 'darkness', owner, ctx);
};

const relight = (state: SimulationState, g: ShepherdState): void => {
  setMode(g, 'relight');
  g.boundRings = {};
  g.seekX = null;
  g.arrived = false;
  state.events.push('shepherd-relight');
  setGloomFlag(state, SHEPHERD_DARK_FLAG, false);
};

/** Tied antler chains at bind posts (`ok`), and any others (`stray`). */
const antlerChains = (
  state: SimulationState,
  def: ShepherdPhaseDef
): { ok: Map<string, ChainState[]>; all: ChainState[] } => {
  const ok = new Map<string, ChainState[]>();
  const all: ChainState[] = [];
  for (const id of SHEPHERD_ANTLERS) {
    for (const c of shackleChains(state, id)) {
      all.push(c);
      if (
        c.phase === 'tied' &&
        c.tie?.kind === 'post' &&
        def.bindPosts.includes(c.tie.id)
      ) {
        ok.set(id, [...(ok.get(id) ?? []), c]);
      } else if (
        // Daily 81: a bind (Chain III) tied at a bind ring.
        c.phase === 'tied' &&
        c.bind &&
        c.tie?.kind === 'ring' &&
        def.bindRings?.includes(c.tie.id)
      ) {
        ok.set(id, [...(ok.get(id) ?? []), c]);
      }
    }
  }
  return { ok, all };
};

/** A knot's place for `shepherdBindHolds`: each bind is its own (Daily 81). */
const knotKey = (c: ChainState): string =>
  c.bind ? `${c.tie?.id ?? ''}#${c.id}` : (c.tie?.id ?? '');

/**
 * Whether `ties` antler rings are tied at bind posts, each at a post of its
 * own (one keeper can't hold both knots of a P2 pin).
 */
export const shepherdBindHolds = (
  ok: Map<string, ChainState[]>,
  ties: number
): boolean => {
  const options = [...ok.values()].map((cs) => new Set(cs.map(knotKey)));
  const pick = (i: number, used: Set<string>, n: number): boolean => {
    if (n >= ties) return true;
    if (i >= options.length) return false;
    for (const post of options[i] ?? []) {
      if (used.has(post)) continue;
      used.add(post);
      if (pick(i + 1, used, n + 1)) return true;
      used.delete(post);
    }
    return pick(i + 1, used, n);
  };
  return pick(0, new Set(), 0);
};

/** A knot is kept by a clean live body with its hand within 24 px. */
export const shepherdKnotKept = (
  state: SimulationState,
  knot: Point
): boolean =>
  [state.player, ...state.ghosts].some((a) => {
    if (!clean(a)) return false;
    const h = chainHand(a);
    const dx = h.x - knot.x;
    const dy = h.y - knot.y;
    return dx * dx + dy * dy <= CHAIN_TIE_RANGE * CHAIN_TIE_RANGE;
  });

/** Unkept knots: after `graceTicks` he wrenches that chain off. */
const stepKeepers = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): boolean => {
  let wrenched = false;
  const { ok } = antlerChains(state, def);
  const live = new Set<number>();
  for (const chains of ok.values()) {
    for (const c of chains) {
      live.add(c.id);
      if (!c.tie) continue;
      // Daily 81: a bind is world-owned and keeps its own knot.
      if (c.bind) continue;
      if (shepherdKnotKept(state, c.tie)) {
        g.unkept[c.id] = 0;
        continue;
      }
      const n = (g.unkept[c.id] ?? 0) + 1;
      g.unkept[c.id] = n;
      if (n > power.guard.graceTicks) {
        state.events.push(`shepherd-wrench:${c.id}:${c.owner}`);
        snapChain(state, c, 'chew');
        wrenched = true;
      }
    }
  }
  for (const id of Object.keys(g.unkept)) {
    if (!live.has(Number(id))) delete g.unkept[Number(id)];
  }
  return wrenched;
};

/** Chains on his antlers that his walk pulls past their length are torn. */
const tearStretched = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): void => {
  const rings = shepherdAntlerRings(g, def, power);
  for (const { id, at } of rings) {
    for (const c of shackleChains(state, id)) {
      const hand = chainHolderPoint(state, c);
      if (!hand) continue;
      if (Math.hypot(at.x - hand.x, at.y - hand.y) <= c.length + 2) continue;
      state.events.push(`shepherd-tore:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
};

const stepSearch = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  ctx: ShepherdContext
): void => {
  const target = seekTarget(state, g, def, power);
  if (target !== g.seekX) {
    g.seekX = target;
    if (target !== null)
      state.events.push(`shepherd-seek:${Math.round(target)}`);
  }
  if (target === null) {
    g.arrived = false;
    return;
  }
  const dx = target - g.x;
  if (Math.abs(dx) <= 0.5) {
    if (!g.arrived) state.events.push(`shepherd-arrive:${Math.round(g.x)}`);
    g.arrived = true;
    return;
  }
  g.arrived = false;
  const dir: -1 | 1 = dx < 0 ? -1 : 1;
  g.facing = dir;
  const nx = g.x + dir * Math.min(power.search.speed, Math.abs(dx));
  if (blocked(g, def, ctx.solidPlatforms, nx)) return;
  g.x = nx;
  tearStretched(state, g, def, power);
};

/** Bind: enough antler rings tied at bind posts → Bound. */
const stepBind = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  ctx: ShepherdContext
): void => {
  const { ok } = antlerChains(state, def);
  if (!shepherdBindHolds(ok, def.ties ?? 1)) return;
  setMode(g, 'bound');
  g.boundAt = g.clock;
  g.boundUntil = g.clock + power.tetherTicks;
  g.darkUntil = Math.max(g.darkUntil, g.boundUntil);
  g.boundRings = {};
  for (const r of shepherdAntlerRings(g, def, power)) g.boundRings[r.id] = r.at;
  // On one chain he strains away from it; pinned both ways he holds still.
  const ties = [...ok.values()].flat();
  const knots = new Set(ties.map((c) => Math.sign((c.tie?.x ?? g.x) - g.x)));
  if (knots.size === 1) {
    const side = [...knots][0] ?? 0;
    if (side !== 0) g.facing = side < 0 ? 1 : -1;
  }
  const owner = ties[0]?.owner ?? -1;
  state.events.push(`shepherd-bound:${owner}`);
  breakSeal(state, g, def, 'bind', owner, ctx);
};

/** P2: the flare crystal struck this tick while he's bound beside it. */
const stepFlare = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  ctx: ShepherdContext
): void => {
  if (def.finisher !== 'flare' || !def.flareLantern) return;
  const st = state.gloom?.lanterns[def.flareLantern];
  const lan = (state.level.lanterns ?? []).find(
    (l) => l.id === def.flareLantern
  );
  if (!st || !lan || st.litTick !== state.tick) return;
  const head = { x: g.x, y: def.floorY - power.skull.up };
  if (Math.hypot(head.x - lan.x, head.y - lan.y) > power.flareRange) return;
  // Daily 81: the crown flares only while its plates are held.
  if (def.flareRequires?.some((id) => !state.activeSwitches[id])) {
    state.events.push(`shepherd-flare-unheld:${st.litBy}`);
    return;
  }
  g.flareAt = g.clock;
  state.events.push(`shepherd-flare:${st.litBy}`);
  breakSeal(state, g, def, 'flare', st.litBy, ctx);
};

/** Live ferals that can heed a call (not tearing, not stunned). */
const heeding = (state: SimulationState): ActorState[] =>
  state.ghosts.filter(
    (f) =>
      f.alive &&
      f.strain === 'feral' &&
      f.stunTicks === 0 &&
      f.strainTicks >= FERAL_TEAR
  );

/** The Herd Call: telegraph (red lines to each quarry), then the charge. */
const stepHerd = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower,
  ctx: ShepherdContext
): void => {
  const herd = g.herd;
  if (herd.mode === 'telegraph' && g.clock - herd.at >= power.herd.telegraph) {
    herd.mode = 'charge';
    herd.at = g.clock;
    for (const key of Object.keys(herd.points)) {
      const f = state.ghosts[Number(key)];
      if (!f?.alive || f.strain !== 'feral' || f.stunTicks > 0) {
        delete herd.points[Number(key)];
      }
    }
    state.events.push(
      `shepherd-herd-charge:${Object.keys(herd.points).length}`
    );
  } else if (herd.mode === 'charge') {
    // A feral that reached its spot (or was stunned) is done charging.
    for (const key of Object.keys(herd.points)) {
      const i = Number(key);
      const f = state.ghosts[i];
      const spot = herd.points[i];
      if (
        !f?.alive ||
        f.strain !== 'feral' ||
        f.stunTicks > 0 ||
        !spot ||
        Math.abs(spot.x - (f.x + ACTOR_W / 2)) <= HERD_ARRIVE
      ) {
        delete herd.points[i];
      }
    }
    if (
      g.clock - herd.at >= power.herd.chargeTicks ||
      Object.keys(herd.points).length === 0
    ) {
      herd.mode = 'none';
      herd.points = {};
    }
  }
  if (!def.herd) return;
  const due = def.herd.first + herd.next * def.herd.every;
  if (g.clock < due) return;
  herd.next += 1;
  if (g.mode === 'bound' || g.mode === 'relight' || herd.mode !== 'none') {
    return;
  }
  const points: Record<number, Point> = {};
  for (const f of heeding(state)) {
    const q = ctx.feralTarget(f);
    if (q) points[f.ghostIndex] = centre(q);
  }
  if (Object.keys(points).length === 0) return;
  g.herd = { ...herd, mode: 'telegraph', at: g.clock, points };
  state.events.push(`shepherd-herd-call:${Object.keys(points).join(',')}`);
};

/** His antler rings (offered while searching; frozen while Bound). */
const publish = (
  state: SimulationState,
  g: ShepherdState,
  def: ShepherdPhaseDef,
  power: FeralBeamPower
): void => {
  const points: ShacklePoint[] = [];
  if (!g.broken && !g.defeated && (g.mode === 'dark' || g.mode === 'bound')) {
    for (const r of shepherdAntlerRings(g, def, power)) {
      points.push({
        id: r.id,
        x: r.at.x,
        y: r.at.y,
        hookable: g.mode === 'dark',
        // Daily 81: only an echo's hook takes them.
        ...(def.antlerLayer ? { layer: def.antlerLayer } : {}),
      });
    }
  }
  state.shackles = points;
};

/**
 * The Lantern Shepherd's turn, after every body, chain and arrow moved
 * this tick: the beam (exposure, Feral, the runner lost), the Kindle, the
 * Darkness search, keepers and the Bind, the P2 flare, the Herd Call, and
 * his shackle points. Arrows hit him in `shepherdShotHit`.
 */
export const stepShepherd = (
  state: SimulationState,
  ctx: ShepherdContext
): void => {
  const g = state.shepherd;
  const power = shepherdPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = shepherdPhase(state.level, g.phase);
  if (!def) return;
  // The phase's lanterns (P2's tip crystal) are live only in their phase.
  setGloomFlag(state, shepherdPhaseFlag(state.level, g.phase), true);
  // Defeated by an arrow this tick: the eye closes and his flock comes back.
  if (g.defeated && g.clock === g.defeatedAt) {
    state.ghosts.forEach((gh, i) => {
      if (gh.alive && gh.strain === 'feral') ctx.purify(i);
    });
  }
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepBeam(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  if (g.mode === 'relight' && g.clock - g.modeAt >= power.relightTicks) {
    setMode(g, 'lit');
    g.nextKindle = kindleAfter(def, g.clock - 1);
  }
  if (g.mode === 'lit' && g.clock >= g.nextKindle) {
    setMode(g, 'kindle');
    g.facing = g.beamDir;
    state.events.push('shepherd-kindle');
  } else if (g.mode === 'kindle' && g.clock - g.modeAt >= power.kindleTicks) {
    setMode(g, 'lit');
    g.nextKindle = kindleAfter(def, g.clock);
    state.events.push('shepherd-kindle-end');
  }
  if (g.mode === 'dark' || g.mode === 'bound') {
    const wrenched = stepKeepers(state, g, def, power);
    if (g.mode === 'bound') {
      const { ok } = antlerChains(state, def);
      if (
        wrenched ||
        !shepherdBindHolds(ok, def.ties ?? 1) ||
        g.clock >= g.boundUntil
      ) {
        for (const c of antlerChains(state, def).all) {
          snapChain(state, c, 'tension');
        }
        state.events.push('shepherd-unbound');
        relight(state, g);
      } else {
        stepFlare(state, g, def, power, ctx);
      }
    } else if (g.clock >= g.darkUntil) {
      for (const c of antlerChains(state, def).all) {
        snapChain(state, c, 'tension');
      }
      relight(state, g);
    } else {
      stepSearch(state, g, def, power, ctx);
      stepBind(state, g, def, power, ctx);
    }
  }
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepHerd(state, g, def, power, ctx);
  publish(state, g, def, power);
  g.clock += 1;
};

/**
 * An arrow (any owner) in one of the shot's sub-steps. Kindling, the
 * raised lantern takes a Stun (Darkness); Bound, the finisher target takes
 * its arrow from in front. His robe is spirit-cloth: everything else flies
 * through. True when he stopped it.
 */
export const shepherdShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.shepherd;
  const power = state.level ? shepherdPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = shepherdPhase(state.level, g.phase);
  if (!def) return false;
  const owner = shot.owner;
  const within = (p: Point, r: number): boolean =>
    (x - p.x) ** 2 + (y - p.y) ** 2 <= r * r;
  const snap = (why: string): boolean => {
    state.events.push(`shepherd-snap:${why}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  if (g.mode === 'kindle' || g.mode === 'lit' || g.mode === 'relight') {
    const lantern = shepherdLantern(g, def, power);
    if (!within(lantern, power.lantern.radius)) return false;
    if (g.mode !== 'kindle') return snap('shut');
    if (shot.kind !== 'stun') return snap('kind');
    toDarkness(state, g, def, power, owner, null);
    return true;
  }
  const target = shepherdFinisherPoint(g, def, power);
  if (!target) return false;
  const r =
    def.finisher === 'skull' ? power.skull.radius : power.darkLantern.radius;
  if (!within(target, r)) return false;
  // Into his face (or the lantern's open eye): flying against his facing.
  if (shot.vx * g.facing >= 0) return snap('hood');
  const want = def.finisher === 'skull' ? 'stun' : 'resonance';
  if (shot.kind !== want) return snap('kind');
  state.events.push(`shepherd-${def.finisher}:${owner}`);
  // A final Phase Break purifies his flock on his turn this tick.
  breakSeal(state, g, def, def.finisher, owner, null);
  return true;
};

/** The exit portal opens once he is defeated (last phase). */
export const shepherdExitOpen = (g: ShepherdState): boolean => g.defeated;

// ── Ferals (`feral.ts` hooks) ─────────────────────────────────────────────

/**
 * Whether a feral senses a body. In his Darkness (inside the gloom) a
 * feral senses only bodies within `sense` px (centres) or inside a lit
 * lantern crystal's (or brazier's) light. Otherwise always.
 */
export const shepherdFeralSenses = (
  state: SimulationState,
  feral: ActorState,
  body: ActorState
): boolean => {
  const g = state.shepherd;
  if (!g || !shepherdDark(g) || !gloomFlag(state, SHEPHERD_DARK_FLAG)) {
    return true;
  }
  const power = shepherdPower(state.level);
  if (!power) return true;
  const f = centre(feral);
  const b = centre(body);
  if (!inGloom(state, f.x, f.y) && !inGloom(state, b.x, b.y)) return true;
  if (Math.hypot(b.x - f.x, b.y - f.y) <= power.sense) return true;
  return isLit(state, b.x, b.y, { actors: false });
};

/**
 * A feral answering the Herd Call: run straight at its spot (no hops: it
 * stops at walls and falls into pits). Null when it isn't charging.
 */
export const shepherdHerdInput = (
  state: SimulationState,
  feral: ActorState
): InputBitmask | null => {
  const g = state.shepherd;
  if (!g || g.herd.mode !== 'charge' || feral.stunTicks > 0) return null;
  const spot = g.herd.points[feral.ghostIndex];
  if (!spot) return null;
  const dx = spot.x - (feral.x + ACTOR_W / 2);
  // Arrived: it stands until his turn ends its charge (`stepHerd`).
  if (Math.abs(dx) <= HERD_ARRIVE) return INPUT_NONE;
  return dx > 0 ? INPUT_RIGHT : INPUT_LEFT;
};

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type ShepherdWait = {
  until:
    | 'lit'
    | 'kindle'
    | 'dark'
    | 'seeking'
    | 'arrived'
    | 'bound'
    | 'herd'
    | 'charge';
};

/** Whether a `waitForShepherd` waypoint is done. */
export const shepherdWaitDone = (
  sim: SimulationState,
  w: ShepherdWait
): boolean => {
  const g = sim.shepherd;
  if (!g || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'lit':
      return g.mode === 'lit';
    case 'kindle':
      return g.mode === 'kindle';
    case 'dark':
      return shepherdDark(g);
    case 'seeking':
      return g.mode === 'dark' && g.seekX !== null;
    case 'arrived':
      return g.mode === 'dark' && g.arrived;
    case 'bound':
      return g.mode === 'bound';
    case 'herd':
      return g.herd.mode === 'telegraph';
    case 'charge':
      return g.herd.mode === 'charge';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight (3 a phase). */
export const shepherdSealCount = (level: LevelDef): number =>
  (level.shepherd ?? []).reduce((n, p) => n + shepherdSeals(p).length, 0);

/** The boss bar's pips (true = still standing). */
export const shepherdSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.shepherd;
  if (!g) return [];
  return (state.level.shepherd ?? []).flatMap((p, i) =>
    shepherdSeals(p).map((_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const shepherdBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.shepherd;
  const def = g ? shepherdPhase(state.level, g.phase) : null;
  const power = shepherdPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The eye is closed')
      : say('vulnerable', 'The eye closes · to the portal!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.herd.mode === 'telegraph') {
    return say('windup', 'Herd Call · step off the red line');
  }
  if (g.mode === 'kindle') {
    return say(
      'vulnerable',
      `Kindling · ${secs(power.kindleTicks - (g.clock - g.modeAt))}s · Stun the lantern`
    );
  }
  if (g.mode === 'bound') {
    const left = secs(g.boundUntil - g.clock);
    // Daily 81: the crown crystal flares only over held plates.
    const unheld = def.flareRequires?.some((id) => !state.activeSwitches[id]);
    const what =
      def.finisher === 'skull'
        ? 'Stun his skull face'
        : def.finisher === 'flare'
          ? def.flareRequires
            ? unheld
              ? 'the trough plate is empty'
              : 'strike the crown crystal'
            : 'strike the tip crystal'
          : 'Resonance into the dark lantern';
    return say('vulnerable', `Bound · ${left}s · ${what}`);
  }
  if (g.mode === 'dark') {
    const left = secs(g.darkUntil - g.clock);
    const ties = def.ties ?? 1;
    // Daily 81: a rehearsal binds (Chain III) instead of tying.
    const verb = def.bindRings ? 'bind' : 'tie';
    const tie = ties > 1 ? `${verb} both antlers` : `${verb} an antler`;
    if (g.arrived) return say('vulnerable', `Darkness · ${left}s · ${tie}`);
    if (g.seekX !== null) {
      return say(
        'vulnerable',
        def.seek === 'feral'
          ? `Darkness · ${left}s · he goes to his lost sheep`
          : `Darkness · ${left}s · he walks to the light`
      );
    }
    return say(
      'vulnerable',
      def.seek === 'feral'
        ? `Darkness · ${left}s · he sniffs for his flock`
        : `Darkness · ${left}s · light a crystal to lead him`
    );
  }
  if (g.mode === 'relight') return say('windup', 'He relights his lantern');
  const until = secs(g.nextKindle - g.clock);
  return say(
    'calm',
    def.beam === 'watch'
      ? `The eye watches your eldest echo · Kindle in ${until}s`
      : `The beam swings · Kindle in ${until}s`
  );
};
