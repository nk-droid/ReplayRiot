import { bindsOn, isBind } from './bind';
import {
  bossPhaseAt,
  IRONCHAIN_GAOLER,
  LAGWARDEN,
  MIRROR_MATRON,
  type BossPhase,
  type BossPlacement,
  type MirrorPower,
  type RepriseBossPower,
} from './bosses';
import {
  shackleChains,
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import {
  aimedAt,
  GAOLER_FLAIL_RINGS,
  gaolerBox,
  gaolerKeyhole,
} from './gaoler';
import { timeStopCycle } from './lagwarden';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import {
  backFaceExposed,
  freshMatronState,
  matronMode,
  matronReeling,
  matronShotHitOn,
  stepMatronOn,
  type MatronPhaseDef,
  type MatronState,
} from './mirrorMatron';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 146 · Wardens' Reprise (the Sovereign's Throne). Three wardens the
 * runner has beaten, replayed from the Sovereign's memory: the Lagwarden
 * (stage 16), the Ironchain Gaoler (44) and the Mirror Matron (73), one per
 * screen, then all three in phase 4. Each solo phase is 1 ordinary seal and
 * a 2-seal Break that needs a tool the warden never faced; phase 4's three
 * seals need an encore. Spec: plans/campaign/stages/stage_146.md and
 * bosses/wardens-reprise.md. The power is `reprise` (`bosses.ts`); each
 * warden reuses its own module:
 *
 * - **The Lagwarden** keeps his `clone-freeze` clock (`LAGWARDEN`, read with
 *   `bossPhaseAt` / `timeStopCycle`): echoes are held 90 ticks, then every
 *   300 a 60-tick wind-up and a 60-tick stop freezes them (they hang, solid,
 *   and their recordings wait). Reprise rules: his **dial** (weak point)
 *   glows through each wind-up; a level Stun or Heavy Arrow there staggers
 *   him (ordinary seal) and cancels that stop. Slanted arrows glance off its
 *   face: it must be struck square. His **lantern-wrist cuff** shows in each
 *   wind-up; tied (to a post) when the stop lands, the stop **rebounds**: he
 *   freezes himself while the tie holds, up to the tether time (90; 180 with
 *   Tempered Links), the echoes run on, and the dial takes the Break (no
 *   armour after it: he can't stagger frozen). Untied hooks are shaken off
 *   after 20 ticks. A **lantern sweep** (36-tick telegraph) kills you and
 *   shoots echoes within 120 px in front of him.
 * - **The Gaoler** (`IRONCHAIN_GAOLER`'s body and keyhole, `gaoler.ts`'s
 *   ring ids and keyhole aim): both flail heads slam on two fixed spots on
 *   a clock (45-tick telegraph, ±40 px lethal), rest 45 ticks with their
 *   rings hookable, then reel back over 15 unless anchored. A head tied to a
 *   post, or bound by a Bind, is anchored; both anchored open the keyhole to
 *   any arrow, from an archer whose chain isn't on him (a Bind looped through
 *   both his flails is world-owned: its maker is free). **Shears:** 60 ticks
 *   after a chain is tied to a post within 360 px he cuts it (the cut-line
 *   flashes the last 36). He can't shear a Bind through his own flails; he
 *   rips it free after 180. Two post ties: ordinary seal; the Bind: Break.
 * - **The Matron** is `mirrorMatron.ts` run on her own state (Reflections,
 *   gaze, Shard Volley, the Waltz): her back face takes Stun or Heavy, and
 *   her heartglass only a Heavy Arrow (Resonance snaps off it now).
 * - **Encore** (phase 4): a weak-point hit only staggers; the dial, the
 *   keyhole and the back face hit within 60 ticks of each other break all
 *   three seals at once and the memories are gone (the stair door opens).
 *
 * The wardens never hurt each other, can't be corrupted and pass bodies
 * through. Every rule is a pure function of the phase tick and the bodies,
 * so the server replays a clear exactly.
 */

export type RepriseWarden = 'lagwarden' | 'gaoler' | 'matron';

/** One phase of the fight (one segment). */
export type ReprisePhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** The Lagwarden's mark (feet) and facing. */
  lagwarden?: { x: number; feet: number; faceLeft: boolean };
  /** The Gaoler's mark (body centre, feet), his two flail spots, his slams. */
  gaoler?: {
    x: number;
    feet: number;
    spots: [number, number];
    slam: { first: number; every: number };
  };
  /** The Matron's mark (her dais top), her volley clock and her Waltz. */
  matron?: {
    x: number;
    feet: number;
    openingTicks: number;
    firstWindup: number;
    every: number;
    waltz?: { first: number; every: number };
  };
  /** How the phase's Break lands. */
  breakHit: 'rebound-freeze' | 'bound-flails' | 'heavy-heartglass' | 'encore';
  /** Platforms, crates and posts that exist only in this phase. */
  layer: string[];
  quiver?: QuiverDef;
};

