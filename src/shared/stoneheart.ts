import type { StoneSentinelPower } from './bosses';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import { pendulumHitsBox } from './pendulums';
import type { Loadout } from './api';
import { shackleChains, type ShacklePoint } from './chain';
import { damageWindowMultiplier, sealHitBonus } from './satchel';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 36 · The Stoneheart Knight (the Starlit Reach's finale, in the
 * Pendulum Gallery). Its power is `stone-sentinel` (`bosses.ts`); this
 * module holds its rules, one phase per segment:
 * - **Petrifying Gaze** (on a schedule): echoes in the zone in front of it
 *   (from its front face, from its feet up `bandPx`) become statues (the
 *   engine's `petrified` fate); you die there. Stone and statues between it
 *   and a body (overlapping that body's height) shield it, nearest first, so
 *   an echo turning to stone shields whoever stands behind it.
 * - **Charge** (P1–P2): straight ahead at 360 px/s until a statue, stone or
 *   the hall's end. A statue stops it and cracks; a cracked statue shatters
 *   (and still stops it). Stone it rams (the shelves) is smashed: whoever
 *   stood on it falls. Its body kills whatever it touches, charging or not.
 * - **Roar** after every stop (and P3's slam): the breastplate parts and the
 *   heart is exposed. Only a level Stun Arrow from in front, at heart height,
 *   reaches it: a stagger (120 ticks) and seals, then a 240-tick white rim
 *   that snaps arrows. Anything else snaps on stone.
 * - **Takedown** (P2): a pendulum jammed by a statue that its charge
 *   shatters swings free; when that blade reaches it, two seals break.
 * - **Sword Slam** (P3): a shockwave along the hall floor kills whoever
 *   stands on it.
 * Every rule is a pure function of the phase tick and the run's state, so
 * the server replays a clear exactly. Spec: plans/campaign/bosses/
 * stoneheart-knight.md and stages/stage_036.md.
 */

/** A beat that repeats: at `first`, then every `every` ticks. */
export type StoneheartBeat = { first: number; every: number };

/**
 * A gaze: its zone runs `lengthPx` ahead of its front face and `bandPx`
 * tall, its foot `liftPx` (default 0) above the Knight's feet.
 */
export type StoneheartGaze = StoneheartBeat & {
  lengthPx: number;
  bandPx: number;
  liftPx?: number;
};

/**
 * Daily 46: the Phase Break is a tie. Once every heart seal is broken, a
 * ring on its belt (`behindFront` px behind its front face, `up` px above
 * its feet) shows in its roars; a chain hooked to it and tied to post
 * `postId` breaks the last seal.
 */
export type StoneheartBeltDef = {
  postId: string;
  up: number;
  behindFront: number;
};

/** The belt ring's shackle id (`SimulationState.shackles`). */
export const STONEHEART_BELT = 'stoneheart-belt';

/** One phase of the fight (one segment of the chamber). */
export type StoneheartPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks; the last one is its Phase Break. */
  seals: number;
  /** Seals one heart hit breaks (P3: 2). */
  heartSeals: number;
  /**
   * P2: a blade freed when its charge shatters the statue jamming it breaks
   * `seals` when it strikes it. Heart hits never take those seals.
   */
  takedown?: { pendulumId: string; seals: number };
  /** Its post: body centre x and feet y. It walks back here after a roar. */
  post: Point;
  /** The hall floor its slam's shockwave runs along (y of its top). */
  floorY: number;
  /** The gaze: the zone runs `lengthPx` ahead of its front face, `bandPx` up from its feet. */
  gaze: StoneheartGaze;
  /** Daily 46: a second gaze on its own beat (a higher band, `liftPx`). */
  highGaze?: StoneheartGaze;
  /** Daily 46: nothing shields a body from its gazes, not stone, not statues. */
  gazePierces?: boolean;
  /**
   * Daily 46: a charge that meets no statue skids to a halt with its front
   * face here (no roar) and walks back, short of the hall's end.
   */
  skidX?: number;
  /** Daily 46: the last seal is a belt ring tied to a post (`StoneheartBeltDef`). */
  belt?: StoneheartBeltDef;
  charge?: StoneheartBeat;
  slam?: StoneheartBeat;
  /** The heart stays exposed this long after each stop or slam. */
  roarTicks: number;
  /**
   * Platforms, crates, spikes and pendulums that exist only in this phase.
   * Pieces in no phase's layer exist in all.
   */
  layer: string[];
  /** Stone its charge smashes when it rams it (the shelves). */
  smashable?: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

export type StoneheartMode = 'post' | 'walk' | 'charge' | 'roar' | 'stagger';

export type StoneheartState = {
  phase: number;
  /** Body centre x and feet y. */
  x: number;
  feet: number;
  facing: 1 | -1;
  mode: StoneheartMode;
  /** The tick the mode began, and (roar) the tick it ends. */
  modeAt: number;
  modeUntil: number;
  sealsBroken: number;
  /** Of those, broken by heart hits. */
  heartSeals: number;
  /** The last stagger (-1 never) and who caused it (-1 you, else the echo). */
  staggerAt: number;
  staggerOwner: number;
  /** Charge hits on each statue, by clone index. */
  cracks: number[];
  /** Stone it smashed (no longer solid this run). */
  smashed: string[];
  /** Pendulums freed by its own charge: their blade takes it down. */
  armed: string[];
  /** What its last charge ran into, and when (presentation). */
  lastStop: '' | 'crack' | 'shatter' | 'smash' | 'wall' | 'skid';
  lastStopAt: number;
  /** The last gaze and slam (presentation). */
  lastGazeAt: number;
  /** Daily 46: whether the last gaze was the high one. */
  lastGazeHigh: boolean;
  lastSlamAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

export type StoneheartContext = {
  actorWidth: number;
  actorHeight: number;
  worldWidth: number;
  solidPlatforms: PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

type Box = { x: number; y: number; w: number; h: number };

/**
 * Its body kills a little past its box (wings and sword): nobody stands
 * flush against it, not even between it and a blade it stopped on.
 */
const CRUSH_REACH = 2;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's stone-sentinel power, if the Knight runs it. */
export const stoneheartPower = (level: LevelDef): StoneSentinelPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'stone-sentinel' && level.stoneheart?.length
    ? p
    : null;
};

export const stoneheartPhase = (
  level: LevelDef,
  phase: number
): StoneheartPhaseDef | null => level.stoneheart?.[phase] ?? null;

export const isFinalStoneheartPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.stoneheart?.length ?? 1) - 1;

/** Stone the renderer draws itself (it can be smashed). */
export const stoneheartDrawsPlatform = (level: LevelDef, id: string): boolean =>
  Boolean(level.stoneheart?.some((p) => p.smashable?.includes(id)));

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer (plus what
 * belongs to no layer), and the phase's quiver. Other chambers come back
 * unchanged.
 */
export const stoneheartPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.stoneheart;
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
    spikes: level.spikes.filter(keep),
    ...(level.pendulums ? { pendulums: level.pendulums.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createStoneheartState = (
  level: LevelDef,
  segment: number
): StoneheartState | null => {
  const def = stoneheartPhase(level, segment);
  if (!stoneheartPower(level) || !def) return null;
  return {
    phase: segment,
    x: def.post.x,
    feet: def.post.y,
    facing: level.boss?.faceLeft === false ? 1 : -1,
    mode: 'post',
    modeAt: 0,
    modeUntil: 0,
    sealsBroken: 0,
    heartSeals: 0,
    staggerAt: -1,
    staggerOwner: -2,
    cracks: [],
    smashed: [],
    armed: [],
    lastStop: '',
    lastStopAt: -1,
    lastGazeAt: -1,
    lastGazeHigh: false,
    lastSlamAt: -1,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Its clock and body ────────────────────────────────────────────────────

/** Ticks until a beat lands at or after `tick` (0 on it; -1 for no beat). */
export const beatIn = (
  beat: StoneheartBeat | undefined,
  tick: number
): number => {
  if (!beat) return -1;
  if (tick <= beat.first) return beat.first - tick;
  const every = Math.max(1, beat.every);
  const r = (tick - beat.first) % every;
  return r === 0 ? 0 : every - r;
};

/** Its body box (arrows reach it, it kills what it touches). */
export const stoneheartBox = (
  sk: Pick<StoneheartState, 'x' | 'feet'>,
  power: StoneSentinelPower
): Box => ({
  x: sk.x - power.bodyW / 2,
  y: sk.feet - power.bodyH,
  w: power.bodyW,
  h: power.bodyH,
});

/** The x of its front face (the way it faces). */
export const stoneheartFront = (
  sk: Pick<StoneheartState, 'x' | 'facing'>,
  power: StoneSentinelPower
): number => sk.x + (sk.facing * power.bodyW) / 2;

/** Its heart, deep in the socket behind its front face. */
export const stoneheartHeart = (
  sk: Pick<StoneheartState, 'x' | 'feet' | 'facing'>,
  power: StoneSentinelPower
): Point => ({
  x: stoneheartFront(sk, power) - sk.facing * power.heartBehindFront,
  y: sk.feet - power.heartHeight,
});

/** The gaze zone from where it stands now (the low gaze unless given one). */
export const gazeZone = (
  sk: Pick<StoneheartState, 'x' | 'feet' | 'facing'>,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower,
  gaze: StoneheartGaze = def.gaze
): Box => {
  const front = stoneheartFront(sk, power);
  const len = gaze.lengthPx;
  return {
    x: sk.facing < 0 ? front - len : front,
    y: sk.feet - (gaze.liftPx ?? 0) - gaze.bandPx,
    w: len,
    h: gaze.bandPx,
  };
};

/** Seals heart hits can break in a phase (the rest: a takedown or the belt). */
const heartCap = (def: StoneheartPhaseDef): number =>
  def.seals - (def.takedown?.seals ?? 0) - (def.belt ? 1 : 0);

/** Daily 46: its belt ring, where it would show. */
export const stoneheartBelt = (
  sk: Pick<StoneheartState, 'x' | 'feet' | 'facing'>,
  belt: StoneheartBeltDef,
  power: StoneSentinelPower
): Point => ({
  x: stoneheartFront(sk, power) - sk.facing * belt.behindFront,
  y: sk.feet - belt.up,
});

/** Daily 46: the belt ring shows (hookable) in a roar once the heart is spent. */
export const stoneheartBeltOpen = (
  sk: StoneheartState,
  def: StoneheartPhaseDef
): boolean =>
  Boolean(def.belt) &&
  !sk.broken &&
  !sk.defeated &&
  sk.mode === 'roar' &&
  sk.heartSeals >= heartCap(def);

export const stoneheartStaggered = (
  sk: StoneheartState,
  power: StoneSentinelPower,
  tick: number,
  loadout?: Loadout
): boolean =>
  sk.staggerAt >= 0 &&
  tick - sk.staggerAt <
    Math.round(power.staggerTicks * damageWindowMultiplier(loadout));

/** The white rim after a stagger: arrows snap off it. */
export const stoneheartRim = (
  sk: StoneheartState,
  power: StoneSentinelPower,
  tick: number,
  loadout?: Loadout
): boolean => {
  if (sk.staggerAt < 0) return false;
  const since = tick - sk.staggerAt;
  const dur = Math.round(power.staggerTicks * damageWindowMultiplier(loadout));
  return since >= dur && since < dur + power.staggerCooldownTicks;
};

/** What it is about to do (its telegraph), if anything. */
export type StoneheartTelegraph = {
  kind: 'gaze' | 'charge' | 'slam';
  ticksLeft: number;
  /** 0 → 1 through the telegraph. */
  progress: number;
  /** Daily 46: the high gaze (`highGaze`). */
  high?: boolean;
};

export const stoneheartTelegraph = (
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower,
  tick: number
): StoneheartTelegraph | null => {
  if (sk.broken || sk.defeated || sk.mode === 'stagger') return null;
  const tell = (
    kind: StoneheartTelegraph['kind'],
    beat: StoneheartBeat | undefined,
    len: number,
    high = false
  ): StoneheartTelegraph | null => {
    const left = beatIn(beat, tick + 1) + 1;
    if (!beat || left <= 0 || left > len) return null;
    const out = { kind, ticksLeft: left, progress: 1 - left / len };
    return high ? { ...out, high } : out;
  };
  return (
    (sk.mode !== 'charge' && tell('gaze', def.gaze, power.gazeTelegraph)) ||
    (sk.mode !== 'charge' &&
      tell('gaze', def.highGaze, power.gazeTelegraph, true)) ||
    ((sk.mode === 'post' || sk.mode === 'walk') &&
      tell('charge', def.charge, power.chargeTelegraph)) ||
    tell('slam', def.slam, power.slamTelegraph) ||
    null
  );
};

// ── Its turn ──────────────────────────────────────────────────────────────

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState, ctx: StoneheartContext): Box => ({
  x: a.x,
  y: a.y,
  w: ctx.actorWidth,
  h: ctx.actorHeight,
});

const phaseBreak = (state: SimulationState, sk: StoneheartState): void => {
  if (!isFinalStoneheartPhase(state.level, sk.phase)) {
    sk.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${sk.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: it kneels, crumbles to slate, and the gallery door opens.
  sk.defeated = true;
  sk.defeatedAt = state.tick;
  state.events.push('stoneheart-defeated');
};

/** Kills whoever its body touches: an echo is cut down, you die. */
const crushTouching = (
  state: SimulationState,
  sk: StoneheartState,
  power: StoneSentinelPower,
  ctx: StoneheartContext
): void => {
  const body = stoneheartBox(sk, power);
  const box = {
    x: body.x - CRUSH_REACH,
    y: body.y,
    w: body.w + CRUSH_REACH * 2,
    h: body.h,
  };
  for (const g of state.ghosts) {
    if (g.alive && overlaps(actorBox(g, ctx), box)) {
      ctx.endClone(g, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!g.alive) state.events.push(`clone-shot:${g.ghostIndex}:knight`);
    }
  }
  if (state.player.alive && overlaps(actorBox(state.player, ctx), box)) {
    ctx.failRun(
      'knight',
      sk.mode === 'charge'
        ? 'Run down by the Stoneheart Knight!'
        : 'Crushed by the Stoneheart Knight!'
    );
  }
};

/** After a roar or a stagger: walk back to its post (P3 never left it). */
const settle = (sk: StoneheartState, def: StoneheartPhaseDef, t: number) => {
  sk.mode = Math.abs(sk.x - def.post.x) < 0.5 ? 'post' : 'walk';
  sk.modeAt = t;
};

const startRoar = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef
): void => {
  sk.mode = 'roar';
  sk.modeAt = state.tick;
  sk.modeUntil = state.tick + def.roarTicks;
  state.events.push('stoneheart-roar');
};

/** One tick of a charge: on until a statue, stone or the hall's end. */
const stepCharge = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower,
  ctx: StoneheartContext
): void => {
  const front = stoneheartFront(sk, power);
  const next = front + (sk.facing * power.chargePxPerSec) / 60;
  const top = sk.feet - power.bodyH;
  const west = sk.facing < 0;
  // The face of each thing ahead it would reach this tick.
  const ahead = (face: number): boolean =>
    west
      ? face <= front + 0.5 && face >= next
      : face >= front - 0.5 && face <= next;
  const nearer = (face: number, than: number): boolean =>
    west ? face > than : face < than;
  // The hall's end is the last stop; a statue or stone nearer comes first.
  const wall = west ? 0 : ctx.worldWidth;
  let stopAt = ahead(wall) ? wall : west ? -Infinity : Infinity;
  let stopBy:
    | { kind: 'statue'; idx: number }
    | { kind: 'stone'; id: string }
    | { kind: 'skid' }
    | null = null;
  // Daily 46: the skid line (it halts there without a roar).
  if (
    def.skidX !== undefined &&
    ahead(def.skidX) &&
    (!Number.isFinite(stopAt) || nearer(def.skidX, stopAt))
  ) {
    stopAt = def.skidX;
    stopBy = { kind: 'skid' };
  }
  for (const g of state.ghosts) {
    if (g.fate !== 'petrified') continue;
    if (g.y >= sk.feet || g.y + ctx.actorHeight <= top) continue;
    const face = west ? g.x + ctx.actorWidth : g.x;
    if (ahead(face) && nearer(face, stopAt)) {
      stopAt = face;
      stopBy = { kind: 'statue', idx: g.ghostIndex };
    }
  }
  for (const p of ctx.solidPlatforms) {
    if (p.style === 'ledge' || p.solidFor || sk.smashed.includes(p.id))
      continue;
    if (p.y >= sk.feet || p.y + p.height <= top) continue;
    const face = west ? p.x + p.width : p.x;
    if (ahead(face) && nearer(face, stopAt)) {
      stopAt = face;
      stopBy = { kind: 'stone', id: p.id };
    }
  }
  if (!Number.isFinite(stopAt)) {
    sk.x += next - front;
    return;
  }
  sk.x = stopAt - (sk.facing * power.bodyW) / 2;
  const t = state.tick;
  sk.lastStopAt = t;
  if (stopBy?.kind === 'skid') {
    sk.lastStop = 'skid';
    state.events.push(`stoneheart-skid:${Math.round(stopAt)}`);
    settle(sk, def, t);
    return;
  }
  if (stopBy?.kind === 'statue') {
    const i = stopBy.idx;
    sk.cracks[i] = (sk.cracks[i] ?? 0) + 1;
    if ((sk.cracks[i] ?? 0) >= power.statueHits) {
      const g = state.ghosts[i];
      if (g) {
        g.fate = 'shattered';
        g.fateTick = t;
      }
      sk.lastStop = 'shatter';
      state.events.push(`stoneheart-shatter:${i}`);
      // A blade this statue held swings free, and it is its own undoing.
      for (const pd of state.pendulums) {
        if (pd.halted === `g${i}` && !sk.armed.includes(pd.id)) {
          sk.armed.push(pd.id);
        }
      }
    } else {
      sk.lastStop = 'crack';
      state.events.push(`stoneheart-crack:${i}`);
    }
  } else if (stopBy?.kind === 'stone' && def.smashable?.includes(stopBy.id)) {
    sk.smashed.push(stopBy.id);
    sk.lastStop = 'smash';
    state.events.push(`stoneheart-smash:${stopBy.id}`);
  } else {
    sk.lastStop = 'wall';
    state.events.push(`stoneheart-impact:${Math.round(stopAt)}`);
  }
  startRoar(state, sk, def);
};

/** The gaze lands: echoes in the zone turn to stone, you die. */
const stepGaze = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower,
  ctx: StoneheartContext,
  gaze: StoneheartGaze = def.gaze
): void => {
  const high = gaze !== def.gaze;
  sk.lastGazeAt = state.tick;
  sk.lastGazeHigh = high;
  state.events.push(high ? 'stoneheart-gaze-high' : 'stoneheart-gaze');
  const zone = gazeZone(sk, def, power, gaze);
  const front = stoneheartFront(sk, power);
  const west = sk.facing < 0;
  const blockers: Box[] = [
    ...ctx.solidPlatforms
      .filter(
        (p) => p.style !== 'ledge' && !p.solidFor && !sk.smashed.includes(p.id)
      )
      .map((p) => ({ x: p.x, y: p.y, w: p.width, h: p.height })),
    ...state.ghosts
      .filter((g) => g.fate === 'petrified')
      .map((g) => actorBox(g, ctx)),
  ];
  const seen = [state.player, ...state.ghosts]
    .filter((a) => a.alive && overlaps(actorBox(a, ctx), zone))
    // Nearest first: a body turned to stone shields whoever is behind it.
    .sort((a, b) => (west ? b.x - a.x : a.x - b.x));
  for (const a of seen) {
    const box = actorBox(a, ctx);
    const near = west ? box.x + box.w : box.x;
    // Daily 46: a piercing gaze sees through stone and statues alike.
    const shielded =
      !def.gazePierces &&
      blockers.some(
        (b) =>
          b.y < box.y + box.h &&
          b.y + b.h > box.y &&
          (west
            ? b.x + b.w > near + 0.001 && b.x < front
            : b.x < near - 0.001 && b.x + b.w > front)
      );
    if (shielded) continue;
    if (!a.isGhost) {
      ctx.failRun('knight', "Turned to stone by the Knight's gaze!");
      // An Aegis can absorb it: you aren't stone, so it sweeps on past you.
      if (state.status !== 'running') return;
      continue;
    }
    ctx.endClone(a, 'petrified');
    // An Aegis may take it: not stone, so it shields nobody behind it.
    if (a.alive) continue;
    state.events.push(`clone-petrified:${a.ghostIndex}:knight-gaze`);
    blockers.push(box);
  }
};

/** The Sword Slam: a shockwave along the hall floor. */
const stepSlam = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  ctx: StoneheartContext
): void => {
  sk.lastSlamAt = state.tick;
  state.events.push('stoneheart-slam');
  const onFloor = (a: ActorState): boolean =>
    a.alive && a.onGround && Math.abs(a.y + ctx.actorHeight - def.floorY) < 0.5;
  for (const g of state.ghosts) {
    if (onFloor(g)) {
      ctx.endClone(g, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!g.alive) {
        state.events.push(`clone-shot:${g.ghostIndex}:knight-slam`);
      }
    }
  }
  if (onFloor(state.player)) {
    ctx.failRun('knight', "Thrown by the Knight's shockwave!");
    // An Aegis can absorb it: then it roars as usual.
    if (state.status !== 'running') return;
  }
  startRoar(state, sk, def);
};

/** Arrows that reached its body: the heart takes a level one, or they snap. */
const stepArrows = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower
): void => {
  const t = state.tick;
  const box = stoneheartBox(sk, power);
  const heart = stoneheartHeart(sk, power);
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    const inside =
      shot.x >= box.x &&
      shot.x <= box.x + box.w &&
      shot.y >= box.y &&
      shot.y <= box.y + box.h;
    if (!inside || sk.broken || sk.defeated) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    const snap = (reason: string): void => {
      state.events.push(`stoneheart-snap:${reason}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
    };
    // Deep in its socket: only a level Stun Arrow from in front, at heart
    // height, reaches the heart.
    if (shot.kind !== 'stun' || shot.vy !== 0 || shot.vx * sk.facing >= 0) {
      snap('stone');
      continue;
    }
    if (Math.abs(shot.y - heart.y) > power.heartRadius) {
      snap('stone');
      continue;
    }
    if (
      sk.mode === 'stagger' ||
      stoneheartStaggered(sk, power, t, state.loadout)
    ) {
      snap('staggered');
      continue;
    }
    if (stoneheartRim(sk, power, t, state.loadout)) {
      snap('rim');
      continue;
    }
    if (sk.mode !== 'roar') {
      snap('closed');
      continue;
    }
    // A stagger: it kneels, the heart flaring; seals break.
    const cap = heartCap(def);
    const leftBefore = cap - sk.heartSeals;
    // A plain hit's seals, plus any loadout bonus that stops short of the
    // phase's last seal (the bonus never takes a seal away).
    const plain = Math.min(def.heartSeals, leftBefore);
    const bonus = def.takedown ? 0 : sealHitBonus(state.loadout);
    const add = Math.max(
      0,
      plain,
      Math.min(def.heartSeals + bonus, leftBefore - 1)
    );
    sk.heartSeals += add;
    sk.sealsBroken += add;
    sk.staggerAt = t;
    sk.staggerOwner = owner;
    sk.mode = 'stagger';
    sk.modeAt = t;
    state.events.push(`stoneheart-stagger:${owner}:${sk.sealsBroken}`);
    if (sk.sealsBroken >= def.seals) phaseBreak(state, sk);
  }
  state.shots = kept;
};

/**
 * Daily 46: a chain tied from its belt ring to the belt post breaks the
 * last seal (the Phase Break); otherwise it publishes the ring for the
 * chain while it shows (a roar once the heart is spent).
 */
const stepBelt = (
  state: SimulationState,
  sk: StoneheartState,
  def: StoneheartPhaseDef,
  power: StoneSentinelPower
): void => {
  const belt = def.belt;
  if (!belt) return;
  const open = stoneheartBeltOpen(sk, def);
  const tied = shackleChains(state, STONEHEART_BELT).some(
    (c) =>
      c.phase === 'tied' && c.tie?.kind === 'post' && c.tie.id === belt.postId
  );
  if (open && tied) {
    sk.sealsBroken = Math.min(def.seals, sk.sealsBroken + 1);
    state.events.push(`stoneheart-shackled:${belt.postId}`);
    state.shackles = [];
    if (sk.sealsBroken >= def.seals) phaseBreak(state, sk);
    return;
  }
  if (!open) {
    state.shackles = [];
    return;
  }
  const ring = stoneheartBelt(sk, belt, power);
  const point: ShacklePoint = {
    id: STONEHEART_BELT,
    x: ring.x,
    y: ring.y,
    hookable: true,
    catchBox: stoneheartBox(sk, power),
  };
  state.shackles = [point];
};

/** The nearest live body (for which way it turns while walking back). */
const nearestX = (
  state: SimulationState,
  x: number,
  aw: number
): number | null => {
  let best: number | null = null;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const cx = a.x + aw / 2;
    if (best === null || Math.abs(cx - x) < Math.abs(best - x)) best = cx;
  }
  return best;
};

/**
 * The Knight's turn, after every body, blade and arrow moved this tick:
 * its stagger and roar run out, it walks or charges, its gaze, charge and
 * slam land on their beats, arrows reach it, a freed blade strikes it, and
 * its body crushes whatever it touches.
 */
export const stepStoneheart = (
  state: SimulationState,
  ctx: StoneheartContext
): void => {
  const sk = state.stoneheart;
  const power = stoneheartPower(state.level);
  if (!sk || !power || state.status !== 'running') return;
  if (sk.broken || sk.defeated) return;
  const def = stoneheartPhase(state.level, sk.phase);
  if (!def) return;
  const t = state.tick;

  if (
    sk.mode === 'stagger' &&
    !stoneheartStaggered(sk, power, t, state.loadout)
  ) {
    settle(sk, def, t);
  }
  if (sk.mode === 'roar' && t >= sk.modeUntil) settle(sk, def, t);

  if (sk.mode === 'walk') {
    const near = nearestX(state, sk.x, ctx.actorWidth);
    if (near !== null && Math.abs(near - sk.x) > 0.5) {
      sk.facing = near < sk.x ? -1 : 1;
    }
    const step = power.walkPxPerSec / 60;
    const dx = def.post.x - sk.x;
    if (Math.abs(dx) <= step) {
      sk.x = def.post.x;
      sk.mode = 'post';
      sk.modeAt = t;
    } else {
      sk.x += Math.sign(dx) * step;
    }
  } else if (sk.mode === 'charge') {
    stepCharge(state, sk, def, power, ctx);
  }

  if (
    (sk.mode === 'post' || sk.mode === 'walk') &&
    beatIn(def.charge, t) === 0
  ) {
    sk.mode = 'charge';
    sk.modeAt = t;
    state.events.push('stoneheart-charge');
  }
  if (
    sk.mode !== 'stagger' &&
    sk.mode !== 'charge' &&
    beatIn(def.gaze, t) === 0
  ) {
    stepGaze(state, sk, def, power, ctx);
    if (state.status !== 'running') return;
  }
  // Daily 46: the high gaze, on its own beat.
  if (
    def.highGaze &&
    sk.mode !== 'stagger' &&
    sk.mode !== 'charge' &&
    beatIn(def.highGaze, t) === 0
  ) {
    stepGaze(state, sk, def, power, ctx, def.highGaze);
    if (state.status !== 'running') return;
  }
  if (sk.mode !== 'stagger' && beatIn(def.slam, t) === 0) {
    stepSlam(state, sk, def, ctx);
    if (state.status !== 'running') return;
  }

  stepArrows(state, sk, def, power);
  if (sk.broken || sk.defeated) {
    if (def.belt) state.shackles = [];
    return;
  }
  stepBelt(state, sk, def, power);
  if (sk.broken || sk.defeated) return;

  // P2: a blade freed by its own charge comes back and strikes it.
  const td = def.takedown;
  if (td && sk.armed.includes(td.pendulumId)) {
    const box = stoneheartBox(sk, power);
    if (pendulumHitsBox(state, td.pendulumId, box.x, box.y, box.w, box.h)) {
      sk.armed = sk.armed.filter((id) => id !== td.pendulumId);
      sk.sealsBroken = Math.min(def.seals, sk.sealsBroken + td.seals);
      state.events.push(`stoneheart-takedown:${td.pendulumId}`);
      if (sk.sealsBroken >= def.seals) {
        phaseBreak(state, sk);
        return;
      }
      sk.staggerAt = t;
      sk.staggerOwner = -2;
      sk.mode = 'stagger';
      sk.modeAt = t;
    }
  }

  crushTouching(state, sk, power, ctx);
};

/** The gallery door opens once it is defeated (last phase). */
export const stoneheartExitOpen = (sk: StoneheartState): boolean => sk.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const stoneheartSealCount = (level: LevelDef): number =>
  (level.stoneheart ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const stoneheartSealsIntact = (state: SimulationState): boolean[] => {
  const sk = state.stoneheart;
  if (!sk) return [];
  return (state.level.stoneheart ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < sk.phase) return false;
      if (i > sk.phase) return true;
      if (sk.broken || sk.defeated) return false;
      return k >= sk.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const stoneheartBar = (
  state: SimulationState
): { state: string; status: string } => {
  const sk = state.stoneheart;
  const power = stoneheartPower(state.level);
  const def = sk ? stoneheartPhase(state.level, sk.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (ticks / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!sk || !power || !def) return say('calm', '');
  const t = state.tick;
  if (sk.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'At rest')
      : say('vulnerable', 'At rest · to the door!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (sk.mode === 'stagger') return say('vulnerable', 'Staggered');
  if (sk.mode === 'roar') {
    if (stoneheartBeltOpen(sk, def)) {
      return say('vulnerable', `Belt ring open · ${secs(sk.modeUntil - t)}s`);
    }
    return stoneheartRim(sk, power, t, state.loadout)
      ? say('stop', 'Roaring · white rim')
      : say('vulnerable', `Heart open · ${secs(sk.modeUntil - t)}s`);
  }
  const tell = stoneheartTelegraph(sk, def, power, t);
  if (tell) {
    const what = {
      gaze: tell.high ? 'High gaze' : 'Gaze',
      charge: 'Charge',
      slam: 'Sword Slam',
    }[tell.kind];
    return say('windup', `${what} in ${secs(tell.ticksLeft)}s`);
  }
  if (sk.mode === 'charge') return say('windup', 'Charging!');
  if (stoneheartRim(sk, power, t, state.loadout)) {
    return say('stop', 'White rim');
  }
  const next = [
    { what: 'Gaze', at: beatIn(def.gaze, t) },
    { what: 'High gaze', at: beatIn(def.highGaze, t) },
    { what: 'Charge', at: beatIn(def.charge, t) },
    { what: 'Sword Slam', at: beatIn(def.slam, t) },
  ]
    .filter((b) => b.at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  return say('calm', next ? `${next.what} in ${secs(next.at)}s` : '');
};
