import { afterimageFreezes, type RecordingDrainPower } from './bosses';
import {
  chainHand,
  shackleChains,
  snapChain,
  strainChain,
  type ShacklePoint,
} from './chain';
import type { LevelDef, Point, QuiverDef } from './levels';
import type { Loadout } from './api';
import { damageWindowMultiplier, tetherBonusMultiplier } from './satchel';
import type {
  ActorState,
  CloneFate,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 58 · The Hourglass Leech (the Shattered Hourglass Vault's finale).
 * Its power is `recording-drain` (`bosses.ts`); this module holds its rules,
 * one phase per segment. Spec: plans/campaign/bosses/hourglass-leech.md and
 * stages/stage_058.md.
 * - **Drink** (on the phase's schedule): a 60-tick telegraph in which its
 *   sucker stretches toward the nearest body (you or an echo, picked when
 *   the telegraph starts) and stops short of it; the brass ring on its neck
 *   takes a hook once the sucker is out. At the drink every **spent** echo
 *   (its recording has run out) is drained to sand (fate `drained`).
 * - **The lurch**: then it drinks a second from every body with a recording
 *   left, which is every live echo and you (you are always recording). For
 *   60 ticks the world stands still (plates, bridges, arrows, chains, the
 *   Leech itself) while those bodies play on: each comes out a second ahead
 *   of the world. The rule is the same for you and your echoes, so what you
 *   see while recording is what your echo does in replay.
 * - **Bloat** (P1–P2): its sac swells one gulp per body it drank from, for
 *   90 ticks after the lurch. A Stun Arrow in the swollen sac bursts a gulp
 *   (a seal, up to the phase's allowance); it staggers only when the sac is
 *   emptied (120 ticks, then a 240-tick white rim).
 * - **Muzzle**: tie the sucker ring to a ring or post during the telegraph
 *   and the drink is cancelled; it chokes for 180 ticks with its sac exposed
 *   (P2 once it has drunk in the phase, P3 always). A muzzled hit breaks the
 *   phase (P2); P3 wants a coordinated strike (two actors' hits within 30
 *   ticks). **Bound:** an arrow from anyone whose own chain is on its ring
 *   snaps, so the muzzler is never the archer.
 * - It never harms you or an echo directly: its only kill is the drain.
 * Every rule is a pure function of the phase's world clock and the run's
 * state, so the server replays a clear exactly.
 */

/** Its shackle point (chain target) and its body (hooks clank off it). */
export const LEECH_RING = 'sucker-ring';
export const LEECH_BODY = 'leech-body';

type Box = { x: number; y: number; w: number; h: number };

// Local copies (importing them from simulation.ts would be a module cycle).
const ACTOR_W = 28;
const ACTOR_H = 38;

/** One phase of the fight (one segment of the chamber). */
export type LeechPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks. */
  seals: number;
  /**
   * How the phase breaks: 'arrow' (sac hits from the bloat), 'muzzled' (a
   * hit while it chokes takes the last two seals; bloat hits at most the
   * rest) or 'coordinated' (two actors' hits within 30 ticks while muzzled).
   */
  phaseBreak: 'arrow' | 'muzzled' | 'coordinated';
  /** Where its figure stands (feet, bottom centre) and which way it faces. */
  feet: Point;
  facing: -1 | 1;
  /** The sucker's base (its mouth) and the sac (the weak point). */
  mouth: Point;
  sac: Point;
  /** Its hide: arrows snap on it, hooks clank off it. */
  hide: Box;
  /** Its world clock at the first drink, and between drinks. */
  firstDrink: number;
  drinkEvery: number;
  /** Swells after a drink (P1–P2); P3 is too full to. */
  bloats: boolean;
  /** Pieces (platforms, crates, switches, rings, posts) only in this phase. */
  layer: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
  /** Daily 49's banquet rules in place of the drink, lurch and bloat. */
  banquet?: LeechBanquetDef;
};

/**
 * Daily 49 · Leech's Banquet: its bites (at `firstDrink`, every
 * `drinkEvery`) skip ahead every clean, playing echo's recording instead of
 * lurching the world, and only a bite that drank from enough echoes gorges
 * the sac. You are never bitten.
 */
export type LeechBanquetDef = {
  /** Recording ticks a bite skips: those inputs never play. */
  skipTicks: number;
  /** Echoes a bite must drink from for the sac to gorge. */
  gorgeDrinks: number;
  /** The gorge: exposed from bite + `gorgeFrom` to bite + `gorgeTo`. */
  gorgeFrom: number;
  gorgeTo: number;
  /** The way it faces from each bite on (arrows from behind snap). */
  facing: Array<-1 | 1>;
  /**
   * Only an echo it drank from at that bite can burst the gorge: anyone
   * else's arrow (yours included) snaps.
   */
  mealsOnly: boolean;
  /** The sucker lies in the basin this long from each bite… */
  suckerTicks: number;
  /** …with its brass ring here, offered once this many seals are broken. */
  ring: Point;
  ringAfterSeals: number;
  /** Tie the ring to this post while it's offered: the Phase Break. */
  postId: string;
  /** Each bite spits a sand wave both ways along the floor. */
  wave: LeechWaveDef;
};

/** Daily 49's sand waves (lethal time-sand, `leechWaves`). */
export type LeechWaveDef = {
  /** Ticks after the bite it leaves the basin's centre (x), both ways. */
  delay: number;
  x: number;
  /** px per tick, its size, and the floor it runs along. */
  speed: number;
  width: number;
  height: number;
  floorY: number;
  /** It sinks into the walls here. */
  minX: number;
  maxX: number;
};

export type LeechMode = 'calm' | 'telegraph' | 'muzzled' | 'feeding';

export type LeechState = {
  phase: number;
  /** World ticks this phase (it stands still during a lurch). */
  clock: number;
  mode: LeechMode;
  /** The clock of the next drink. */
  nextDrink: number;
  /** The clock the telegraph (or muzzle) began. */
  modeAt: number;
  /** The sucker's target: -1 you, else the echo; -2 nobody. */
  target: number;
  /** Where the ring ends up once the sucker is out. */
  ringTo: Point;
  /** Lurch ticks left (the world stands still while > 0). */
  lurch: number;
  /** The sim tick the last drink landed, and how many it drank from. */
  drankAt: number;
  drankFrom: number;
  drinks: number;
  /** Gulps in the sac, and the clock its swelling ends. */
  gulps: number;
  bloatUntil: number;
  drankThisPhase: boolean;
  /** Whose chain muzzles it. */
  muzzledBy: number;
  sealsBroken: number;
  /** Seals taken by bloat hits this phase. */
  bloatSeals: number;
  staggerAt: number;
  staggerOwner: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 49: the way it faces now, and the echoes its last bite drank. */
  face: -1 | 1;
  meals: number[];
  /** Daily 49: this bite's sucker carries the brass ring. */
  ringOut: boolean;
};

export type LeechContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  /** Daily 49: a sand wave takes the runner. */
  sandRunner?: (reason: string) => void;
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's recording-drain power, if the Hourglass Leech runs it. */
export const leechPower = (level: LevelDef): RecordingDrainPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'recording-drain' && level.leech?.length ? p : null;
};

export const leechPhase = (
  level: LevelDef,
  phase: number
): LeechPhaseDef | null => level.leech?.[phase] ?? null;

export const isFinalLeechPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.leech?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates, plates, timer switches, rings and posts (plus what belongs to no
 * layer), and
 * the phase's quiver. Other chambers come back unchanged.
 */
export const leechPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const phases = level.leech;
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
    switches: level.switches.filter(keep),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.timerSwitches
      ? { timerSwitches: level.timerSwitches.filter(keep) }
      : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createLeechState = (
  level: LevelDef,
  segment: number
): LeechState | null => {
  const def = leechPhase(level, segment);
  if (!leechPower(level) || !def) return null;
  return {
    phase: segment,
    clock: 0,
    mode: 'calm',
    nextDrink: def.firstDrink,
    modeAt: -1,
    target: -2,
    ringTo: { ...def.mouth },
    lurch: 0,
    drankAt: -1000,
    drankFrom: 0,
    drinks: 0,
    gulps: 0,
    bloatUntil: -1,
    drankThisPhase: false,
    muzzledBy: -2,
    sealsBroken: 0,
    bloatSeals: 0,
    staggerAt: -1000,
    staggerOwner: -2,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    face: def.facing,
    meals: [],
    ringOut: false,
  };
};

// ── Reading its state ─────────────────────────────────────────────────────

/** The world stands still: a drink's lurch is playing. */
export const leechLurching = (state: SimulationState): boolean =>
  (state.leech?.lurch ?? 0) > 0;

/** How far the sucker is out, 0 → 1 (1 while muzzled). */
export const leechReach = (
  g: LeechState,
  power: RecordingDrainPower
): number =>
  g.mode === 'muzzled' || g.mode === 'feeding'
    ? 1
    : g.mode === 'telegraph'
      ? Math.min(1, (g.clock - g.modeAt) / Math.max(1, power.extendTicks))
      : 0;

/** The sucker ring: on its way out, at the end of its reach, or muzzled. */
export const leechRingPoint = (
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower
): Point => {
  const k = leechReach(g, power);
  return {
    x: def.mouth.x + (g.ringTo.x - def.mouth.x) * k,
    y: def.mouth.y + (g.ringTo.y - def.mouth.y) * k,
  };
};

/** Ticks of telegraph left before it drinks (null outside one). */
export const leechTelegraphLeft = (g: LeechState): number | null =>
  g.mode === 'telegraph' ? Math.max(0, g.nextDrink - g.clock) : null;

export const leechStaggered = (
  g: LeechState,
  power: RecordingDrainPower,
  loadout?: Loadout
): boolean =>
  g.clock - g.staggerAt <
  Math.round(power.staggerTicks * damageWindowMultiplier(loadout));

/** The white rim after a stagger. */
export const leechRim = (
  g: LeechState,
  power: RecordingDrainPower,
  loadout?: Loadout
): boolean => {
  const dur = Math.round(power.staggerTicks * damageWindowMultiplier(loadout));
  return (
    !leechStaggered(g, power, loadout) &&
    g.clock - g.staggerAt < dur + power.staggerCooldownTicks
  );
};

/** Its sac holds gulps from a drink (not yet faded). */
export const leechBloated = (g: LeechState): boolean =>
  g.gulps > 0 && g.clock < g.bloatUntil;

/** Daily 49: the sac is gorged (its window after the bite, not yet burst). */
export const leechGorged = (g: LeechState, b: LeechBanquetDef): boolean =>
  g.gulps > 0 &&
  g.mode === 'feeding' &&
  g.clock >= g.modeAt + b.gorgeFrom &&
  g.clock < g.modeAt + b.gorgeTo;

/**
 * Daily 49: the ring in the basin takes a hook (the shackle's moment): on
 * a bite that began with `ringAfterSeals` seals broken, while it drinks.
 */
export const leechRingOffered = (g: LeechState): boolean =>
  g.mode === 'feeding' && g.ringOut;

/** Muzzled, its sac bulges: P3 always, else once it has drunk this phase. */
export const leechMuzzleOpen = (g: LeechState, def: LeechPhaseDef): boolean =>
  g.mode === 'muzzled' &&
  (def.phaseBreak === 'coordinated' || g.drankThisPhase);

/** An arrow in the sac would land now (no stagger or rim, and exposed). */
export const leechExposed = (state: SimulationState): boolean => {
  const g = state.leech;
  const power = leechPower(state.level);
  const def = g ? leechPhase(state.level, g.phase) : null;
  if (!g || !power || !def || g.broken || g.defeated) return false;
  if (def.banquet) return leechGorged(g, def.banquet);
  if (
    leechStaggered(g, power, state.loadout) ||
    leechRim(g, power, state.loadout)
  ) {
    return false;
  }
  return leechBloated(g) || leechMuzzleOpen(g, def);
};

/** Ticks of choking left while muzzled. */
export const leechTetherLeft = (
  g: LeechState,
  power: RecordingDrainPower,
  loadout?: Loadout
): number =>
  g.mode === 'muzzled'
    ? Math.max(
        0,
        g.modeAt +
          Math.round(power.tetherTicks * tetherBonusMultiplier(loadout)) -
          g.clock
      )
    : 0;

/** Whose chain is on its ring (hooked or tied): their arrows snap. */
export const leechBinds = (state: SimulationState, owner: number): boolean =>
  shackleChains(state, LEECH_RING).some((c) => c.owner === owner);

/** An echo whose recording has run out (it will be drained at a drink). */
export const leechSpent = (state: SimulationState, idx: number): boolean => {
  const run = state.ghostRuns[idx];
  const clock = state.ghostClocks[idx] ?? state.ghostClock;
  return clock >= (run?.inputs.length ?? 0);
};

/** The share of an echo's recording still to play, 1 → 0 (its sand bar). */
export const leechSandLeft = (state: SimulationState, idx: number): number => {
  const len = state.ghostRuns[idx]?.inputs.length ?? 0;
  if (len <= 0) return 0;
  const clock = state.ghostClocks[idx] ?? state.ghostClock;
  return Math.max(0, Math.min(1, 1 - clock / len));
};

// ── Its turn ──────────────────────────────────────────────────────────────

/** Math.sqrt, not Math.hypot: hypot's rounding differs between engines. */
const dist = (a: Point, b: Point): number =>
  Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));