export type RepriseLag = {
  x: number;
  feet: number;
  faceLeft: boolean;
  /** Cycles whose stop a dial stagger cancelled, and those that rebounded. */
  cancelled: number[];
  rebounded: number[];
  /** He is frozen by his own stop until this tick (exclusive). */
  frozenUntil: number;
  armouredUntil: number;
  staggerAt: number;
  /** The lantern sweep's telegraph began (-1: none), and its cooldown. */
  sweepAt: number;
  sweepReadyAt: number;
  /** Ticks each untied hook has hung on his cuff. */
  shake: Record<number, number>;
};

export type RepriseHeadMode = 'hand' | 'windup' | 'rest' | 'anchored' | 'reel';

export type RepriseGaoler = {
  x: number;
  feet: number;
  spots: [number, number];
  heads: Array<{ mode: RepriseHeadMode; modeAt: number }>;
  /** Tied chains in shear reach: chain id → the tick it was tied. */
  ties: Record<number, number>;
  /** Binds through both flails: chain id → the tick it formed. */
  binds: Record<number, number>;
  staggerAt: number;
  armouredUntil: number;
};

export type RepriseSlot = 'dial' | 'keyhole' | 'back';

export type RepriseState = {
  phase: number;
  /** This phase's ordinary seal and its Break (phases 1–3). */
  ordinary: boolean;
  broke: boolean;
  lag: RepriseLag | null;
  gaoler: RepriseGaoler | null;
  matron: MatronState | null;
  /** Phase 4: the last hit on each weak point (-1: none). */
  encore: Record<RepriseSlot, number>;
  cleared: boolean;
  defeated: boolean;
  defeatedAt: number;
};

export type RepriseContext = {
  actorWidth: number;
  actorHeight: number;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Exclude<Strain, 'none'>) => void;
  purify: (idx: number) => void;
  solidPlatforms: readonly PlatformDef[];
};

/** The cuff on his lantern wrist (a chain shackle point). */
export const REPRISE_CUFF = 'reprise-cuff';
export const REPRISE_LAG_BODY = 'reprise-lag-body';
export const REPRISE_GAOLER_BODY = 'reprise-gaoler-body';
/** Seals per phase (1 + a 2-seal Break; phase 4's encore is 3). */
export const REPRISE_PHASE_SEALS = 3;

type Box = { x: number; y: number; w: number; h: number };

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's reprise power, if Wardens' Reprise runs it. */
export const reprisePower = (level: LevelDef): RepriseBossPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'reprise' && level.reprise?.length ? p : null;
};

export const reprisePhase = (
  level: LevelDef,
  phase: number
): ReprisePhaseDef | null => level.reprise?.[phase] ?? null;

export const isFinalReprisePhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.reprise?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates and posts (plus what belongs to no layer), and its quiver.
 */
export const reprisePhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.reprise;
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
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

/** The Lagwarden's placement on his mark (his `clone-freeze` clock). */
export const repriseLagPlacement = (
  lag: Pick<RepriseLag, 'x' | 'feet' | 'faceLeft'>,
  power: RepriseBossPower
): BossPlacement => ({
  boss: LAGWARDEN,
  x: lag.x,
  y: lag.feet,
  height: power.lag.height,
  faceLeft: lag.faceLeft,
});

const matronCache = new WeakMap<
  ReprisePhaseDef,
  { def: MatronPhaseDef; power: MirrorPower }
>();

/** Her phase def and power for `mirrorMatron.ts` (axis on her mark). */
export const repriseMatron = (
  def: ReprisePhaseDef,
  power: RepriseBossPower
): { def: MatronPhaseDef; power: MirrorPower } | null => {
  const m = def.matron;
  if (!m) return null;
  const hit = matronCache.get(def);
  if (hit) return hit;
  const out = {
    def: {
      rule: def.rule,
      seals: REPRISE_PHASE_SEALS,
      phaseBreak:
        def.breakHit === 'heavy-heartglass'
          ? ({ kind: 'heart' } as const)
          : ({ kind: 'pool', pool: '' } as const),
      floorY: m.feet,
      openingTicks: m.openingTicks,
      cycleTicks: m.every,
      firstWindup: m.firstWindup,
      ...(m.waltz ? { waltz: m.waltz } : {}),
      pools: [],
      balconies: [],
      backArrows: ['stun', 'heavy'],
      heartArrow: 'heavy',
    } satisfies MatronPhaseDef,
    power: {
      ...MIRROR_MATRON.power,
      axisX: m.x,
      feetY: m.feet,
      staggerCooldownTicks: power.armourTicks,
    },
  };
  matronCache.set(def, out);
  return out;
};

