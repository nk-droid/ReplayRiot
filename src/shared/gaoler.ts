import type { GaolerPower } from './bosses';
import {
  chainHolderPoint,
  chainTargetPoint,
  shackleChains,
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import type { LevelDef, Point, QuiverDef } from './levels';
import type { Loadout } from './api';
import { damageWindowMultiplier, tetherBonusMultiplier } from './satchel';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 44 · The Ironchain Gaoler (the Gearwork Foundry's finale). Its
 * power is `gaoler` (`bosses.ts`); this module holds its rules, one phase
 * per segment:
 * - **Flails** (two, each on a schedule): a 48-tick telegraph (a red arc on
 *   the floor for a sweep, a shadow marker for a slam) aimed at the nearest
 *   actor on that side, chosen when it starts; it lands at that actor's
 *   distance, clamped to 120–240 px, so a bait standing farther off makes
 *   it land short. A sweep kills along the floor band from him to the ball
 *   (it stops 40 px short of a ball already lying in its path); a slam
 *   kills on its marker. The ball embeds for 90 ticks, then he reels it in
 *   over 30 (tearing away any chain held on it).
 * - **Shackle rings** (`flail-1-ring`, `flail-2-ring`): a brass ring on the
 *   flail chain at the ball, hookable while the ball is embedded and no
 *   chain is on it (one chain per ring). Tied to a post, the flail is
 *   anchored: he strains (the chain reddens over its last 50 ticks) and
 *   rips it free 180 ticks after the tie.
 * - **Keyhole**: exposed while both his weapons are anchored (P1–P2 both
 *   flails, P3 the flail and the shears gauntlet). A Stun Arrow aimed into
 *   it staggers him 120 ticks and breaks the phase's seals (Phase Break).
 *   Every other arrow snaps on his iron. **His lock knows his chains:** an
 *   arrow from an actor whose own chain is hooked or tied on him snaps
 *   ('bound'), so the keyhole shot needs a third, free hand. (The rule is
 *   the same for you and your echoes; without it whoever made the second
 *   tie walks over and shoots, and every phase needs one echo, not two.)
 * - **Shears** (P3): while his flail is anchored he walks toward it at
 *   1 px/tick. As soon as any chain comes within 160 px of his centre (in
 *   x) he stops and opens the shears: a 36-tick telegraph during which the
 *   gauntlet ring (`gauntlet-ring`) on his reaching hand takes a hook. Tied,
 *   it holds the shears open (the snip fails) until he rips it free 180
 *   ticks later; otherwise the snip cuts every chain within reach.
 * - **Body**: lethal to touch (you die, an echo is shot); hooks clank off
 *   it; it never jumps and can't reach the P2 gantry.
 * Every rule is a pure function of the phase tick and the run's state, so
 * the server replays a clear exactly. Spec: plans/campaign/bosses/
 * ironchain-gaoler.md and stages/stage_044.md.
 */

/** Its shackle points (chain targets) and its clanking body. */
export const GAOLER_FLAIL_RINGS = ['flail-1-ring', 'flail-2-ring'] as const;
export const GAOLER_GAUNTLET = 'gauntlet-ring';
export const GAOLER_BODY = 'gaoler-body';
/** The ball lies this far beyond its ring (away from him). */
export const GAOLER_BALL_BEYOND = 10;

/** One flail throw on the phase's schedule. */
export type GaolerThrowDef = {
  /** Which flail (0: flail 1, 1: flail 2). */
  flail: 0 | 1;
  /** -1 west, 1 east. */
  side: -1 | 1;
  /** The tick it lands (its telegraph starts `telegraph` ticks earlier). */
  at: number;
  mode: 'sweep' | 'slam';
};

/**
 * Daily 47's rehearsal flail: it hangs over a fixed floor zone and keeps its
 * own clock (a wind-up, a slam, a rest with its ring hookable, a retract).
 */
export type GaolerRehearsalFlailDef = {
  /** Its padlock pip ('A', 'B', 'C'); its ring is `flail-<pip>-ring`. */
  pip: string;
  /** The floor its slam flattens: [left, right] x. */
  zone: [number, number];
  /** Its brass ring while the ball lies on the floor (a hook point). */
  ring: Point;
  /** One cycle every `period` ticks; its first rest starts at `restAt`. */
  period: number;
  restAt: number;
};

/**
 * Daily 47 (Gaoler's Flails): fixed flails on clocks and a padlock of locks.
 * A lock opens while every flail its pips name is anchored: tied to a post
 * (his tether rips it free) or held by an actor standing on a brace plate
 * (over-tensioned at once: it snaps after the kit's red ticks). An unbraced
 * hold anchors nothing; the ring tears it away when the rest ends. One
 * keyhole hit breaks one seal and the next lock lights after the stagger.
 * The archer may have a chain on him (three anchors, three actors).
 */
export type GaolerRehearsalDef = {
  flails: GaolerRehearsalFlailDef[];
  windupTicks: number;
  slamTicks: number;
  restTicks: number;
  retractTicks: number;
  /** The locks in order, each the pips that must all be anchored at once. */
  locks: string[][];
  /** A hit staggers him this long; the next lock lights after it. */
  staggerTicks: number;
};

/** One phase of the fight (one segment of the chamber). */
export type GaolerPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks (one keyhole hit breaks them all). */
  seals: number;
  /** Where he starts: body centre x and feet y. */
  start: Point;
  throws: GaolerThrowDef[];
  /** The schedule repeats this often (ticks); unset, it runs once. */
  every?: number;
  /** P3: one flail and the shears; the keyhole wants flail 1 + gauntlet. */
  shears?: boolean;
  /** Pieces (platforms, crates, rings, posts) that exist only in this phase. */
  layer: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
  /** Daily 47: fixed flails on clocks and a padlock of locks (`throws` unused). */
  rehearsal?: GaolerRehearsalDef;
};

export type GaolerFlailMode = 'hand' | 'windup' | 'out' | 'anchored' | 'reel';

export type GaolerRehearsalFlailMode =
  'up' | 'windup' | 'slam' | 'rest' | 'anchored' | 'retract';

export type GaolerRehearsalFlailState = {
  mode: GaolerRehearsalFlailMode;
  modeAt: number;
  /** How it's held down: tied at a post, or held from a brace plate. */
  anchor: 'tie' | 'hold' | null;
  anchoredAt: number;
  anchoredBy: number;
  /** When it was last freed; it rejoins its clock at the next wind-up. */
  freedAt: number;
};

export type GaolerRehearsalState = {
  flails: GaolerRehearsalFlailState[];
  staggerTicks: number;
};

export type GaolerFlailState = {
  mode: GaolerFlailMode;
  /** The tick the mode began. */
  modeAt: number;
  side: -1 | 1;
  throwMode: 'sweep' | 'slam';
  /** The telegraph's target: -1 you, else the echo; -2 nobody. */
  target: number;
  /** Where its ring lies (the ball is `GAOLER_BALL_BEYOND` farther out). */
  landX: number;
  /** When it was tied (anchored), and by whose chain. */
  tiedAt: number;
  tiedBy: number;
};

export type GaolerShearsMode = 'none' | 'telegraph' | 'held' | 'recover';

export type GaolerState = {
  phase: number;
  /** Body centre x and feet y. */
  x: number;
  feet: number;
  flails: [GaolerFlailState, GaolerFlailState];
  shears: GaolerShearsMode;
  shearsAt: number;
  /** The gauntlet's tie (held shears), or -1. */
  gauntletTiedAt: number;
  walking: boolean;
  sealsBroken: number;
  staggerAt: number;
  staggerOwner: number;
  lastKillAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 47's rehearsal flails (absent in the campaign fight). */
  rehearsal?: GaolerRehearsalState;
};

export type GaolerContext = {
  actorWidth: number;
  actorHeight: number;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

type Box = { x: number; y: number; w: number; h: number };

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's gaoler power, if the Ironchain Gaoler runs it. */
export const gaolerPower = (level: LevelDef): GaolerPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'gaoler' && level.gaoler?.length ? p : null;
};

export const gaolerPhase = (
  level: LevelDef,
  phase: number
): GaolerPhaseDef | null => level.gaoler?.[phase] ?? null;

export const isFinalGaolerPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.gaoler?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates, rings and posts (plus what belongs to no layer), and the phase's
 * quiver. Other chambers come back unchanged.
 */
export const gaolerPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.gaoler;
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

const freshFlail = (side: -1 | 1): GaolerFlailState => ({
  mode: 'hand',
  modeAt: 0,
  side,
  throwMode: 'sweep',
  target: -2,
  landX: 0,
  tiedAt: -1,
  tiedBy: -2,
});

export const createGaolerState = (
  level: LevelDef,
  segment: number
): GaolerState | null => {
  const def = gaolerPhase(level, segment);
  if (!gaolerPower(level) || !def) return null;
  return {
    phase: segment,
    x: def.start.x,
    feet: def.start.y,
    flails: [freshFlail(-1), freshFlail(1)],
    shears: 'none',
    shearsAt: -1,
    gauntletTiedAt: -1,
    walking: false,
    sealsBroken: 0,
    staggerAt: -1,
    staggerOwner: -2,
    lastKillAt: -1,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    ...(def.rehearsal
      ? {
          rehearsal: {
            flails: def.rehearsal.flails.map(() => ({
              mode: 'up' as const,
              modeAt: 0,
              anchor: null,
              anchoredAt: -1,
              anchoredBy: -2,
              freedAt: -1_000_000,
            })),
            staggerTicks: def.rehearsal.staggerTicks,
          },
        }
      : {}),
  };
};

// ── His body, rings and keyhole ───────────────────────────────────────────

type Body = Pick<GaolerState, 'x' | 'feet'>;

/** His hitbox: lethal to touch; arrows snap on it, hooks clank off it. */
export const gaolerBox = (g: Body, power: GaolerPower): Box => ({
  x: g.x - power.bodyW / 2,
  y: g.feet - power.bodyH,
  w: power.bodyW,
  h: power.bodyH,
});

/** The keyhole in his padlock head (the weak point). */
export const gaolerKeyhole = (g: Body, power: GaolerPower): Point => ({
  x: g.x,
  y: g.feet - power.keyhole.up,
});

/** A flail's shackle ring (where it lies on the floor). */
export const gaolerFlailRing = (
  g: Body,
  f: GaolerFlailState,
  power: GaolerPower
): Point => ({ x: f.landX, y: g.feet - power.flail.ringUp });

/** The ball's centre (just beyond its ring). */
export const gaolerBallX = (f: GaolerFlailState): number =>
  f.landX + f.side * GAOLER_BALL_BEYOND;

/** The gauntlet ring on his reaching shears hand (P3, facing the flail). */
export const gaolerGauntlet = (g: GaolerState, power: GaolerPower): Point => ({
  x: g.x + gaolerShearsSide(g) * power.shears.ahead,
  y: g.feet - power.shears.up,
});

/** P3: the side his shears reach to (his anchored flail's, else west). */
export const gaolerShearsSide = (g: GaolerState): -1 | 1 => g.flails[0].side;

/** The flail rings are exposed (embedded, no chain on them yet). */
const ringFree = (state: SimulationState, i: number): boolean =>
  shackleChains(state, GAOLER_FLAIL_RINGS[i] ?? '').length === 0;

export const gaolerStaggered = (
  g: GaolerState,
  power: GaolerPower,
  tick: number,
  loadout?: Loadout
): boolean =>
  g.staggerAt >= 0 &&
  tick - g.staggerAt <
    Math.round(
      (g.rehearsal?.staggerTicks ?? power.staggerTicks) *
        damageWindowMultiplier(loadout)
    );

/** Both his weapons are tied down: the padlock's shackle jolts up. */
export const gaolerKeyholeOpen = (
  state: SimulationState,
  g: GaolerState,
  def: GaolerPhaseDef
): boolean => {
  if (g.broken || g.defeated) return false;
  if (def.rehearsal) {
    const pips = gaolerLockPips(g, def);
    return pips !== null && pips.every((pip) => rehearsalAnchored(g, def, pip));
  }
  if (g.flails[0].mode !== 'anchored') return false;
  if (def.shears) return g.gauntletTiedAt >= 0 && gauntletTied(state);
  return g.flails[1].mode === 'anchored';
};

/** The telegraph: 0 → 1 as the flail comes, or null. */
export const gaolerWindup = (
  f: GaolerFlailState,
  power: GaolerPower,
  tick: number
): { progress: number; ticksLeft: number } | null => {
  if (f.mode !== 'windup') return null;
  const left = Math.max(0, f.modeAt + power.flail.telegraph - tick);
  return { progress: 1 - left / power.flail.telegraph, ticksLeft: left };
};

/** Ticks before he rips an anchored flail (or the gauntlet) free. */
export const gaolerTetherLeft = (
  tiedAt: number,
  power: GaolerPower,
  tick: number,
  loadout?: Loadout
): number =>
  Math.max(
    0,
    tiedAt +
      Math.round(power.tetherTicks * tetherBonusMultiplier(loadout)) -
      tick
  );

/** Whose chains are on him (hooked or tied): their arrows can't open his lock. */
export const gaolerBinds = (state: SimulationState, owner: number): boolean =>
  [...GAOLER_FLAIL_RINGS, GAOLER_GAUNTLET].some((id) =>
    shackleChains(state, id).some((c) => c.owner === owner)
  );

const gauntletTied = (state: SimulationState): boolean =>
  shackleChains(state, GAOLER_GAUNTLET).some((c) => c.phase === 'tied');

// ── His turn ──────────────────────────────────────────────────────────────

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState, ctx: GaolerContext): Box => ({
  x: a.x,
  y: a.y,
  w: ctx.actorWidth,
  h: ctx.actorHeight,
});