const inBox = (x: number, y: number, b: Box): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** The nearest live body to its mouth (echoes first on a tie, then you). */
const pickTarget = (
  state: SimulationState,
  def: LeechPhaseDef
): { idx: number; hand: Point } | null => {
  let best: { idx: number; hand: Point; d: number } | null = null;
  const consider = (a: ActorState, idx: number): void => {
    if (!a.alive) return;
    const hand = chainHand(a);
    const d = dist(def.mouth, hand);
    if (!best || d < best.d) best = { idx, hand, d };
  };
  state.ghosts.forEach((g) => consider(g, g.ghostIndex));
  consider(state.player, -1);
  return best;
};

/** A telegraph starts: it picks its target and where its ring will stop. */
const startTelegraph = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower
): void => {
  g.mode = 'telegraph';
  g.modeAt = g.clock;
  const target = pickTarget(state, def);
  g.target = target ? target.idx : -2;
  g.ringTo = { ...def.mouth };
  if (target) {
    const d = dist(def.mouth, target.hand);
    const reach = Math.max(
      0,
      Math.min(power.suckerReachPx, d - power.suckerStopPx)
    );
    if (d > 0) {
      g.ringTo = {
        x: def.mouth.x + ((target.hand.x - def.mouth.x) / d) * reach,
        y: def.mouth.y + ((target.hand.y - def.mouth.y) / d) * reach,
      };
    }
  }
  state.events.push(`leech-telegraph:${g.target}`);
};