export const createRepriseState = (
  level: LevelDef,
  segment: number,
  ghostCount: number
): RepriseState | null => {
  const def = reprisePhase(level, segment);
  const power = reprisePower(level);
  if (!def || !power) return null;
  const spawn = level.segments?.[segment]?.spawn ?? level.spawn;
  const mm = repriseMatron(def, power);
  return {
    phase: segment,
    ordinary: false,
    broke: false,
    lag: def.lagwarden
      ? {
          ...def.lagwarden,
          cancelled: [],
          rebounded: [],
          frozenUntil: -1,
          armouredUntil: -1,
          staggerAt: -1000,
          sweepAt: -1,
          sweepReadyAt: 0,
          shake: {},
        }
      : null,
    gaoler: def.gaoler
      ? {
          x: def.gaoler.x,
          feet: def.gaoler.feet,
          spots: def.gaoler.spots,
          heads: [
            { mode: 'hand', modeAt: 0 },
            { mode: 'hand', modeAt: 0 },
          ],
          ties: {},
          binds: {},
          staggerAt: -1000,
          armouredUntil: -1,
        }
      : null,
    matron: mm
      ? freshMatronState(mm.def, mm.power, segment, ghostCount, spawn.x)
      : null,
    encore: { dial: -1, keyhole: -1, back: -1 },
    cleared: false,
    defeated: false,
    defeatedAt: -1,
  };
};

const live = (r: RepriseState): boolean => !r.cleared && !r.defeated;

// ── The Lagwarden, remembered ─────────────────────────────────────────────

/** His clock this tick (opening, calm, wind-up, stop). */
export const lagPhaseAt = (
  lag: RepriseLag,
  power: RepriseBossPower,
  tick: number
): BossPhase => bossPhaseAt(repriseLagPlacement(lag, power), tick);

const lagCycle = (
  lag: RepriseLag,
  power: RepriseBossPower,
  tick: number
): number => timeStopCycle(repriseLagPlacement(lag, power), tick);

/** He is frozen by his own rebounding stop. */
export const lagSelfFrozen = (lag: RepriseLag, tick: number): boolean =>
  tick < lag.frozenUntil;

/** A wind-up whose stop is still coming (not cancelled by a stagger). */
export const lagWindingUp = (
  lag: RepriseLag,
  power: RepriseBossPower,
  tick: number
): boolean =>
  lagPhaseAt(lag, power, tick).kind === 'windup' &&
  !lag.cancelled.includes(lagCycle(lag, power, tick));

/** His dial takes a hit now (gold): a live wind-up, or his own freeze. */
export const lagDialExposed = (
  lag: RepriseLag,
  power: RepriseBossPower,
  tick: number
): boolean =>
  tick >= lag.armouredUntil &&
  (lagSelfFrozen(lag, tick) || lagWindingUp(lag, power, tick));

/** The weak point and the shackle point, from his mark. */
export const lagDial = (lag: RepriseLag, power: RepriseBossPower): Point => ({
  x: lag.x,
  y: lag.feet - power.lag.dial.up,
});

export const lagCuff = (lag: RepriseLag, power: RepriseBossPower): Point => ({
  x: lag.x + (lag.faceLeft ? -1 : 1) * power.lag.cuff.ahead,
  y: lag.feet - power.lag.cuff.up,
});

export const lagBox = (lag: RepriseLag, power: RepriseBossPower): Box => ({
  x: lag.x - power.lag.body.w / 2,
  y: lag.feet - power.lag.body.h,
  w: power.lag.body.w,
  h: power.lag.body.h,
});

/** The lantern sweep's reach: in front of his coat, and his coat. */
export const lagSweepBox = (lag: RepriseLag, power: RepriseBossPower): Box => {
  const half = power.lag.body.w / 2;
  const reach = power.lag.sweep.reach;
  return {
    x: lag.faceLeft ? lag.x - half - reach : lag.x - half,
    y: lag.feet - power.lag.height,
    w: reach + half * 2,
    h: power.lag.height,
  };
};

/** The cuff shows through a live wind-up and while his own stop holds him. */
export const lagCuffShows = (
  lag: RepriseLag,
  power: RepriseBossPower,
  tick: number
): boolean => lagSelfFrozen(lag, tick) || lagWindingUp(lag, power, tick);

const cuffTied = (state: SimulationState): boolean =>
  shackleChains(state, REPRISE_CUFF).some((c) => c.phase === 'tied') ||
  bindsOn(state, 'shackle', REPRISE_CUFF).length > 0;

/**
 * The Lagwarden holds every echo still: his opening hold and every stop
 * that wasn't cancelled or rebounded. Read by the echo loop
 * (`simulation.ts`) in place of `clonesFrozenAt`.
 */
export const repriseFreezesEchoes = (state: SimulationState): boolean => {
  const r = state.reprise;
  const power = reprisePower(state.level);
  const lag = r?.lag;
  if (!r || !lag || !power || !live(r)) return false;
  const now = lagPhaseAt(lag, power, state.tick).kind;
  if (now === 'opening') return true;
  if (now !== 'stop') return false;
  const k = lagCycle(lag, power, state.tick);
  return !lag.cancelled.includes(k) && !lag.rebounded.includes(k);
};

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState, ctx: RepriseContext): Box => ({
  x: a.x,
  y: a.y,
  w: ctx.actorWidth,
  h: ctx.actorHeight,
});