/** Kills whoever overlaps the box: you fail, an echo is shot. */
const killIn = (
  state: SimulationState,
  g: GaolerState,
  ctx: GaolerContext,
  box: Box,
  reason: string
): void => {
  for (const ghost of state.ghosts) {
    if (ghost.alive && overlaps(actorBox(ghost, ctx), box)) {
      ctx.endClone(ghost, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (ghost.alive) continue;
      g.lastKillAt = state.tick;
      state.events.push(`clone-shot:${ghost.ghostIndex}:gaoler`);
    }
  }
  if (state.player.alive && overlaps(actorBox(state.player, ctx), box)) {
    ctx.failRun('gaoler', reason);
    if (!state.player.alive) g.lastKillAt = state.tick;
  }
};

/** The nearest live actor on that side of him (centre x), or null. */
const pickTarget = (
  state: SimulationState,
  g: GaolerState,
  side: -1 | 1,
  ctx: GaolerContext
): { idx: number; d: number } | null => {
  let best: { idx: number; d: number } | null = null;
  const consider = (a: ActorState, idx: number): void => {
    if (!a.alive) return;
    const d = (a.x + ctx.actorWidth / 2 - g.x) * side;
    if (d <= 0) return;
    if (!best || d < best.d) best = { idx, d };
  };
  consider(state.player, -1);
  state.ghosts.forEach((ghost) => consider(ghost, ghost.ghostIndex));
  return best;
};

/** A telegraph starts: it picks its target and its landing spot. */
const startWindup = (
  state: SimulationState,
  g: GaolerState,
  power: GaolerPower,
  ctx: GaolerContext,
  f: GaolerFlailState,
  idx: number,
  def: GaolerThrowDef
): void => {
  const t = state.tick;
  f.mode = 'windup';
  f.modeAt = t;
  f.side = def.side;
  f.throwMode = def.mode;
  const target = pickTarget(state, g, def.side, ctx);
  f.target = target ? target.idx : -2;
  let reach = Math.max(
    power.flail.reachMin,
    Math.min(power.flail.reachMax, target ? target.d : power.flail.reachMax)
  );
  // A sweep stops short of a ball already lying in its path.
  if (def.mode === 'sweep') {
    for (const other of g.flails) {
      if (other === f || other.side !== def.side) continue;
      if (other.mode !== 'out' && other.mode !== 'anchored') continue;
      const lies = (other.landX - g.x) * def.side;
      if (lies > 0 && lies < reach + power.flail.stackPx) {
        reach = Math.min(reach, lies - power.flail.stackPx);
      }
    }
  }
  f.landX =
    g.x + def.side * Math.max(power.bodyW / 2 + 2 * power.flail.ballR, reach);
  state.events.push(`gaoler-windup:${idx}:${def.mode}:${f.target}`);
};

/** The flail comes down: it kills along its sweep or on its marker, and embeds. */
const land = (
  state: SimulationState,
  g: GaolerState,
  power: GaolerPower,
  ctx: GaolerContext,
  f: GaolerFlailState,
  idx: number
): void => {
  f.mode = 'out';
  f.modeAt = state.tick;
  const ball = gaolerBallX(f);
  const r = power.flail.ballR;
  if (f.throwMode === 'sweep') {
    const edge = g.x + f.side * (power.bodyW / 2);
    const x0 = Math.min(edge, ball - r);
    const x1 = Math.max(edge, ball + r);
    const top = g.feet - power.flail.bandH;
    killIn(
      state,
      g,
      ctx,
      { x: x0, y: top, w: x1 - x0, h: power.flail.bandH },
      'Swept away by the Gaoler’s flail!'
    );
  } else {
    const half = power.flail.slamHalf;
    const top = g.feet - power.flail.slamH;
    killIn(
      state,
      g,
      ctx,
      { x: ball - half, y: top, w: half * 2, h: power.flail.slamH },
      'Flattened by the Gaoler’s flail!'
    );
  }
  state.events.push(`gaoler-land:${idx}:${Math.round(ball)}`);
};

/** Tears away every held (untied) chain on a ring: he's pulling it back. */
const tearHeld = (state: SimulationState, id: string): void => {
  for (const c of shackleChains(state, id)) {
    if (c.phase !== 'attached') continue;
    state.events.push(`gaoler-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

const tiedOn = (state: SimulationState, id: string): ChainState | undefined =>
  shackleChains(state, id).find((c) => c.phase === 'tied');

/** One flail's clock: telegraph, landing, embed, anchor, rip, reel. */
const stepFlail = (
  state: SimulationState,
  g: GaolerState,
  power: GaolerPower,
  ctx: GaolerContext,
  idx: number
): void => {
  const t = state.tick;
  const f = g.flails[idx];
  if (!f) return;
  const id = GAOLER_FLAIL_RINGS[idx] ?? '';
  if (f.mode === 'windup' && t - f.modeAt >= power.flail.telegraph) {
    land(state, g, power, ctx, f, idx);
    if (state.status !== 'running') return;
  }
  if (f.mode === 'out') {
    const c = tiedOn(state, id);
    if (c) {
      f.mode = 'anchored';
      f.modeAt = t;
      f.tiedAt = t;
      f.tiedBy = c.owner;
      state.events.push(`gaoler-anchored:${idx}:${c.owner}`);
    } else if (t - f.modeAt >= power.flail.embedTicks) {
      tearHeld(state, id);
      f.mode = 'reel';
      f.modeAt = t;
      state.events.push(`gaoler-reel:${idx}`);
    }
  }
  if (f.mode === 'anchored') {
    const c = tiedOn(state, id);
    const left = gaolerTetherLeft(f.tiedAt, power, t, state.loadout);
    if (!c) {
      // Untied or cut: he hauls it straight back.
      tearHeld(state, id);
      f.mode = 'reel';
      f.modeAt = t;
      state.events.push(`gaoler-reel:${idx}`);
    } else if (left <= 0) {
      state.events.push(`gaoler-ripped:${idx}:${c.owner}`);
      snapChain(state, c, 'tension');
      tearHeld(state, id);
      f.mode = 'reel';
      f.modeAt = t;
    } else if (left <= power.strainShowTicks) {
      strainChain(c);
    }
  }
  if (f.mode === 'reel' && t - f.modeAt >= power.flail.reelTicks) {
    f.mode = 'hand';
    f.modeAt = t;
    f.tiedAt = -1;
    f.tiedBy = -2;
  }
};

/** The schedule: telegraphs start `telegraph` ticks before each throw. */
const stepSchedule = (
  state: SimulationState,
  g: GaolerState,
  def: GaolerPhaseDef,
  power: GaolerPower,
  ctx: GaolerContext
): void => {
  const t = state.tick;
  for (const th of def.throws) {
    const rel = t - (th.at - power.flail.telegraph);
    if (rel < 0) continue;
    const due = def.every ? rel % def.every === 0 : rel === 0;
    if (!due) continue;
    const f = g.flails[th.flail];
    if (f?.mode !== 'hand') continue;
    startWindup(state, g, power, ctx, f, th.flail, th);
  }
};

/** A chain's nearest x to his centre (its span between its two ends). */
const chainGap = (state: SimulationState, c: ChainState, x: number): number => {
  const a = chainHolderPoint(state, c);
  const b = c.target ? chainTargetPoint(state, c.target) : null;
  if (!a || !b) return Infinity;
  const lo = Math.min(a.x, b.x);
  const hi = Math.max(a.x, b.x);
  return x < lo ? lo - x : x > hi ? x - hi : 0;
};

/** Chains the shears can reach (hooked or tied, anyone's). */
const chainsInReach = (
  state: SimulationState,
  g: GaolerState,
  power: GaolerPower
): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      chainGap(state, c, g.x) <= power.shears.reachPx
  );

/** Chains his shears can reach this tick (the client's red cut-lines). */
export const gaolerChainsInReach = (state: SimulationState): ChainState[] => {
  const g = state.gaoler;
  const power = gaolerPower(state.level);
  return g && power ? chainsInReach(state, g, power) : [];
};

/**
 * P3: anchored, he walks toward his flail; a chain in reach opens the
 * shears (36 ticks, the gauntlet ring exposed), then they snip it unless
 * the gauntlet is tied, which holds them open until he rips it free.
 */
const stepShears = (
  state: SimulationState,
  g: GaolerState,
  power: GaolerPower
): void => {
  const t = state.tick;
  const sh = power.shears;
  if (g.shears === 'recover' && t - g.shearsAt >= sh.recoverTicks) {
    g.shears = 'none';
    g.shearsAt = t;
  }
  if (g.shears === 'none') {
    const others = chainsInReach(state, g, power).filter(
      (c) => c.target?.id !== GAOLER_GAUNTLET
    );
    if (others.length > 0) {
      g.walking = false;
      g.shears = 'telegraph';
      g.shearsAt = t;
      state.events.push(`gaoler-shears:${others.map((c) => c.id).join(',')}`);
      return;
    }
    // Anchored, he walks toward his flail to bring its chain into reach.
    const f = g.flails[0];
    g.walking = f.mode === 'anchored';
    if (g.walking) g.x += f.side * sh.walkPxPerTick;
    return;
  }
  if (g.shears === 'telegraph') {
    const c = tiedOn(state, GAOLER_GAUNTLET);
    // Tied mid-telegraph: his hand is held from now (its tether runs).
    if (c && g.gauntletTiedAt < 0) {
      g.gauntletTiedAt = t;
      state.events.push(`gaoler-gauntlet-tied:${c.owner}`);
    }
    if (t - g.shearsAt < sh.telegraph) return;
    if (c) {
      g.shears = 'held';
      g.shearsAt = t;
      state.events.push(`gaoler-shears-held:${c.owner}`);
      return;
    }
    g.gauntletTiedAt = -1;
    const cut = chainsInReach(state, g, power);
    for (const x of cut) snapChain(state, x, 'cut');
    state.events.push(`gaoler-snip:${cut.length}`);
    g.shears = 'recover';
    g.shearsAt = t;
    return;
  }
  if (g.shears === 'held' || g.gauntletTiedAt >= 0) {
    const c = tiedOn(state, GAOLER_GAUNTLET);
    const left = gaolerTetherLeft(g.gauntletTiedAt, power, t, state.loadout);
    if (!c || left <= 0) {
      if (c) {
        state.events.push(`gaoler-ripped:gauntlet:${c.owner}`);
        snapChain(state, c, 'tension');
      }
      tearHeld(state, GAOLER_GAUNTLET);
      g.shears = 'recover';
      g.shearsAt = t;
      g.gauntletTiedAt = -1;
    } else if (left <= power.strainShowTicks) {
      strainChain(c);
    }
  }
};

// ── Daily 47: the rehearsal flails and the padlock's locks ────────────────

/** A rehearsal flail's ring (the chain's shackle id). */
export const gaolerRehearsalRingId = (pip: string): string =>
  `flail-${pip.toLowerCase()}-ring`;

/** The pips the current lock names (null once every lock is shot). */
export const gaolerLockPips = (
  g: GaolerState,
  def: GaolerPhaseDef
): string[] | null => def.rehearsal?.locks[g.sealsBroken] ?? null;

/** That pip's flail is anchored (tied at a post or held from a brace). */
export const rehearsalAnchored = (
  g: GaolerState,
  def: GaolerPhaseDef,
  pip: string
): boolean => {
  const i = def.rehearsal?.flails.findIndex((f) => f.pip === pip) ?? -1;
  return i >= 0 && g.rehearsal?.flails[i]?.mode === 'anchored';
};

/** Where a rehearsal flail's ball lies: the floor under its ring. */
export const rehearsalFloor = (
  fd: GaolerRehearsalFlailDef,
  power: GaolerPower
): number => fd.ring.y + power.flail.ringUp;

/**
 * A flail's clock alone (no anchors): its mode at tick t and the tick its
 * current cycle's wind-up began.
 */
export const rehearsalClock = (
  r: GaolerRehearsalDef,
  fd: GaolerRehearsalFlailDef,
  t: number
): { mode: GaolerRehearsalFlailMode; start: number } => {
  const lead = r.windupTicks + r.slamTicks;
  const first = fd.restAt - lead;
  if (t < first) return { mode: 'up', start: first - fd.period };
  const k = Math.floor((t - first) / fd.period);
  const start = first + k * fd.period;
  const pos = t - start;
  const mode: GaolerRehearsalFlailMode =
    pos < r.windupTicks
      ? 'windup'
      : pos < lead
        ? 'slam'
        : pos < lead + r.restTicks
          ? 'rest'
          : pos < lead + r.restTicks + r.retractTicks
            ? 'retract'
            : 'up';
  return { mode, start };
};

/** Its mode this tick unless anchored: freed, it rejoins at the next wind-up. */
const rehearsalMode = (
  r: GaolerRehearsalDef,
  fd: GaolerRehearsalFlailDef,
  st: GaolerRehearsalFlailState,
  t: number
): GaolerRehearsalFlailMode => {
  const back = st.freedAt + r.retractTicks;
  if (t < back) return 'retract';
  const c = rehearsalClock(r, fd, t);
  return c.start < back ? 'up' : c.mode;
};

/** The actor holding a chain's hand end. */
const chainHolder = (
  state: SimulationState,
  owner: number
): ActorState | null =>
  owner === -1
    ? state.player
    : owner >= 0
      ? (state.ghosts[owner] ?? null)
      : null;

/** Standing on a brace plate (`chain.ts`'s rule): never hauled. */
const onBrace = (
  state: SimulationState,
  a: ActorState,
  ctx: GaolerContext
): boolean => {
  if (!a.alive || !a.onGround) return false;
  const feet = a.y + ctx.actorHeight;
  const cx = a.x + ctx.actorWidth / 2;
  return (state.level.braces ?? []).some(
    (b) => Math.abs(feet - b.y) <= 2 && cx >= b.x - 2 && cx <= b.x + b.width + 2
  );
};

const heldOn = (state: SimulationState, id: string): ChainState | undefined =>
  shackleChains(state, id).find((c) => c.phase === 'attached');

/** Ticks left on an anchor: a tie's tether, or a braced hold's red ticks. */
export const gaolerAnchorLeft = (
  state: SimulationState,
  st: GaolerRehearsalFlailState,
  pip: string,
  power: GaolerPower
): number => {
  if (st.mode !== 'anchored') return 0;
  if (st.anchor === 'tie') {
    return gaolerTetherLeft(st.anchoredAt, power, state.tick, state.loadout);
  }
  const c = heldOn(state, gaolerRehearsalRingId(pip));
  const over = state.chain?.kit.overTicks ?? 60;
  return c ? Math.max(0, over - c.overTicks) : 0;
};

/** Its anchor goes: every chain on the ring snaps and it retracts. */
const freeRehearsal = (
  state: SimulationState,
  st: GaolerRehearsalFlailState,
  pip: string,
  reason: string
): void => {
  const id = gaolerRehearsalRingId(pip);
  for (const c of shackleChains(state, id)) snapChain(state, c, 'tension');
  st.mode = 'retract';
  st.modeAt = state.tick;
  st.anchor = null;
  st.anchoredAt = -1;
  st.anchoredBy = -2;
  st.freedAt = state.tick;
  state.events.push(`gaoler-r-freed:${pip}:${reason}`);
};

/** Resting, its ring takes a tie at a post or a braced hold: it stays down. */
const tryAnchor = (
  state: SimulationState,
  st: GaolerRehearsalFlailState,
  pip: string,
  ctx: GaolerContext
): void => {
  const id = gaolerRehearsalRingId(pip);
  const tied = tiedOn(state, id);
  const held = tied ? undefined : heldOn(state, id);
  const holder = held ? chainHolder(state, held.owner) : null;
  const c = tied ?? (holder && onBrace(state, holder, ctx) ? held : undefined);
  if (!c) return;
  st.mode = 'anchored';
  st.modeAt = state.tick;
  st.anchor = tied ? 'tie' : 'hold';
  st.anchoredAt = state.tick;
  st.anchoredBy = c.owner;
  // A braced hold is over-tensioned at once.
  if (!tied) strainChain(c);
  state.events.push(`gaoler-r-anchored:${pip}:${c.owner}:${st.anchor}`);
};

/** An anchored flail: its tie strains then rips; its brace hold strains. */
const stepAnchor = (
  state: SimulationState,
  st: GaolerRehearsalFlailState,
  pip: string,
  power: GaolerPower,
  ctx: GaolerContext
): void => {
  const id = gaolerRehearsalRingId(pip);
  if (st.anchor === 'tie') {
    const c = tiedOn(state, id);
    const left = gaolerTetherLeft(
      st.anchoredAt,
      power,
      state.tick,
      state.loadout
    );
    if (!c) {
      freeRehearsal(state, st, pip, 'loose');
    } else if (left <= 0) {
      state.events.push(`gaoler-ripped:${pip}:${c.owner}`);
      freeRehearsal(state, st, pip, 'ripped');
    } else if (left <= power.strainShowTicks) {
      strainChain(c);
    }
    return;
  }
  const c = heldOn(state, id);
  const holder = c ? chainHolder(state, c.owner) : null;
  if (!c || !holder) {
    freeRehearsal(state, st, pip, 'snapped');
  } else if (!onBrace(state, holder, ctx)) {
    freeRehearsal(state, st, pip, 'hauled');
  } else {
    strainChain(c);
  }
};

/**
 * The rehearsal flails' turn: anchors strain and rip, clocks wind up, slam
 * (killing in their zone) and rest (their rings take a hook; the spiked
 * balls kill to touch); a rest that ends unanchored tears its chains away.
 */
const stepRehearsal = (
  state: SimulationState,
  g: GaolerState,
  r: GaolerRehearsalDef,
  power: GaolerPower,
  ctx: GaolerContext
): void => {
  const t = state.tick;
  const flails = g.rehearsal?.flails ?? [];
  r.flails.forEach((fd, i) => {
    const st = flails[i];
    if (!st || state.status !== 'running') return;
    if (st.mode === 'anchored') stepAnchor(state, st, fd.pip, power, ctx);
    if (st.mode !== 'anchored') {
      const mode = rehearsalMode(r, fd, st, t);
      if (st.mode === 'rest' && mode !== 'rest') {
        const id = gaolerRehearsalRingId(fd.pip);
        for (const c of shackleChains(state, id)) {
          state.events.push(`gaoler-tore:${c.owner}`);
          snapChain(state, c, 'tension');
        }
      }
      if (mode !== st.mode) {
        st.mode = mode;
        st.modeAt = t;
        if (mode === 'windup' || mode === 'slam') {
          state.events.push(`gaoler-r-${mode}:${fd.pip}`);
        }
      }
      const floor = rehearsalFloor(fd, power);
      if (mode === 'slam') {
        killIn(
          state,
          g,
          ctx,
          {
            x: fd.zone[0],
            y: floor - power.flail.slamH,
            w: fd.zone[1] - fd.zone[0],
            h: power.flail.slamH,
          },
          'Flattened by the Gaoler’s flail!'
        );
        if (state.status !== 'running') return;
      }
      if (mode === 'rest') tryAnchor(state, st, fd.pip, ctx);
    }
    if (st.mode === 'rest' || st.mode === 'anchored') {
      const br = power.flail.ballR;
      const floor = rehearsalFloor(fd, power);
      killIn(
        state,
        g,
        ctx,
        { x: fd.ring.x - br, y: floor - 2 * br, w: 2 * br, h: 2 * br },
        'Spiked by the Gaoler’s flail!'
      );
    }
  });
};

/** The rehearsal flails' rings while their balls lie on the floor. */
const rehearsalPoints = (
  state: SimulationState,
  g: GaolerState,
  r: GaolerRehearsalDef
): ShacklePoint[] =>
  r.flails.flatMap((fd, i) => {
    const st = g.rehearsal?.flails[i];
    if (!st || (st.mode !== 'rest' && st.mode !== 'anchored')) return [];
    const id = gaolerRehearsalRingId(fd.pip);
    return [
      {
        id,
        x: fd.ring.x,
        y: fd.ring.y,
        hookable: st.mode === 'rest' && shackleChains(state, id).length === 0,
      },
    ];
  });

const phaseBreak = (state: SimulationState, g: GaolerState): void => {
  if (!isFinalGaolerPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: the padlock springs, his armour falls in, the door unlocks.
  g.defeated = true;
  g.defeatedAt = state.tick;
  state.events.push('gaoler-defeated');
};

/** The arrow's line passes within `r` of the keyhole, ahead of its tip. */
export const aimedAt = (shot: ShotState, k: Point, r: number): boolean => {
  const dx = k.x - shot.x;
  const dy = k.y - shot.y;
  const v2 = shot.vx * shot.vx + shot.vy * shot.vy;
  if (v2 === 0) return dx * dx + dy * dy <= r * r;
  const cross = shot.vx * dy - shot.vy * dx;
  const dot = shot.vx * dx + shot.vy * dy;
  return cross * cross <= r * r * v2 && dot >= -r * Math.sqrt(v2);
};

/**
 * Arrows on his iron: one aimed into the keyhole flies on to it (it passes
 * in front of his plate) and turns the lock if it's open and its archer is
 * free of his chains; anything else snaps.
 */
const stepArrows = (
  state: SimulationState,
  g: GaolerState,
  def: GaolerPhaseDef,
  power: GaolerPower
): void => {
  const t = state.tick;
  const box = gaolerBox(g, power);
  const key = gaolerKeyhole(g, power);
  const r = power.keyhole.radius;
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    const inside =
      shot.x >= box.x &&
      shot.x <= box.x + box.w &&
      shot.y >= box.y &&
      shot.y <= box.y + box.h;
    if (!inside || g.broken || g.defeated) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    const snap = (reason: string): void => {
      state.events.push(`gaoler-snap:${reason}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
    };
    if (!aimedAt(shot, key, r)) {
      snap('iron');
      continue;
    }
    // Still on its way to the keyhole (one tick's flight per step).
    const ahead = (key.x - shot.x) * shot.vx + (key.y - shot.y) * shot.vy;
    // Math.sqrt, not Math.hypot: hypot's rounding differs between engines.
    const v = Math.sqrt(shot.vx * shot.vx + shot.vy * shot.vy) / 60;
    const kx = key.x - shot.x;
    const ky = key.y - shot.y;
    if (ahead > 0 && Math.sqrt(kx * kx + ky * ky) > v / 2 + 1) {
      kept.push(shot);
      continue;
    }
    if (shot.kind !== 'stun') {
      snap('iron');
      continue;
    }
    if (gaolerStaggered(g, power, t, state.loadout)) {
      snap('staggered');
      continue;
    }
    if (!gaolerKeyholeOpen(state, g, def)) {
      snap('shut');
      continue;
    }
    // Daily 47: three anchors take three actors, so any archer may shoot.
    if (!def.rehearsal && gaolerBinds(state, owner)) {
      snap('bound');
      continue;
    }
    g.staggerAt = t;
    g.staggerOwner = owner;
    g.walking = false;
    // A rehearsal lock breaks one seal; the last one breaks the phase.
    g.sealsBroken = def.rehearsal ? g.sealsBroken + 1 : def.seals;
    state.events.push(`gaoler-stagger:${owner}:${g.sealsBroken}`);
    if (g.sealsBroken >= def.seals) phaseBreak(state, g);
  }
  state.shots = kept;
};

/** Publishes his rings (and his clanking body) for the chain. */
const publish = (
  state: SimulationState,
  g: GaolerState,
  def: GaolerPhaseDef,
  power: GaolerPower
): void => {
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  const points: ShacklePoint[] = def.rehearsal
    ? rehearsalPoints(state, g, def.rehearsal)
    : [];
  g.flails.forEach((f, i) => {
    if (f.mode !== 'out' && f.mode !== 'anchored') return;
    const ring = gaolerFlailRing(g, f, power);
    points.push({
      id: GAOLER_FLAIL_RINGS[i] ?? '',
      x: ring.x,
      y: ring.y,
      hookable: f.mode === 'out' && ringFree(state, i),
    });
  });
  if (def.shears && (g.shears === 'telegraph' || g.shears === 'held')) {
    const gl = gaolerGauntlet(g, power);
    points.push({
      id: GAOLER_GAUNTLET,
      x: gl.x,
      y: gl.y,
      hookable:
        g.shears === 'telegraph' &&
        shackleChains(state, GAOLER_GAUNTLET).length === 0,
    });
  }
  points.push({
    id: GAOLER_BODY,
    x: g.x,
    y: g.feet - power.bodyH / 2,
    hookable: false,
    catchBox: gaolerBox(g, power),
  });
  state.shackles = points;
};

/**
 * The Gaoler's turn, after every body, chain and arrow moved this tick: his
 * schedule, flails, shears and walk, arrows on his keyhole, his lethal body,
 * and his rings for the chain.
 */
export const stepGaoler = (
  state: SimulationState,
  ctx: GaolerContext
): void => {
  const g = state.gaoler;
  const power = gaolerPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = gaolerPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  const staggered = gaolerStaggered(g, power, state.tick, state.loadout);
  if (def.rehearsal) {
    // Daily 47: his flails keep their clocks through a stagger.
    stepRehearsal(state, g, def.rehearsal, power, ctx);
    if (state.status !== 'running') return;
  } else {
    if (!staggered) stepSchedule(state, g, def, power, ctx);
    for (let i = 0; i < g.flails.length; i += 1) {
      stepFlail(state, g, power, ctx, i);
      if (state.status !== 'running') return;
    }
  }
  if (def.shears && !staggered) stepShears(state, g, power);
  stepArrows(state, g, def, power);
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  killIn(state, g, ctx, gaolerBox(g, power), 'Crushed against the Gaoler!');
  if (state.status !== 'running') return;
  publish(state, g, def, power);
};

/** The cell-block door opens once he is defeated (last phase). */
export const gaolerExitOpen = (g: GaolerState): boolean => g.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const gaolerSealCount = (level: LevelDef): number =>
  (level.gaoler ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const gaolerSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.gaoler;
  if (!g) return [];
  return (state.level.gaoler ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const gaolerBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.gaoler;
  const power = gaolerPower(state.level);
  const def = g ? gaolerPhase(state.level, g.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !power || !def) return say('calm', '');
  const t = state.tick;
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Unlocked')
      : say('vulnerable', 'Unlocked · to the cell-block door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (def.rehearsal) {
    const r = def.rehearsal;
    const pips = gaolerLockPips(g, def) ?? [];
    const lock = `Lock ${g.sealsBroken + 1} of ${r.locks.length} · ${pips.join(' + ')}`;
    if (gaolerStaggered(g, power, t, state.loadout)) {
      return say('vulnerable', `${lock} · lights after the stagger`);
    }
    if (gaolerKeyholeOpen(state, g, def)) {
      const left = Math.min(
        ...pips.map((pip) => {
          const i = r.flails.findIndex((f) => f.pip === pip);
          const st = g.rehearsal?.flails[i];
          return st ? gaolerAnchorLeft(state, st, pip, power) : 0;
        })
      );
      return say('vulnerable', `${lock} · keyhole open · ${secs(left)}s`);
    }
    const held = pips.filter((pip) => rehearsalAnchored(g, def, pip));
    return say(
      'calm',
      held.length > 0 ? `${lock} · ${held.join(' + ')} held` : lock
    );
  }
  if (gaolerKeyholeOpen(state, g, def)) {
    const first = Math.min(
      ...[
        g.flails[0].tiedAt,
        def.shears ? g.gauntletTiedAt : g.flails[1].tiedAt,
      ]
    );
    return say(
      'vulnerable',
      `Keyhole open · ${secs(gaolerTetherLeft(first, power, t, state.loadout))}s · a free hand shoots`
    );
  }
  if (g.shears === 'telegraph') {
    return say(
      'windup',
      `Shears open · snip in ${secs(g.shearsAt + power.shears.telegraph - t)}s · tie his hand`
    );
  }
  const winding = g.flails.find((f) => f.mode === 'windup');
  if (winding) {
    const w = gaolerWindup(winding, power, t);
    const verb = winding.throwMode === 'slam' ? 'Slam' : 'Sweep';
    const side = winding.side < 0 ? 'west' : 'east';
    return say('windup', `${verb} ${side} in ${secs(w?.ticksLeft ?? 0)}s`);
  }
  const anchored = g.flails.filter((f) => f.mode === 'anchored').length;
  if (anchored > 0) {
    return say(
      'calm',
      def.shears
        ? g.walking
          ? 'Flail tied · he walks to cut it'
          : 'Flail tied'
        : `${anchored} of 2 flails tied`
    );
  }
  if (g.flails.some((f) => f.mode === 'out')) {
    return say('calm', 'Flail embedded · its ring is open');
  }
  return say('calm', 'Swinging his flails');
};