/** Tears away every held (untied) chain on its ring. */
const tearHeld = (state: SimulationState): void => {
  for (const c of shackleChains(state, LEECH_RING)) {
    if (c.phase !== 'attached') continue;
    state.events.push(`leech-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

/**
 * The drink: spent echoes are drained to sand; every other body (live
 * echoes and you) lurches; the sac swells a gulp per body (P1–P2).
 */
const drink = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower,
  ctx: LeechContext
): void => {
  tearHeld(state);
  let drankFrom = 0;
  state.ghosts.forEach((ghost, i) => {
    if (!ghost.alive) return;
    if (leechSpent(state, i)) {
      ctx.endClone(ghost, 'drained');
      state.events.push(`clone-drained:${i}`);
      return;
    }
    drankFrom += 1;
  });
  if (state.player.alive) drankFrom += 1;
  g.mode = 'calm';
  g.modeAt = g.clock;
  g.nextDrink += def.drinkEvery;
  g.drinks += 1;
  g.drankAt = state.tick;
  g.drankFrom = drankFrom;
  if (drankFrom > 0) {
    g.lurch = power.lurchTicks;
    g.drankThisPhase = true;
  }
  state.events.push(`leech-drink:${drankFrom}`);
  if (def.bloats && drankFrom > 0) {
    g.gulps = drankFrom;
    g.bloatUntil = g.clock + 1 + power.bloatTicks;
    state.events.push(`leech-bloat:${drankFrom}`);
  }
};

/** Its ring tied during the telegraph: the drink is off, it chokes. */
const muzzle = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  owner: number
): void => {
  g.mode = 'muzzled';
  g.modeAt = g.clock;
  g.muzzledBy = owner;
  g.nextDrink += def.drinkEvery;
  state.events.push(`leech-muzzled:${owner}`);
};

/** Muzzled: it strains on the chain and rips free when its tether runs out. */
const stepMuzzle = (
  state: SimulationState,
  g: LeechState,
  power: RecordingDrainPower
): void => {
  const tied = shackleChains(state, LEECH_RING).find((c) => c.phase === 'tied');
  const left = leechTetherLeft(g, power, state.loadout);
  if (!tied || left <= 0) {
    if (tied) {
      state.events.push(`leech-ripped:${tied.owner}`);
      snapChain(state, tied, 'tension');
    }
    tearHeld(state);
    g.mode = 'calm';
    g.modeAt = g.clock;
    g.muzzledBy = -2;
    state.events.push('leech-unmuzzled');
    return;
  }
  if (left <= power.strainShowTicks) strainChain(tied);
};

const stagger = (
  state: SimulationState,
  g: LeechState,
  owner: number
): void => {
  g.staggerAt = g.clock;
  g.staggerOwner = owner;
  g.gulps = 0;
  state.events.push(`leech-stagger:${owner}:${g.sealsBroken}`);
};

const phaseBreak = (state: SimulationState, g: LeechState): void => {
  if (!isFinalLeechPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: the sac bursts, the Hourglass cracks, the vault door opens.
  g.defeated = true;
  g.defeatedAt = state.tick;
  state.events.push('leech-defeated');
};

/** A Stun Arrow reaches the sac: a burst gulp, a muzzled hit, or a snap. */
const hitSac = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower,
  shot: ShotState
): void => {
  const owner = shot.owner;
  const snap = (reason: string): void => {
    state.events.push(`leech-snap:${reason}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`);
  };
  if (shot.kind !== 'stun') {
    snap('hide');
    return;
  }
  if (leechBinds(state, owner)) {
    snap('bound');
    return;
  }
  const t = g.clock;
  if (leechStaggered(g, power, state.loadout)) {
    // P3: a second actor's hit inside the window is a coordinated strike.
    if (
      def.phaseBreak === 'coordinated' &&
      g.mode === 'muzzled' &&
      t - g.staggerAt <= power.coordinatedWindowTicks &&
      owner !== g.staggerOwner
    ) {
      g.sealsBroken = def.seals;
      state.events.push(`leech-strike:${owner}:${g.staggerOwner}`);
      phaseBreak(state, g);
      return;
    }
    snap('staggered');
    return;
  }
  if (leechRim(g, power, state.loadout)) {
    snap('rim');
    return;
  }
  if (leechMuzzleOpen(g, def)) {
    if (def.phaseBreak === 'coordinated') {
      // The first of the pair: it reels, and the window opens.
      stagger(state, g, owner);
      return;
    }
    g.sealsBroken = def.seals;
    stagger(state, g, owner);
    phaseBreak(state, g);
    return;
  }
  if (leechBloated(g)) {
    g.gulps -= 1;
    const allowance =
      def.phaseBreak === 'arrow' ? def.seals : Math.max(0, def.seals - 2);
    if (g.bloatSeals < allowance) {
      g.bloatSeals += 1;
      g.sealsBroken = Math.min(def.seals, g.sealsBroken + 1);
    }
    state.events.push(`leech-burst:${owner}:${g.sealsBroken}:${g.gulps}`);
    if (def.phaseBreak === 'arrow' && g.sealsBroken >= def.seals) {
      stagger(state, g, owner);
      phaseBreak(state, g);
      return;
    }
    if (g.gulps <= 0) stagger(state, g, owner);
    return;
  }
  snap(g.mode === 'muzzled' ? 'dry' : 'shut');
};

/** Arrows at it: the sac (within its radius) first, then its hide. */
const stepArrows = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower
): void => {
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    if (g.broken || g.defeated) {
      kept.push(shot);
      continue;
    }
    if (dist(shot, def.sac) <= power.sacRadius) {
      hitSac(state, g, def, power, shot);
      continue;
    }
    if (inBox(shot.x, shot.y, def.hide)) {
      state.events.push(`leech-snap:hide:${shot.owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
      continue;
    }
    kept.push(shot);
  }
  state.shots = kept;
};

/** Publishes its ring (while the sucker is out) and its clanking hide. */
const publish = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  power: RecordingDrainPower
): void => {
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  const points: ShacklePoint[] = [];
  if (g.mode === 'telegraph' || g.mode === 'muzzled') {
    const ring = leechRingPoint(g, def, power);
    points.push({
      id: LEECH_RING,
      x: ring.x,
      y: ring.y,
      hookable:
        g.mode === 'telegraph' &&
        leechReach(g, power) >= 1 &&
        shackleChains(state, LEECH_RING).length === 0,
    });
  }
  points.push({
    id: LEECH_BODY,
    x: def.hide.x + def.hide.w / 2,
    y: def.hide.y + def.hide.h / 2,
    hookable: false,
    catchBox: def.hide,
  });
  state.shackles = points;
};