/** Kills whoever overlaps the box: you fail, an echo is shot. */
const killIn = (
  state: SimulationState,
  ctx: RepriseContext,
  box: Box,
  reason: string
): void => {
  for (const ghost of state.ghosts) {
    if (!ghost.alive || !overlaps(actorBox(ghost, ctx), box)) continue;
    ctx.endClone(ghost, 'shot');
    if (!ghost.alive)
      state.events.push(`clone-shot:${ghost.ghostIndex}:reprise`);
  }
  if (state.player.alive && overlaps(actorBox(state.player, ctx), box)) {
    ctx.failRun('reprise', reason);
  }
};

const someoneIn = (
  state: SimulationState,
  ctx: RepriseContext,
  box: Box
): boolean =>
  [state.player, ...state.ghosts].some(
    (a) => a.alive && overlaps(actorBox(a, ctx), box)
  );

const stepLag = (
  state: SimulationState,
  lag: RepriseLag,
  power: RepriseBossPower,
  ctx: RepriseContext
): void => {
  const t = state.tick;
  // His own stop holds him only while his wrist stays tied.
  if (lagSelfFrozen(lag, t) && !cuffTied(state)) {
    lag.frozenUntil = t;
  }
  // His own stop runs out: he tears the tie off his wrist.
  if (lag.frozenUntil === t) {
    for (const c of shackleChains(state, REPRISE_CUFF)) {
      snapChain(state, c, 'tension');
    }
    for (const c of bindsOn(state, 'shackle', REPRISE_CUFF)) {
      snapChain(state, c, 'tension');
    }
    state.events.push('reprise-thaw');
  }
  // Untied hooks on the cuff are shaken off.
  const seen: Record<number, number> = {};
  for (const c of shackleChains(state, REPRISE_CUFF)) {
    if (c.phase !== 'attached') continue;
    if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) continue;
    const n = (lag.shake[c.id] ?? 0) + 1;
    seen[c.id] = n;
    if (n > power.lag.shakeTicks) {
      state.events.push(`reprise-shook:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  lag.shake = seen;
  // The stop lands next tick: a tied cuff turns it on him.
  const k = lagCycle(lag, power, t);
  if (
    lagWindingUp(lag, power, t) &&
    lagPhaseAt(lag, power, t + 1).kind === 'stop' &&
    !lag.rebounded.includes(k) &&
    cuffTied(state)
  ) {
    lag.rebounded.push(k);
    const tempered = state.level.chain?.tempered ? 2 : 1;
    lag.frozenUntil = t + 1 + power.lag.reboundTicks * tempered;
    lag.sweepAt = -1;
    state.events.push(`reprise-rebound:${k}`);
  } else if (
    lagPhaseAt(lag, power, t).kind === 'windup' &&
    lagPhaseAt(lag, power, t + 1).kind === 'stop' &&
    !lag.cancelled.includes(k) &&
    !lag.rebounded.includes(k)
  ) {
    state.events.push(`reprise-stop:${k}`);
  }
  // The lantern sweep: raised at whoever comes near, then swung.
  const sweep = lagSweepBox(lag, power);
  if (lag.sweepAt >= 0 && t - lag.sweepAt >= power.lag.sweep.telegraph) {
    lag.sweepAt = -1;
    lag.sweepReadyAt = t + power.lag.sweep.cooldown;
    state.events.push('reprise-sweep');
    killIn(state, ctx, sweep, 'Swept by the Lagwarden’s lantern!');
    if (state.status !== 'running') return;
  }
  if (
    lag.sweepAt < 0 &&
    !lagSelfFrozen(lag, t) &&
    t >= lag.sweepReadyAt &&
    someoneIn(state, ctx, sweep)
  ) {
    lag.sweepAt = t;
    state.events.push('reprise-sweep-raise');
  }
};

// ── The Ironchain Gaoler, remembered ──────────────────────────────────────

const GAOLER_POWER = IRONCHAIN_GAOLER.power;

export const gaolerRepriseBox = (g: RepriseGaoler): Box =>
  gaolerBox(g, GAOLER_POWER);

export const gaolerRepriseKeyhole = (g: RepriseGaoler): Point =>
  gaolerKeyhole(g, GAOLER_POWER);

/** A flail ring's point (on its spot, a hand above the floor). */
export const gaolerRepriseRing = (g: RepriseGaoler, i: number): Point => ({
  x: g.spots[i] ?? g.x,
  y: g.feet - GAOLER_POWER.flail.ringUp,
});

/** Every chain hooked, tied or bound on a flail ring. */
const ringChains = (state: SimulationState, i: number): ChainState[] => {
  const id = GAOLER_FLAIL_RINGS[i] ?? '';
  const out = [...shackleChains(state, id)];
  for (const c of bindsOn(state, 'shackle', id)) {
    if (!out.includes(c)) out.push(c);
  }
  return out;
};

/** A Bind with both ends on his flail rings (it can't be sheared). */
export const throughFlails = (c: ChainState): boolean => {
  if (!isBind(c) || !c.bind || c.target?.kind !== 'shackle') return false;
  const ids: readonly string[] = GAOLER_FLAIL_RINGS;
  return (
    c.bind.b.kind === 'shackle' &&
    ids.includes(c.target.id) &&
    ids.includes(c.bind.b.id) &&
    c.target.id !== c.bind.b.id
  );
};

const headAnchored = (state: SimulationState, i: number): boolean =>
  ringChains(state, i).some((c) => c.phase === 'tied');

/** Both heads held down: his padlock springs open. */
export const gaolerRepriseOpen = (g: RepriseGaoler): boolean =>
  g.heads.every((h) => h.mode === 'anchored');

/** The heads are bound to each other (the Break), not just tied. */
export const gaolerFlailsBound = (state: SimulationState): boolean =>
  ringChains(state, 0).some(throughFlails);

/** Whose chains are on him (a Bind through his flails is nobody's). */
const boundArcher = (state: SimulationState, owner: number): boolean =>
  [0, 1].some((i) =>
    ringChains(state, i).some((c) => c.owner === owner && !throughFlails(c))
  );

export const gaolerStaggeredAt = (
  g: RepriseGaoler,
  power: RepriseBossPower,
  tick: number
): boolean => tick - g.staggerAt < power.staggerTicks;

/** Ticks left before the shears cut a chain (or null: not in reach). */
export const gaolerShearLeft = (
  state: SimulationState,
  g: RepriseGaoler,
  power: RepriseBossPower,
  c: ChainState
): number | null => {
  const at = g.ties[c.id];
  return at === undefined
    ? null
    : Math.max(0, at + power.gaoler.shearAfter - state.tick);
};

/** A tied chain the shears can reach: its tie (post, ring, bind end) near him. */
const shearable = (
  c: ChainState,
  g: RepriseGaoler,
  power: RepriseBossPower
): boolean =>
  c.phase === 'tied' &&
  !throughFlails(c) &&
  c.tie !== null &&
  Math.abs(c.tie.x - g.x) <= power.gaoler.shearReach;

const stepGaolerHeads = (
  state: SimulationState,
  g: RepriseGaoler,
  def: ReprisePhaseDef,
  power: RepriseBossPower,
  ctx: RepriseContext
): void => {
  const t = state.tick;
  const gp = power.gaoler;
  const slam = def.gaoler?.slam;
  if (!slam) return;
  // The schedule: both heads rise `telegraph` ticks before each slam.
  const start = slam.first - gp.telegraph;
  const due = t >= start && (t - start) % slam.every === 0;
  if (due && !gaolerStaggeredAt(g, power, t)) {
    let raised = false;
    for (const h of g.heads) {
      if (h.mode !== 'hand') continue;
      h.mode = 'windup';
      h.modeAt = t;
      raised = true;
    }
    if (raised) state.events.push('reprise-slam-raise');
  }
  g.heads.forEach((h, i) => {
    const id = GAOLER_FLAIL_RINGS[i] ?? '';
    if (h.mode === 'windup' && t - h.modeAt >= gp.telegraph) {
      h.mode = 'rest';
      h.modeAt = t;
      const spot = g.spots[i] ?? g.x;
      state.events.push(`reprise-slam:${i}:${spot}`);
      killIn(
        state,
        ctx,
        {
          x: spot - gp.slamHalf,
          y: g.feet - gp.slamH,
          w: gp.slamHalf * 2,
          h: gp.slamH,
        },
        'Flattened by the Gaoler’s flail!'
      );
      if (state.status !== 'running') return;
    }
    if (h.mode === 'rest' && headAnchored(state, i)) {
      h.mode = 'anchored';
      h.modeAt = t;
      state.events.push(`reprise-anchored:${i}`);
    } else if (h.mode === 'anchored' && !headAnchored(state, i)) {
      h.mode = 'reel';
      h.modeAt = t;
    } else if (h.mode === 'rest' && t - h.modeAt >= gp.rest) {
      h.mode = 'reel';
      h.modeAt = t;
    }
    if (h.mode === 'reel' && t === h.modeAt) {
      // He hauls the head home: a chain still hooked on it is torn away.
      for (const c of shackleChains(state, id)) {
        if (c.phase === 'attached') snapChain(state, c, 'tension');
      }
      state.events.push(`reprise-reel:${i}`);
    }
    if (h.mode === 'reel' && t - h.modeAt >= gp.reel) {
      h.mode = 'hand';
      h.modeAt = t;
    }
  });
};

/** The shears (post ties near him) and his grip on a Bind through his flails. */
const stepShears = (
  state: SimulationState,
  g: RepriseGaoler,
  power: RepriseBossPower
): void => {
  const t = state.tick;
  const gp = power.gaoler;
  const ties: Record<number, number> = {};
  const binds: Record<number, number> = {};
  for (const c of [...(state.chain?.chains ?? [])]) {
    if (throughFlails(c)) {
      const at = g.binds[c.id] ?? t;
      binds[c.id] = at;
      const left = at + gp.bindTicks - t;
      if (left <= 0) {
        state.events.push(`reprise-rip:${c.owner}`);
        snapChain(state, c, 'tension');
        delete binds[c.id];
      } else if (left <= GAOLER_POWER.strainShowTicks) {
        strainChain(c);
      }
      continue;
    }
    if (!shearable(c, g, power)) continue;
    const at = g.ties[c.id] ?? t;
    ties[c.id] = at;
    if (t - at === gp.shearAfter - gp.shearFlash) {
      state.events.push(`reprise-shears-flash:${c.id}`);
    }
    if (t - at >= gp.shearAfter) {
      state.events.push(`reprise-shears-cut:${c.id}:${c.owner}`);
      snapChain(state, c, 'cut');
      delete ties[c.id];
    }
  }
  g.ties = ties;
  g.binds = binds;
};

// ── Seals, the encore, the end of a phase ─────────────────────────────────

/** A weak point was hit: a seal in phases 1–3, an encore slot in phase 4. */
const scoreHit = (
  state: SimulationState,
  r: RepriseState,
  def: ReprisePhaseDef,
  slot: RepriseSlot,
  kind: 'ordinary' | 'break',
  owner: number
): void => {
  if (def.breakHit === 'encore') {
    r.encore[slot] = state.tick;
    state.events.push(`reprise-encore-hit:${slot}:${owner}`);
    return;
  }
  if (kind === 'break' && !r.broke) {
    r.broke = true;
    state.events.push(`reprise-seal:break:${slot}:${owner}`);
  } else if (kind === 'ordinary' && !r.ordinary) {
    r.ordinary = true;
    state.events.push(`reprise-seal:ordinary:${slot}:${owner}`);
  }
};

/** Phase 4: all three weak points hit within the encore window. */
export const encoreLanded = (
  r: RepriseState,
  power: RepriseBossPower
): boolean => {
  const hits = [r.encore.dial, r.encore.keyhole, r.encore.back];
  if (hits.some((h) => h < 0)) return false;
  return Math.max(...hits) - Math.min(...hits) <= power.encoreTicks;
};

const settlePhase = (
  state: SimulationState,
  r: RepriseState,
  def: ReprisePhaseDef,
  power: RepriseBossPower,
  ctx: RepriseContext
): void => {
  const done =
    def.breakHit === 'encore' ? encoreLanded(r, power) : r.ordinary && r.broke;
  if (!done) return;
  if (def.breakHit === 'encore') state.events.push('reprise-encore');
  if (r.matron) r.matron.shards = [];
  if (!isFinalReprisePhase(state.level, r.phase)) {
    r.cleared = true;
    if (r.matron) r.matron.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${r.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // The memories bow and dissolve; the last portcullis and the door open.
  r.defeated = true;
  r.defeatedAt = state.tick;
  if (r.matron) {
    r.matron.defeated = true;
    r.matron.defeatedAt = state.tick;
    r.matron.waltzAt = -1;
  }
  state.shackles = [];
  state.events.push('reprise-defeated');
  state.ghosts.forEach((gh, i) => {
    if (gh.alive && gh.strain === 'mirror') ctx.purify(i);
  });
};

// ── Arrows (every sub-step of a bow arrow: `stepShots`) ───────────────────

const snap = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  reason: string
): true => {
  state.events.push(`reprise-snap:${reason}:${shot.owner}`);
  state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
  return true;
};

const inBox = (b: Box, x: number, y: number): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

const lagShotHit = (
  state: SimulationState,
  r: RepriseState,
  lag: RepriseLag,
  def: ReprisePhaseDef,
  power: RepriseBossPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const t = state.tick;
  const dial = lagDial(lag, power);
  const rad = power.lag.dial.radius;
  if ((x - dial.x) ** 2 + (y - dial.y) ** 2 <= rad * rad) {
    if (shot.kind !== 'stun' && shot.kind !== 'heavy') {
      return snap(state, shot, x, y, 'dial-kind');
    }
    // A clock face: only an arrow flying level strikes it square.
    if (shot.vy !== 0) return snap(state, shot, x, y, 'dial-slant');
    if (t < lag.armouredUntil) return snap(state, shot, x, y, 'dial-armour');
    const frozen = lagSelfFrozen(lag, t);
    if (!frozen && !lagWindingUp(lag, power, t)) {
      return snap(state, shot, x, y, 'dial-shut');
    }
    lag.staggerAt = t;
    lag.sweepAt = -1;
    if (!frozen) {
      // A stagger in the wind-up cancels this stop and armours the dial
      // (frozen by his own stop, he can't stagger: no armour after it).
      lag.cancelled.push(lagCycle(lag, power, t));
      lag.armouredUntil = t + power.armourTicks;
    }
    state.events.push(
      `reprise-dial:${frozen ? 'break' : 'stagger'}:${shot.owner}`
    );
    scoreHit(state, r, def, 'dial', frozen ? 'break' : 'ordinary', shot.owner);
    return true;
  }
  if (inBox(lagBox(lag, power), x, y)) return snap(state, shot, x, y, 'coat');
  return false;
};

const gaolerShotHit = (
  state: SimulationState,
  r: RepriseState,
  g: RepriseGaoler,
  def: ReprisePhaseDef,
  power: RepriseBossPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const box = gaolerRepriseBox(g);
  if (!inBox(box, x, y)) return false;
  const key = gaolerRepriseKeyhole(g);
  const rad = GAOLER_POWER.keyhole.radius;
  if (!aimedAt(shot, key, rad)) return snap(state, shot, x, y, 'iron');
  // Aimed into the keyhole: it flies on in front of his plate to it.
  const ahead = (key.x - x) * shot.vx + (key.y - y) * shot.vy;
  const dx = key.x - x;
  const dy = key.y - y;
  if (ahead > 0 && Math.sqrt(dx * dx + dy * dy) > 3) return false;
  const t = state.tick;
  if (gaolerStaggeredAt(g, power, t) || t < g.armouredUntil) {
    return snap(state, shot, x, y, 'keyhole-armour');
  }
  if (!gaolerRepriseOpen(g)) {
    return snap(state, shot, x, y, 'keyhole-shut');
  }
  if (boundArcher(state, shot.owner)) {
    return snap(state, shot, x, y, 'keyhole-bound');
  }
  const bound = gaolerFlailsBound(state);
  g.staggerAt = t;
  g.armouredUntil = t + power.armourTicks;
  state.events.push(
    `reprise-keyhole:${bound ? 'break' : 'tied'}:${shot.owner}`
  );
  scoreHit(state, r, def, 'keyhole', bound ? 'break' : 'ordinary', shot.owner);
  return true;
};

const matronReprisedHit = (
  state: SimulationState,
  r: RepriseState,
  g: MatronState,
  def: ReprisePhaseDef,
  power: RepriseBossPower,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const mm = repriseMatron(def, power);
  if (!mm) return false;
  const staggerAt = g.staggerAt;
  const spent = matronShotHitOn(state, g, mm.def, mm.power, shot, x, y);
  if (g.staggerAt !== staggerAt) {
    scoreHit(state, r, def, 'back', 'ordinary', shot.owner);
  }
  if (g.breakPending) {
    // Her heartglass cracked (a Heavy Arrow in the stagger window).
    g.breakPending = false;
    scoreHit(state, r, def, 'back', 'break', shot.owner);
  }
  return spent;
};

/**
 * One sub-step of a bow arrow at (x, y): the Matron (back face, heartglass,
 * gown, Reflections), the Gaoler (keyhole, iron) and the Lagwarden (dial,
 * coat). True if the arrow is spent.
 */
export const repriseShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const r = state.reprise;
  const power = reprisePower(state.level);
  if (!r || !power || !live(r)) return false;
  const def = reprisePhase(state.level, r.phase);
  if (!def) return false;
  if (
    r.matron &&
    matronReprisedHit(state, r, r.matron, def, power, shot, x, y)
  ) {
    return true;
  }
  if (r.gaoler && gaolerShotHit(state, r, r.gaoler, def, power, shot, x, y)) {
    return true;
  }
  if (r.lag && lagShotHit(state, r, r.lag, def, power, shot, x, y)) {
    return true;
  }
  return false;
};

// ── Their turn ────────────────────────────────────────────────────────────

/** The cuff, the flail rings and the two bodies hooks clank off. */
const publish = (
  state: SimulationState,
  r: RepriseState,
  power: RepriseBossPower
): void => {
  const t = state.tick;
  const points: ShacklePoint[] = [];
  const lag = r.lag;
  if (lag) {
    if (lagCuffShows(lag, power, t)) {
      const cuff = lagCuff(lag, power);
      points.push({
        id: REPRISE_CUFF,
        x: cuff.x,
        y: cuff.y,
        hookable:
          lagWindingUp(lag, power, t) &&
          shackleChains(state, REPRISE_CUFF).length === 0,
      });
    }
    const box = lagBox(lag, power);
    points.push({
      id: REPRISE_LAG_BODY,
      x: lag.x,
      y: box.y + box.h / 2,
      hookable: false,
      catchBox: box,
    });
  }
  const g = r.gaoler;
  if (g) {
    g.heads.forEach((h, i) => {
      if (h.mode !== 'rest' && h.mode !== 'anchored') return;
      const ring = gaolerRepriseRing(g, i);
      points.push({
        id: GAOLER_FLAIL_RINGS[i] ?? '',
        x: ring.x,
        y: ring.y,
        hookable: h.mode === 'rest' && ringChains(state, i).length === 0,
      });
    });
    const box = gaolerRepriseBox(g);
    points.push({
      id: REPRISE_GAOLER_BODY,
      x: g.x,
      y: box.y + box.h / 2,
      hookable: false,
      catchBox: box,
    });
  }
  state.shackles = points;
};

/**
 * The wardens' turn, after every body, chain and arrow moved this tick:
 * the Lagwarden's rebound, cuff and lantern; the Gaoler's slams, anchors,
 * shears and grip; the Matron (`mirrorMatron.ts`); the encore and the
 * phase's end; then their shackle points for the chain.
 */
export const stepReprise = (
  state: SimulationState,
  ctx: RepriseContext
): void => {
  const r = state.reprise;
  const power = reprisePower(state.level);
  if (!r || !power || state.status !== 'running') return;
  const def = reprisePhase(state.level, r.phase);
  if (!def) return;
  if (!live(r)) {
    if (r.matron) r.matron.clock += 1;
    return;
  }
  if (r.lag) {
    stepLag(state, r.lag, power, ctx);
    if (state.status !== 'running') return;
  }
  if (r.gaoler) {
    stepGaolerHeads(state, r.gaoler, def, power, ctx);
    if (state.status !== 'running') return;
    stepShears(state, r.gaoler, power);
  }
  const mm = repriseMatron(def, power);
  if (r.matron && mm) {
    stepMatronOn(state, r.matron, mm.def, mm.power, {
      endClone: ctx.endClone,
      failRun: ctx.failRun,
      fracture: ctx.fracture,
      purify: ctx.purify,
      solidPlatforms: ctx.solidPlatforms,
    });
    if (state.status !== 'running') return;
  }
  settlePhase(state, r, def, power, ctx);
  if (!live(r)) return;
  publish(state, r, power);
};

/** The stair door opens (and the last portcullis lifts) once they're gone. */
export const repriseExitOpen = (r: RepriseState): boolean => r.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight (12). */
export const repriseSealCount = (level: LevelDef): number =>
  (level.reprise?.length ?? 0) * REPRISE_PHASE_SEALS;

/** The boss bar's pips (true = still standing). */
export const repriseSealsIntact = (state: SimulationState): boolean[] => {
  const r = state.reprise;
  if (!r) return [];
  return (state.level.reprise ?? []).flatMap((_, i) =>
    Array.from({ length: REPRISE_PHASE_SEALS }, (_x, k) => {
      if (i < r.phase) return false;
      if (i > r.phase) return true;
      if (!live(r)) return false;
      if (k === 0) return !r.ordinary;
      return !r.broke;
    })
  );
};

/** Phase 4's encore meter: which slots hold a hit still inside the window. */
export const repriseEncoreSlots = (
  state: SimulationState
): Record<RepriseSlot, boolean> => {
  const r = state.reprise;
  const power = reprisePower(state.level);
  const out = { dial: false, keyhole: false, back: false };
  if (!r || !power) return out;
  for (const k of ['dial', 'keyhole', 'back'] as const) {
    const at = r.encore[k];
    out[k] = at >= 0 && state.tick - at <= power.encoreTicks;
  }
  return out;
};

/** What the boss bar says: its state class and status line. */
export const repriseBar = (
  state: SimulationState
): { state: string; status: string } => {
  const r = state.reprise;
  const power = reprisePower(state.level);
  const def = r ? reprisePhase(state.level, r.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!r || !power || !def) return say('calm', '');
  const t = state.tick;
  if (r.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Remembered')
      : say('vulnerable', 'The stair door opens · go!');
  }
  if (state.status === 'escaped' || r.cleared) {
    return say('defeated', 'Phase broken');
  }
  const parts: string[] = [];
  let kind = 'calm';
  const lag = r.lag;
  if (lag) {
    if (lagSelfFrozen(lag, t)) {
      kind = 'vulnerable';
      parts.push(`Frozen by his own stop · ${secs(lag.frozenUntil - t)}s`);
    } else if (lagWindingUp(lag, power, t)) {
      kind = 'windup';
      const left = lagPhaseAt(lag, power, t);
      parts.push(
        `Time-stop in ${secs(left.kind === 'windup' ? left.ticksLeft : 0)}s · dial open`
      );
    }
  }
  const g = r.gaoler;
  if (g) {
    if (gaolerRepriseOpen(g)) {
      kind = 'vulnerable';
      parts.push(
        gaolerFlailsBound(state)
          ? 'Flails bound · keyhole open'
          : 'Keyhole open'
      );
    } else if (g.heads.some((h) => h.mode === 'windup')) {
      if (kind === 'calm') kind = 'windup';
      parts.push('Flails raised');
    } else if (g.heads.some((h) => h.mode === 'rest')) {
      parts.push('Flails resting · rings open');
    }
  }
  const m = r.matron;
  const mm = repriseMatron(def, power);
  if (m && mm) {
    if (matronReeling(m)) {
      kind = 'vulnerable';
      parts.push(
        def.breakHit === 'heavy-heartglass'
          ? `Reeling · ${secs(m.windowUntil - m.clock)}s · Heavy into the heartglass`
          : 'Reeling'
      );
    } else if (backFaceExposed(m, mm.def, mm.power)) {
      if (kind === 'calm') kind = 'windup';
      parts.push('Shard Volley · back face glows');
    } else if (matronMode(m, mm.def, mm.power) === 'opening') {
      parts.push('She steps out of the frame');
    }
  }
  if (def.breakHit === 'encore') {
    const slots = repriseEncoreSlots(state);
    const lit = (['dial', 'keyhole', 'back'] as const).filter((k) => slots[k]);
    if (lit.length > 0) parts.push(`Encore ${lit.length}/3`);
  }
  return say(kind, parts.join(' · ') || 'The memories wait');
};
