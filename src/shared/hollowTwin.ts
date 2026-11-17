import type { RiftWalkerPower } from './bosses';
import {
  shackleChains,
  snapChain,
  strainChain,
  type ShacklePoint,
} from './chain';
import { lampSwitchLit, type RiftZoneDef } from './corruption';
import type { LampDef, LevelDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 62 · The Hollow Twin, the first corruption boss (a mini-boss). Its
 * power is `rift-walker` (`bosses.ts`); this module holds its rules, one
 * phase per segment. Spec: plans/campaign/bosses/hollow-twin.md and
 * stages/stage_062.md.
 * - **It hunts echoes first:** it walks (along the floor, through one-way
 *   ledges, never through stone) toward the nearest clean echo by |dx|
 *   (ties: the older), or you when no echo is clean. Stalled echoes are
 *   invisible to it. A target more than 60 px up is out of reach: it walks
 *   under it (or to a wall) and stands reaching up.
 * - **Stomp:** a target in reach within 140 px gets a 48-tick wind-up with
 *   a grey ring on the floor. At impact you die inside the ring (feet ≤ 60
 *   px up) and every clean echo inside fractures to Stall; it leaves a
 *   puddle where it stamped. 40 ticks to recover.
 * - **Rift puddles:** every so many walking ticks it drips a 120 × 32 Stall
 *   field under its feet (normal rift-field rules: 60 ticks inside stalls
 *   an echo; you are immune). They last 600 ticks, never form in a lit
 *   lamp's cone and evaporate when one lights over them.
 * - **Lamplight burn:** its feet in a lit cone for 30 ticks burn it.
 *   P1: it kneels. P2: the first burn only scorches it (a 60-tick flinch);
 *   a burn from the other lamp while the scorch lasts (600 ticks, and only
 *   while its lamp stays lit) kneels it. It kneels only while every lamp
 *   that burned it still shines: if one goes dark before the pin, it rises.
 *   After a rise it wears a white shell for 300 ticks (no burns).
 * - **The ankle pin:** kneeling, the brass ring on its trailing ankle takes
 *   a hook. Tie it to a post and it is pinned (a seal) for 180 ticks: the
 *   crack in its chest turns gold. A Stun Arrow in the crack is the Phase
 *   Break. Arrows, hooks and bodies otherwise pass through it.
 * Every rule is a pure function of the phase clock and positions, so the
 * server replays a clear exactly, and the same rules apply to you while you
 * record as to your echoes in replay.
 */

/** Its ankle ring (the chain target). */
export const TWIN_ANKLE = 'twin-ankle';

const ACTOR_W = 28;
const ACTOR_H = 38;

/** One phase of the fight (one segment of the chamber). */
export type TwinPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks (the pin, then the crack). */
  seals: number;
  /** Where it rises (feet, centre) and which way it faces. */
  start: Point;
  facing: -1 | 1;
  walkPxPerSec: number;
  /** A puddle every this many walking ticks. */
  leakEveryWalkTicks: number;
  /** It rises out of the well this long before it moves. */
  openingTicks: number;
  /**
   * 1: a burn kneels it. 2: a burn scorches it (flinch); a burn from
   * another lamp while scorched kneels it.
   */
  burnsToKneel: 1 | 2;
  /** Pieces (platforms, plates, lamps, posts) only in this phase. */
  layer: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

export type TwinMode =
  | 'opening'
  | 'seek'
  | 'windup'
  | 'recover'
  | 'flinch'
  | 'kneel'
  | 'pinned'
  | 'rise'
  | 'stagger';

/** A puddle: a Stall rift field (read by `corruption.ts`) with a life. */
export type TwinPuddle = RiftZoneDef & {
  /** Its centre on the floor. */
  x: number;
  bornAt: number;
  until: number;
};

export type HollowTwinState = {
  phase: number;
  /** Ticks this phase. */
  clock: number;
  mode: TwinMode;
  /** The clock this mode began. */
  modeAt: number;
  /** Its feet (centre); the floor is the phase's `start.y`. */
  x: number;
  facing: -1 | 1;
  /** Whom it hunts: -1 you, else the echo; -2 nobody. */
  target: number;
  /** Standing under an unreachable target (or at a wall), reaching up. */
  reaching: boolean;
  /** It moved this tick. */
  walking: boolean;
  /** Walking ticks since its last drip. */
  walkTicks: number;
  /** Where the current (or last) stomp lands. */
  stompX: number;
  puddles: TwinPuddle[];
  /** The lamp whose cone it stands in, and for how long (the burn). */
  burnLamp: string;
  burnTicks: number;
  /** P2: the lamp that scorched it, until when. */
  scorch: { lamp: string; until: number } | null;
  /** The lamps that burned it into this kneel (each must stay lit). */
  kneelLamps: string[];
  /** The white shell after a rise: no burns before this clock. */
  lampProofUntil: number;
  /** Whose chain pins it (-2 none). */
  pinnedBy: number;
  sealsBroken: number;
  staggerOwner: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

export type TwinContext = {
  fracture: (ghostIndex: number, strain: Exclude<Strain, 'none'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's rift-walker power, if the Hollow Twin runs it. */
export const twinPower = (level: LevelDef): RiftWalkerPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'rift-walker' && level.hollowTwin?.length ? p : null;
};

export const twinPhase = (
  level: LevelDef,
  phase: number
): TwinPhaseDef | null => level.hollowTwin?.[phase] ?? null;

export const isFinalTwinPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.hollowTwin?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * plates, lamps, posts and rings (plus what belongs to no layer), and the
 * phase's quiver. Other chambers come back unchanged.
 */
export const twinPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const phases = level.hollowTwin;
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
    ...(level.lamps ? { lamps: level.lamps.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createHollowTwinState = (
  level: LevelDef,
  segment: number
): HollowTwinState | null => {
  const def = twinPhase(level, segment);
  if (!twinPower(level) || !def) return null;
  return {
    phase: segment,
    clock: 0,
    mode: 'opening',
    modeAt: 0,
    x: def.start.x,
    facing: def.facing,
    target: -2,
    reaching: false,
    walking: false,
    walkTicks: 0,
    stompX: def.start.x,
    puddles: [],
    burnLamp: '',
    burnTicks: 0,
    scorch: null,
    kneelLamps: [],
    lampProofUntil: 0,
    pinnedBy: -2,
    sealsBroken: 0,
    staggerOwner: -2,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

/** Its ankle ring: behind its facing, low on the trailing leg. */
export const twinAnklePoint = (
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): Point => ({
  x: g.x - g.facing * power.ankle.behind,
  y: def.start.y - power.ankle.up,
});

/** The hourglass crack in its chest (kneeling height). */
export const twinCrackPoint = (
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): Point => ({ x: g.x, y: def.start.y - power.crack.up });

/** Whether a body's feet are within its stomp's reach of the floor. */
export const twinCanReach = (
  a: ActorState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): boolean => a.y + ACTOR_H >= def.start.y - power.stomp.reachFeetPx;

/** A clarity lamp's state (`lampLit` in `simulation.ts`, read here). */
const lampOn = (state: SimulationState, lamp: LampDef): boolean =>
  lampSwitchLit(state, lamp) ??
  (!lamp.targetId || (state.targetsLit[lamp.targetId] ?? 0) > 0);

const lampAim = (lamp: LampDef, tick: number): number => {
  if (!lamp.sweep) return lamp.x;
  const period = Math.max(2, lamp.sweep.periodTicks);
  const t = tick % period;
  const half = period / 2;
  const frac = t < half ? t / half : (period - t) / half;
  return lamp.sweep.fromX + (lamp.sweep.toX - lamp.sweep.fromX) * frac;
};

/** The same cone test the lamps use on echoes (`simulation.ts`). */
const inCone = (lamp: LampDef, tick: number, x: number, y: number): boolean => {
  const ux = lampAim(lamp, tick) - lamp.x;
  const uy = lamp.aimY - lamp.y;
  const px = x - lamp.x;
  const py = y - lamp.y;
  const dot = px * ux + py * uy;
  if (dot <= 0 || px * px + py * py > lamp.length * lamp.length) return false;
  return Math.abs(px * uy - py * ux) <= lamp.halfWidthRatio * dot;
};

/** The lit lamp whose cone holds this point, if any (first listed wins). */
export const twinLitLampAt = (
  state: SimulationState,
  x: number,
  y: number
): LampDef | null =>
  (state.level.lamps ?? []).find(
    (l) => lampOn(state, l) && inCone(l, state.tick, x, y)
  ) ?? null;

const lampById = (state: SimulationState, id: string): LampDef | null =>
  (state.level.lamps ?? []).find((l) => l.id === id) ?? null;

const lampIdLit = (state: SimulationState, id: string): boolean => {
  const lamp = lampById(state, id);
  return lamp ? lampOn(state, lamp) : false;
};

/** Where its feet burn: just above the floor at its centre line. */
const burnPoint = (g: HollowTwinState, def: TwinPhaseDef): Point => ({
  x: g.x,
  y: def.start.y - 2,
});

/**
 * How far it can walk: stone in its body's height band stops it (its
 * centre stays half a body from the stone). Ledges, bridges it passes.
 */
export const twinWalls = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): { lo: number; hi: number } => {
  const floor = def.start.y;
  const half = power.bodyW / 2;
  let lo = half;
  let hi = Math.max(lo, (state.level.width ?? 960) - half);
  for (const p of state.level.platforms) {
    if (p.style !== 'stone') continue;
    if (p.y >= floor || p.y + p.height <= floor - power.bodyH) continue;
    if (p.x + p.width <= g.x) lo = Math.max(lo, p.x + p.width + half);
    else if (p.x >= g.x) hi = Math.min(hi, p.x - half);
  }
  return { lo, hi };
};

// ── Reading its state ─────────────────────────────────────────────────────

/** The actor it hunts: the nearest clean echo by |dx|, else you. */
const pickTarget = (
  state: SimulationState,
  g: HollowTwinState
): { idx: number; actor: ActorState } | null => {
  let best: { idx: number; actor: ActorState; d: number } | null = null;
  state.ghosts.forEach((ghost, i) => {
    if (!ghost.alive || ghost.strain !== 'none') return;
    const d = Math.abs(ghost.x + ACTOR_W / 2 - g.x);
    if (!best || d < best.d) best = { idx: i, actor: ghost, d };
  });
  if (best) return best;
  return state.player.alive ? { idx: -1, actor: state.player } : null;
};

/** The body it hunts right now (null: nobody). */
export const twinTargetActor = (
  state: SimulationState,
  g: HollowTwinState
): ActorState | null =>
  g.target === -1
    ? state.player
    : g.target >= 0
      ? (state.ghosts[g.target] ?? null)
      : null;

/** Ticks of kneel (or pin) left. */
export const twinHoldLeft = (
  g: HollowTwinState,
  power: RiftWalkerPower
): number =>
  g.mode === 'kneel'
    ? Math.max(0, g.modeAt + power.kneelTicks - g.clock)
    : g.mode === 'pinned'
      ? Math.max(0, g.modeAt + power.tetherTicks - g.clock)
      : 0;

/** Its scorch timer, 1 → 0 (0 without one). */
export const twinScorchLeft = (
  g: HollowTwinState,
  power: RiftWalkerPower
): number =>
  g.scorch
    ? Math.max(0, Math.min(1, (g.scorch.until - g.clock) / power.scorchTicks))
    : 0;

/** The white shell: no burns until it fades. */
export const twinLampProof = (g: HollowTwinState): boolean =>
  g.mode === 'rise' || g.clock < g.lampProofUntil;

/** The crack is gold: a Stun Arrow in it is the Phase Break. */
export const twinExposed = (g: HollowTwinState): boolean =>
  g.mode === 'pinned' && !g.broken && !g.defeated;

// ── Its turn ──────────────────────────────────────────────────────────────

const setMode = (g: HollowTwinState, mode: TwinMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
  g.burnTicks = 0;
  g.burnLamp = '';
  g.walking = false;
  g.reaching = false;
};

const removePuddle = (
  state: SimulationState,
  g: HollowTwinState,
  p: TwinPuddle,
  why: string
): void => {
  g.puddles = g.puddles.filter((x) => x !== p);
  state.events.push(`twin-puddle-gone:${p.id}:${why}`);
};

/** A puddle under its feet, unless lamplight is on that spot. */
const dropPuddle = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower,
  x: number
): void => {
  const { w, h, ttl, max } = power.puddle;
  const floor = def.start.y;
  if (twinLitLampAt(state, x, floor - h / 2)) {
    state.events.push(`twin-puddle-quenched:${Math.round(x)}`);
    return;
  }
  const id = `puddle-${state.tick}`;
  g.puddles.push({
    id,
    rect: { x: x - w / 2, y: floor - h, w, h },
    strain: 'stall',
    mode: 'static',
    nodeAt: { x, y: floor - h / 2 },
    nodeCoverable: false,
    nodeShielded: true,
    x,
    bornAt: g.clock,
    until: g.clock + ttl,
  });
  state.events.push(`twin-puddle:${id}:${Math.round(x)}`);
  while (g.puddles.length > max) {
    const oldest = g.puddles[0];
    if (!oldest) break;
    removePuddle(state, g, oldest, 'max');
  }
};

/** Puddles dry up after their time, or evaporate under a lit lamp. */
const stepPuddles = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): void => {
  for (const p of [...g.puddles]) {
    if (g.clock >= p.until) {
      removePuddle(state, g, p, 'dry');
    } else if (twinLitLampAt(state, p.x, def.start.y - power.puddle.h / 2)) {
      removePuddle(state, g, p, 'lamp');
    }
  }
};

const kneel = (
  state: SimulationState,
  g: HollowTwinState,
  lamps: string[]
): void => {
  setMode(g, 'kneel');
  g.kneelLamps = lamps;
  g.scorch = null;
  state.events.push(`twin-kneel:${lamps.join('+')}`);
};

const rise = (
  state: SimulationState,
  g: HollowTwinState,
  why: string
): void => {
  for (const c of shackleChains(state, TWIN_ANKLE)) {
    if (c.phase === 'tied') {
      state.events.push(`twin-ripped:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  setMode(g, 'rise');
  g.kneelLamps = [];
  g.pinnedBy = -2;
  state.events.push(`twin-rise:${why}`);
};

/** 30 ticks in one lit cone: it burns. P1 kneels; P2 needs both sides. */
const burned = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower,
  lamp: string
): void => {
  state.events.push(`twin-burn:${lamp}`);
  if (def.burnsToKneel <= 1) {
    kneel(state, g, [lamp]);
    return;
  }
  if (g.scorch && g.scorch.lamp !== lamp) {
    kneel(state, g, [g.scorch.lamp, lamp]);
    return;
  }
  setMode(g, 'flinch');
  g.scorch = { lamp, until: g.clock + power.scorchTicks };
  state.events.push(`twin-flinch:${lamp}`);
};

/** Its feet in a lit cone: the burn counts up (a scorched lamp can't). */
const stepBurn = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): void => {
  const burnable =
    (g.mode === 'seek' ||
      g.mode === 'windup' ||
      g.mode === 'recover' ||
      g.mode === 'flinch') &&
    !twinLampProof(g);
  const at = burnPoint(g, def);
  const lamp = burnable ? twinLitLampAt(state, at.x, at.y) : null;
  if (!lamp || lamp.id === g.scorch?.lamp) {
    g.burnTicks = 0;
    g.burnLamp = '';
    return;
  }
  g.burnTicks = g.burnLamp === lamp.id ? g.burnTicks + 1 : 1;
  g.burnLamp = lamp.id;
  if (g.burnTicks >= power.burnTicks) burned(state, g, def, power, lamp.id);
};

/** The foot lands: you die in the ring, clean echoes in it stall. */
const impact = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower,
  ctx: TwinContext
): void => {
  const x = g.stompX;
  const inside = (a: ActorState): boolean =>
    Math.abs(a.x + ACTOR_W / 2 - x) <= power.stomp.radius &&
    twinCanReach(a, def, power);
  state.events.push(`twin-stomp:${Math.round(x)}`);
  state.ghosts.forEach((ghost, i) => {
    if (!ghost.alive || ghost.strain !== 'none' || !inside(ghost)) return;
    state.events.push(`twin-hex:${i}`);
    ctx.fracture(i, 'stall');
  });
  if (state.player.alive && inside(state.player)) {
    ctx.failRun('twin', 'Stomped by the Hollow Twin!');
    if (state.status !== 'running') return;
  }
  dropPuddle(state, g, def, power, x);
  setMode(g, 'recover');
};

/** Hunting: walk toward its target; stomp it once it's in reach. */
const seek = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): void => {
  const t = pickTarget(state, g);
  const idx = t ? t.idx : -2;
  if (idx !== g.target) state.events.push(`twin-target:${idx}`);
  g.target = idx;
  g.walking = false;
  g.reaching = false;
  if (!t) return;
  const tx = t.actor.x + ACTOR_W / 2;
  const dx = tx - g.x;
  if (dx !== 0) g.facing = dx < 0 ? -1 : 1;
  const inReach = twinCanReach(t.actor, def, power);
  if (inReach && Math.abs(dx) <= power.stomp.radius) {
    setMode(g, 'windup');
    g.stompX = g.x;
    state.events.push(`twin-windup:${Math.round(g.x)}:${idx}`);
    return;
  }
  const step = Math.min(def.walkPxPerSec / 60, Math.abs(dx));
  const { lo, hi } = twinWalls(state, g, def, power);
  const next = Math.min(hi, Math.max(lo, g.x + Math.sign(dx) * step));
  g.walking = Math.abs(next - g.x) > 1e-9;
  g.x = next;
  g.reaching = !inReach && !g.walking;
};

/** A Stun Arrow in the gold crack (pinned only); every other arrow passes. */
const stepArrows = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): void => {
  if (!twinExposed(g)) return;
  const crack = twinCrackPoint(g, def, power);
  const kept: ShotState[] = [];
  let hit: ShotState | null = null;
  for (const shot of state.shots) {
    if (
      !hit &&
      shot.kind === 'stun' &&
      (shot.x - crack.x) ** 2 + (shot.y - crack.y) ** 2 <=
        power.crack.radius ** 2
    ) {
      hit = shot;
      continue;
    }
    kept.push(shot);
  }
  state.shots = kept;
  if (!hit) return;
  // The Phase Break: it convulses, the chain snaps, it howls.
  g.sealsBroken = def.seals;
  g.staggerOwner = hit.owner;
  state.events.push(`twin-crack:${hit.owner}:${g.sealsBroken}`);
  for (const c of shackleChains(state, TWIN_ANKLE))
    snapChain(state, c, 'tension');
  setMode(g, 'stagger');
  if (!isFinalTwinPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: it shrinks to your size and pours back into the hourglass.
  g.defeated = true;
  g.defeatedAt = state.tick;
  for (const p of [...g.puddles]) removePuddle(state, g, p, 'defeat');
  state.events.push('twin-defeated');
};

/** Its ankle ring, offered while it kneels and held while it is pinned. */
const publish = (
  state: SimulationState,
  g: HollowTwinState,
  def: TwinPhaseDef,
  power: RiftWalkerPower
): void => {
  if (g.broken || g.defeated || (g.mode !== 'kneel' && g.mode !== 'pinned')) {
    state.shackles = [];
    return;
  }
  const ankle = twinAnklePoint(g, def, power);
  const points: ShacklePoint[] = [
    {
      id: TWIN_ANKLE,
      x: ankle.x,
      y: ankle.y,
      hookable:
        g.mode === 'kneel' && shackleChains(state, TWIN_ANKLE).length === 0,
    },
  ];
  state.shackles = points;
};

/**
 * The Twin's turn, after every body, chain, arrow and rift field moved this
 * tick: puddles dry, scorches fade, its mode runs (rise, hunt, stomp,
 * flinch, kneel, pin), lamplight burns it, arrows find the crack, it drips,
 * and its ankle ring is published for the chain.
 */
export const stepHollowTwin = (
  state: SimulationState,
  ctx: TwinContext
): void => {
  const g = state.hollowTwin;
  const power = twinPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = twinPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepPuddles(state, g, def, power);
  // A scorch lasts its time, and only while its lamp stays lit.
  if (
    g.scorch &&
    (g.clock >= g.scorch.until || !lampIdLit(state, g.scorch.lamp))
  ) {
    state.events.push(`twin-scorch-faded:${g.scorch.lamp}`);
    g.scorch = null;
  }
  const elapsed = g.clock - g.modeAt;
  switch (g.mode) {
    case 'opening':
      if (g.clock >= def.openingTicks) setMode(g, 'seek');
      break;
    case 'flinch':
      if (elapsed >= power.flinchTicks) setMode(g, 'seek');
      break;
    case 'recover':
      if (elapsed >= power.stomp.recover) setMode(g, 'seek');
      break;
    case 'rise':
      if (elapsed >= power.riseTicks) {
        setMode(g, 'seek');
        g.lampProofUntil = g.clock + power.lampProofTicks;
        state.events.push('twin-shell');
      }
      break;
    case 'windup':
      if (elapsed >= power.stomp.windup) {
        impact(state, g, def, power, ctx);
        if (state.status !== 'running') return;
      }
      break;
    case 'kneel': {
      const tied = shackleChains(state, TWIN_ANKLE).find(
        (c) => c.phase === 'tied'
      );
      if (tied) {
        setMode(g, 'pinned');
        g.pinnedBy = tied.owner;
        g.sealsBroken = Math.max(g.sealsBroken, Math.min(1, def.seals));
        state.events.push(`twin-pinned:${tied.owner}:${g.sealsBroken}`);
      } else if (!g.kneelLamps.every((id) => lampIdLit(state, id))) {
        rise(state, g, 'dark');
      } else if (elapsed >= power.kneelTicks) {
        rise(state, g, 'time');
      }
      break;
    }
    case 'pinned': {
      const tied = shackleChains(state, TWIN_ANKLE).find(
        (c) => c.phase === 'tied'
      );
      const left = twinHoldLeft(g, power);
      if (!tied) rise(state, g, 'loose');
      else if (left <= 0) rise(state, g, 'time');
      else if (left <= power.strainShowTicks) strainChain(tied);
      break;
    }
    case 'seek':
    case 'stagger':
      break;
  }
  if (g.mode === 'seek') seek(state, g, def, power);
  stepBurn(state, g, def, power);
  stepArrows(state, g, def, power);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  if (g.mode === 'seek' && g.walking) {
    g.walkTicks += 1;
    if (g.walkTicks >= def.leakEveryWalkTicks) {
      g.walkTicks = 0;
      dropPuddle(state, g, def, power, g.x);
    }
  }
  publish(state, g, def, power);
  g.clock += 1;
};

/** The exit opens once it is defeated (last phase). */
export const twinExitOpen = (g: HollowTwinState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type TwinWait = {
  until:
    'seek' | 'windup' | 'flinch' | 'scorched' | 'kneel' | 'pinned' | 'rise';
};

/** Whether a `waitForTwin` waypoint is done. */
export const twinWaitDone = (sim: SimulationState, w: TwinWait): boolean => {
  const g = sim.hollowTwin;
  if (!g) return true;
  if (w.until === 'scorched') return g.scorch !== null;
  return g.mode === w.until;
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const twinSealCount = (level: LevelDef): number =>
  (level.hollowTwin ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const twinSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.hollowTwin;
  if (!g) return [];
  return (state.level.hollowTwin ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const twinBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.hollowTwin;
  const power = twinPower(state.level);
  const def = g ? twinPhase(state.level, g.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !power || !def) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Remembered')
      : say('vulnerable', 'It pours back into the hourglass · to the exit!');
  }
  if (state.status === 'escaped' || g.broken) {
    return say('defeated', 'Phase broken');
  }
  const who =
    g.target === -1 ? 'you' : g.target >= 0 ? `echo ${g.target + 1}` : '';
  switch (g.mode) {
    case 'opening':
      return say('opening', 'Rising from the static');
    case 'windup':
      return say(
        'windup',
        `Stomp in ${secs(g.modeAt + power.stomp.windup - g.clock)}s`
      );
    case 'flinch':
      return say('windup', 'Scorched · burn the other side');
    case 'kneel':
      return say(
        'vulnerable',
        `Kneeling · ${secs(twinHoldLeft(g, power))}s · pin its ankle`
      );
    case 'pinned':
      return say(
        'vulnerable',
        `Pinned · ${secs(twinHoldLeft(g, power))}s · shoot the crack`
      );
    case 'rise':
      return say('calm', 'Rising');
    case 'stagger':
      return say('defeated', 'Phase broken');
    default:
      break;
  }
  if (twinLampProof(g)) {
    return say('calm', `White shell · ${secs(g.lampProofUntil - g.clock)}s`);
  }
  if (g.scorch) {
    return say(
      'windup',
      `Scorched · ${secs(g.scorch.until - g.clock)}s to burn the other side`
    );
  }
  return say('calm', who ? `Hunting ${who}` : 'Hunting');
};