// ── Daily 49 · the banquet ────────────────────────────────────────────────

const ECHO_MARKS = new WeakMap<LevelDef, number[]>();

/**
 * Daily 49: where each bite lands on an echo's own recording clock (the
 * first input it skips), for an echo that is food at every bite. While you
 * record, your tick is that clock, so this is when your echo will be bitten
 * (the doc's notched recording bar). Freezes come from the afterimage.
 */
export const leechEchoBiteMarks = (level: LevelDef): number[] => {
  const hit = ECHO_MARKS.get(level);
  if (hit) return hit;
  const def = leechPhase(level, 0);
  const b = def?.banquet;
  const marks: number[] = [];
  if (def && b && def.drinkEvery > 0) {
    const freeze = level.boss?.afterimage;
    const bites = 4;
    const last = def.firstDrink + (bites - 1) * def.drinkEvery;
    let clock = 0;
    for (let t = 0; t <= last; t += 1) {
      if (!freeze || !afterimageFreezes(freeze, t)) clock += 1;
      if (t >= def.firstDrink && (t - def.firstDrink) % def.drinkEvery === 0) {
        marks.push(clock);
        clock += b.skipTicks;
      }
    }
  }
  ECHO_MARKS.set(level, marks);
  return marks;
};

/** The world clock of its latest bite (null before the first). */
const lastBite = (g: LeechState, def: LeechPhaseDef): number | null =>
  g.drinks > 0 ? def.firstDrink + (g.drinks - 1) * def.drinkEvery : null;

/**
 * Daily 49: the sand waves rolling now, as boxes on the floor. Each bite
 * spits one each way from the basin's centre after its delay; they run to
 * the walls. None once it is beaten.
 */
export const leechWaves = (state: SimulationState): Box[] => {
  const g = state.leech;
  const def = g ? leechPhase(state.level, g.phase) : null;
  const b = def?.banquet;
  if (!g || !def || !b || g.broken || g.defeated) return [];
  const at = lastBite(g, def);
  if (at === null) return [];
  const w = b.wave;
  const run = g.clock - (at + w.delay);
  if (run < 0) return [];
  const d = run * w.speed;
  const top = w.floorY - w.height;
  const out: Box[] = [];
  const west = w.x - d - w.width;
  if (west + w.width > w.minX) {
    out.push({ x: Math.max(w.minX, west), y: top, w: w.width, h: w.height });
  }
  const east = w.x + d;
  if (east < w.maxX) {
    out.push({
      x: east,
      y: top,
      w: Math.min(w.width, w.maxX - east),
      h: w.height,
    });
  }
  return out;
};

const touchesWave = (a: ActorState, waves: Box[]): boolean =>
  waves.some(
    (w) =>
      a.x < w.x + w.w &&
      a.x + ACTOR_W > w.x &&
      a.y < w.y + w.h &&
      a.y + ACTOR_H > w.y
  );

/** A bite: every clean, playing echo skips ahead; enough of them gorge it. */
const bite = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  b: LeechBanquetDef
): void => {
  const meals: number[] = [];
  state.ghosts.forEach((ghost, i) => {
    // Stalled, corrupted, dead and spent echoes are no food.
    if (!ghost.alive || ghost.strain !== 'none' || ghost.hijack) return;
    const len = state.ghostRuns[i]?.inputs.length ?? 0;
    const clock = state.ghostClocks[i] ?? state.ghostClock;
    if (clock >= len) return;
    state.ghostClocks[i] = Math.min(len, clock + b.skipTicks);
    meals.push(i);
    state.events.push(`leech-bite:${i}`);
  });
  g.face = b.facing[g.drinks] ?? def.facing;
  g.mode = 'feeding';
  g.modeAt = g.clock;
  g.nextDrink += def.drinkEvery;
  g.drinks += 1;
  g.drankAt = state.tick;
  g.drankFrom = meals.length;
  g.meals = meals;
  g.ringOut = g.sealsBroken >= b.ringAfterSeals;
  state.events.push(`leech-drink:${meals.length}`);
  if (meals.length >= b.gorgeDrinks) {
    g.gulps = 1;
    g.bloatUntil = g.clock + b.gorgeTo;
    g.drankThisPhase = true;
    state.events.push(`leech-gorge:${meals.length}`);
  } else {
    g.gulps = 0;
    state.events.push(`leech-hungry:${meals.length}`);
  }
};

/** Arrows at the banquet's sac: a seal only from the front, gorged, by a meal. */
const banquetArrows = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  b: LeechBanquetDef,
  power: RecordingDrainPower
): void => {
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    const owner = shot.owner;
    const snap = (reason: string): void => {
      state.events.push(`leech-snap:${reason}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
    };
    if (dist(shot, def.sac) <= power.sacRadius) {
      // It faces `face`: an arrow flying the same way hits its back.
      if (shot.kind !== 'stun') snap('hide');
      else if (Math.sign(shot.vx) === g.face) snap('back');
      else if (!leechGorged(g, b)) snap('shut');
      else if (b.mealsOnly && !g.meals.includes(owner)) snap('stranger');
      else {
        g.gulps = 0;
        g.sealsBroken = Math.min(def.seals, g.sealsBroken + 1);
        state.events.push(`leech-burst:${owner}:${g.sealsBroken}:0`);
        stagger(state, g, owner);
      }
      continue;
    }
    if (inBox(shot.x, shot.y, def.hide)) {
      snap('hide');
      continue;
    }
    kept.push(shot);
  }
  state.shots = kept;
};

/**
 * Daily 49: the telegraph, the bite, the gorge and its arrows, the sucker
 * in the basin (its ring tied to the post is the Phase Break), and the sand
 * waves. Pure in the phase clock and the run's state.
 */
const stepBanquet = (
  state: SimulationState,
  g: LeechState,
  def: LeechPhaseDef,
  b: LeechBanquetDef,
  power: RecordingDrainPower,
  ctx: LeechContext
): void => {
  if (g.mode === 'feeding' && g.clock >= g.modeAt + b.suckerTicks) {
    tearHeld(state);
    g.mode = 'calm';
    g.modeAt = g.clock;
    state.events.push('leech-sucker-up');
  }
  if (g.mode === 'calm' && g.clock === g.nextDrink - power.telegraph) {
    g.mode = 'telegraph';
    g.modeAt = g.clock;
    g.target = -2;
    g.ringTo = { ...b.ring };
    state.events.push('leech-telegraph:-2');
  }
  if (leechRingOffered(g)) {
    const tied = shackleChains(state, LEECH_RING).find(
      (c) =>
        c.phase === 'tied' && c.tie?.kind === 'post' && c.tie.id === b.postId
    );
    if (tied) {
      state.events.push(`leech-shackled:${tied.owner}`);
      g.sealsBroken = def.seals;
      stagger(state, g, tied.owner);
      phaseBreak(state, g);
      state.shackles = [];
      return;
    }
  }
  banquetArrows(state, g, def, b, power);
  if (g.mode === 'telegraph' && g.clock >= g.nextDrink) bite(state, g, def, b);
  if (g.gulps > 0 && g.clock + 1 >= g.bloatUntil) {
    g.gulps = 0;
    state.events.push('leech-bloat-end');
  }
  const waves = leechWaves(state);
  if (waves.length > 0) {
    state.ghosts.forEach((ghost, i) => {
      if (!ghost.alive || !touchesWave(ghost, waves)) return;
      ctx.endClone(ghost, 'lost');
      state.events.push(`clone-sanded:${i}`);
    });
    if (state.player.alive && touchesWave(state.player, waves)) {
      ctx.sandRunner?.('Swept away by the Leech’s sand!');
      if (state.status !== 'running') return;
    }
  }
  const points: ShacklePoint[] = [];
  if (g.mode === 'telegraph' || g.mode === 'feeding') {
    const ring = leechRingPoint(g, def, power);
    points.push({
      id: LEECH_RING,
      x: ring.x,
      y: ring.y,
      hookable:
        leechRingOffered(g) && shackleChains(state, LEECH_RING).length === 0,
    });
  }
  points.push({
    id: LEECH_BODY,
    x: def.hide.x + def.hide.w / 2,
    y: def.hide.y + def.hide.h / 2,
    hookable: false,
    catchBox: def.hide,
  });
  state.shackles = points;
  g.clock += 1;
};

/**
 * The Leech's turn, after every body, chain and arrow moved this tick: its
 * muzzle, its telegraph and the tie that cancels a drink, arrows at its
 * sac, the drink (drain, lurch, bloat), and its ring for the chain. It
 * doesn't run during a lurch (`leechLurchTick`): it is part of the world.
 */
export const stepLeech = (state: SimulationState, ctx: LeechContext): void => {
  const g = state.leech;
  const power = leechPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = leechPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  if (def.banquet) {
    stepBanquet(state, g, def, def.banquet, power, ctx);
    return;
  }
  if (g.mode === 'muzzled') stepMuzzle(state, g, power);
  if (
    g.mode === 'calm' &&
    !leechStaggered(g, power, state.loadout) &&
    g.clock === g.nextDrink - power.telegraph
  ) {
    startTelegraph(state, g, def, power);
  }
  if (g.mode === 'telegraph') {
    const tied = shackleChains(state, LEECH_RING).find(
      (c) => c.phase === 'tied'
    );
    if (tied) muzzle(state, g, def, tied.owner);
  }
  stepArrows(state, g, def, power);
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  if (g.clock >= g.nextDrink) {
    if (g.mode === 'telegraph') {
      drink(state, g, def, power, ctx);
    } else {
      // Staggered through its telegraph: it skips this drink.
      g.nextDrink += def.drinkEvery;
    }
  }
  if (g.gulps > 0 && g.clock + 1 >= g.bloatUntil) {
    g.gulps = 0;
    state.events.push('leech-bloat-end');
  }
  publish(state, g, def, power);
  g.clock += 1;
};

/**
 * A lurch tick: called by the simulation after every body moved. While the
 * Leech's lurch runs, the rest of the world stands still: it counts the
 * lurch down, ends the tick and says so (the simulation then returns).
 */
export const leechLurchTick = (state: SimulationState): boolean => {
  const g = state.leech;
  if (!g || g.lurch <= 0) return false;
  g.lurch -= 1;
  if (g.lurch === 0) state.events.push('leech-lurch-end');
  state.tick += 1;
  if (state.tick % 6 === 0) {
    state.recordedKeyframes.push({
      tick: state.tick,
      x: Math.round(state.player.x),
      y: Math.round(state.player.y),
    });
  }
  return true;
};

/** The vault door opens once it is defeated (last phase). */
export const leechExitOpen = (g: LeechState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type LeechWait = {
  until:
    | 'telegraph'
    | 'hookable'
    | 'bloated'
    | 'exposed'
    | 'muzzled'
    | 'staggered'
    | 'lurch'
    | 'calm';
};

/** Whether a `waitForLeech` waypoint is done. */
export const leechWaitDone = (sim: SimulationState, w: LeechWait): boolean => {
  const g = sim.leech;
  const power = leechPower(sim.level);
  if (!g || !power) return true;
  switch (w.until) {
    case 'telegraph':
      return g.mode === 'telegraph';
    case 'hookable':
      return Boolean(sim.shackles?.find((s) => s.id === LEECH_RING)?.hookable);
    case 'bloated':
      return g.lurch === 0 && leechBloated(g);
    case 'exposed':
      return g.lurch === 0 && leechExposed(sim);
    case 'muzzled':
      return g.mode === 'muzzled';
    case 'staggered':
      return leechStaggered(g, power, sim.loadout);
    case 'lurch':
      return g.lurch > 0;
    case 'calm':
      return g.lurch === 0 && g.mode === 'calm';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const leechSealCount = (level: LevelDef): number =>
  (level.leech ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const leechSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.leech;
  if (!g) return [];
  return (state.level.leech ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const leechBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.leech;
  const power = leechPower(state.level);
  const def = g ? leechPhase(state.level, g.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !power || !def) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Shattered')
      : say('vulnerable', 'The Hourglass breaks · to the vault door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  const b = def.banquet;
  if (b) {
    // Daily 49: the bite clock, the gorge (and its side), the shackle.
    const left = g.nextDrink - power.telegraph - g.clock;
    const side = g.face < 0 ? 'west' : 'east';
    // While you record, when the echo you're recording will be bitten.
    const mark = leechEchoBiteMarks(state.level).find((m) => m >= state.tick);
    const echo =
      mark === undefined
        ? ''
        : ` · your echo’s bite in ${secs(mark - state.tick)}s`;
    if (leechGorged(g, b)) {
      return say('vulnerable', `Gorged · facing ${side} · its meals shoot!`);
    }
    if (leechRingOffered(g)) {
      return say(
        'vulnerable',
        `Drinking · its ring lies in the basin · ${secs(g.modeAt + b.suckerTicks - g.clock)}s`
      );
    }
    if (g.mode === 'feeding') {
      return say(
        'windup',
        `Drinking · ${g.drankFrom}/${b.gorgeDrinks} meals${echo}`
      );
    }
    if (g.mode === 'telegraph') {
      return say('windup', `Bite in ${secs(g.nextDrink - g.clock)}s${echo}`);
    }
    return say(
      'calm',
      `Seals ${g.sealsBroken}/${def.seals} · next bite in ${secs(left)}s${echo}`
    );
  }
  if (g.lurch > 0) return say('windup', `Drinking · the world stands still`);
  if (leechStaggered(g, power, state.loadout)) {
    return say('vulnerable', 'Reeling');
  }
  if (g.mode === 'muzzled') {
    const left = secs(leechTetherLeft(g, power, state.loadout));
    return leechMuzzleOpen(g, def)
      ? say(
          'vulnerable',
          def.phaseBreak === 'coordinated'
            ? `Muzzled · ${left}s · two arrows at once`
            : `Muzzled · ${left}s · shoot the sac`
        )
      : say('calm', `Muzzled · ${left}s · it hasn’t drunk yet`);
  }
  if (g.mode === 'telegraph') {
    return say('windup', `Drink in ${secs(g.nextDrink - g.clock)}s`);
  }
  if (leechBloated(g) && !leechRim(g, power, state.loadout)) {
    return say(
      'vulnerable',
      `Swollen · ${g.gulps} gulp${g.gulps === 1 ? '' : 's'} · ${secs(g.bloatUntil - g.clock)}s`
    );
  }
  if (leechRim(g, power, state.loadout)) return say('calm', 'Rimmed white');
  return say(
    'calm',
    `Next drink in ${secs(g.nextDrink - power.telegraph - g.clock)}s`
  );
};
