import { turnSin } from './fields';
import type {
  BatDef,
  LevelDef,
  PlatformDef,
  Point,
  SpikeStripDef,
} from './levels';

/**
 * Chime bats fly a sine wave between two x bounds: 2 px a tick (120 px/s)
 * across, ±40 px up and down every 90 ticks (1.5 s). The flight is a pure
 * function of the tick, so every replay sees the same bat.
 */
export const BAT_SPEED = 2;
export const BAT_AMPLITUDE = 40;
export const BAT_PERIOD_TICKS = 90;
/** A flying bat touching you (or an echo) within this of its centre. */
export const BAT_CONTACT_RADIUS = 14;
/** An arrow this close to a flying bat hits it. */
export const BAT_HIT_RADIUS = 18;
/** A Stun Arrow drops a bat for 3 s (counted from the hit)… */
export const BAT_STUN_TICKS = 180;
/** …half as long within 2 s of its last wake; a third is shrugged off. */
const BAT_CHAIN_WINDOW = 120;
/** It rises back to its path over 1 s. */
export const BAT_RISE_TICKS = 60;
/** A bat that falls out of the world re-forms on its path after 4 s. */
export const BAT_REFORM_TICKS = 240;
/** A lying bat is a solid step this big (its centre is the bat). */
export const BAT_STEP_WIDTH = 28;
export const BAT_STEP_HEIGHT = 20;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;

/**
 * Swooping bats (`BatDef.swoop`): an awake bat dives at a body that is in
 * the air (jumping or falling) inside its zone: its span ± `margin` across,
 * from `above` px over its centre line to `below` px under it. It flares
 * its wings for 12 ticks (the tell) while it flies on, then dives at 8 px a
 * tick at its target for up to 40 ticks (landing doesn't call it off), then
 * climbs back onto its path over 30 ticks. It can flare again as soon as
 * someone is airborne in its zone, so only a stun (or staying on your feet
 * around it) gets you past it.
 */
export const SWOOP_FLARE_TICKS = 12;
export const SWOOP_SPEED = 8;
export const SWOOP_DIVE_TICKS = 40;
export const SWOOP_CLIMB_TICKS = 30;
const SWOOP_MARGIN = 24;
const SWOOP_ABOVE = 120;
const SWOOP_BELOW = 200;

/**
 * Bats on the Gaol Chain (`BAT_CHAIN_API.md`, stages 121 and 125). A bat
 * is a Light chain target (weight 1, `chain.ts`): a hook bites it within
 * 18 px of its centre in any mode but gone. A reel drags it off its path
 * toward the reeler (awake: it still kills) and stops it 40 px from the
 * hand, dazed for 30 ticks (harmless, hovering). Every chain on it is a
 * leash (`BatState.leashes`): a circle around the other end that its
 * flight can't leave, so it flutters at the end of its link and never
 * works free. Stunned, it falls until a leash catches it and dangles there.
 * Off its path it flies back at ≤ 4 px a tick (no teleport).
 */
export const BAT_HOOK_RADIUS = BAT_HIT_RADIUS;
export const BAT_STOP_LENGTH = 40;
export const BAT_RETURN_SPEED = 4;

/** A chain on a bat: it can't leave this circle (centre: the other end). */
export type BatLeash = { x: number; y: number; length: number };

/** `waitForBat`: every condition given holds (`dir` 1 = flying east). */
export type BatWait = {
  id: string;
  minX?: number;
  maxX?: number;
  minY?: number;
  maxY?: number;
  dir?: 1 | -1;
  /** It can hit (flying or swooping, not dazed). */
  awake?: boolean;
};

/** A body a swooping bat can dive at (you, then your echoes, in order). */
export type BatBody = {
  x: number;
  y: number;
  w: number;
  h: number;
  airborne: boolean;
  alive: boolean;
};

export type BatMode =
  | 'fly'
  | 'fall'
  | 'lie'
  | 'rise'
  | 'gone'
  /** Swooping bats: the tell, the dive, and the climb back to its path. */
  | 'flare'
  | 'dive'
  | 'climb'
  /** Stunned on a chain: a leash stopped its fall (harmless, no step). */
  | 'dangle';

export type BatState = {
  id: string;
  mode: BatMode;
  x: number;
  y: number;
  vy: number;
  facing: 1 | -1;
  /** Tick it was last stunned, and how long that stun lasts. */
  hitTick: number;
  stunTicks: number;
  /** Tick it last got back on its path, and stuns chained on that wake. */
  wokeAt: number;
  stunChain: number;
  riseFrom: Point;
  riseStart: number;
  /** Swooping: the body it's after (index into the bodies) and ticks in mode. */
  swoopTarget?: number;
  swoopTicks?: number;
  /** Shift accumulated when teleported through portal rings (`portals.ts`). */
  portalOffset?: Point;
  /** Fizzed in live water (`electricWater.ts`): gone for the run. */
  destroyed?: boolean;
  /** Chains on it this tick (`chain.ts` `stepBatChains`). */
  leashes?: BatLeash[];
  /** A reel dragged it this tick (it doesn't fly; `chain.ts`). */
  dragged?: boolean;
  /** Ticks left dazed after a reel brought it in: harmless, hovering. */
  dazedTicks?: number;
  /** A leash held it back this tick (it flutters at the link's end). */
  taut?: boolean;
  /** Tick (as stepped) of its last slack → taut turn (`bat-taut`). */
  tautAt?: number;
  /** Not at its path point (dragged, dazed, held back): it flies back. */
  offPath?: boolean;
};

/** Where a bat's flight puts it at a tick, and which way it's flying. */
export const batPathPos = (
  def: BatDef,
  tick: number
): { x: number; y: number; facing: 1 | -1 } => {
  const dir = def.dir ?? 1;
  const span = Math.max(1, def.maxX - def.minX);
  const period = 2 * span;
  const o = def.startX - def.minX + dir * BAT_SPEED * tick;
  const m = ((o % period) + period) % period;
  const outbound = m <= span;
  const x = outbound ? def.minX + m : def.minX + period - m;
  const facing: 1 | -1 = (dir > 0) === outbound ? 1 : -1;
  const y =
    def.y -
    BAT_AMPLITUDE * turnSin(tick / BAT_PERIOD_TICKS + (def.phaseDeg ?? 0) / 360);
  return { x, y, facing };
};

export const createBatStates = (level: LevelDef): BatState[] =>
  (level.bats ?? []).map((def) => {
    const p = batPathPos(def, 0);
    return {
      id: def.id,
      mode: 'fly',
      x: p.x,
      y: p.y,
      vy: 0,
      facing: p.facing,
      hitTick: -1_000_000,
      stunTicks: 0,
      wokeAt: -1_000_000,
      stunChain: 0,
      riseFrom: { x: p.x, y: p.y },
      riseStart: 0,
    };
  });

/** Lying bats are steps you can stand on (one-way, like a ledge). */
export const batSteps = (bats: readonly BatState[]): PlatformDef[] =>
  bats
    .filter((b) => b.mode === 'lie')
    .map((b) => ({
      id: `bat-${b.id}`,
      x: b.x - BAT_STEP_WIDTH / 2,
      y: b.y - BAT_STEP_HEIGHT / 2,
      width: BAT_STEP_WIDTH,
      height: BAT_STEP_HEIGHT,
      style: 'ledge',
    }));

/** An awake bat: flying (not dazed) or swooping (it kills on contact). */
export const batAwake = (b: BatState): boolean =>
  (b.mode === 'fly' && !((b.dazedTicks ?? 0) > 0)) ||
  b.mode === 'flare' ||
  b.mode === 'dive' ||
  b.mode === 'climb';

/** Flying (dazed too), swooping or rising bats can be hit by arrows. */
export const batHittable = (b: BatState): boolean =>
  b.mode === 'fly' ||
  b.mode === 'flare' ||
  b.mode === 'dive' ||
  b.mode === 'climb' ||
  b.mode === 'rise';

/** A swooping bat's zone (box centres inside it draw a dive), or null. */
export const swoopZone = (
  def: BatDef
): { x0: number; x1: number; y0: number; y1: number } | null => {
  if (!def.swoop) return null;
  const o = def.swoop === true ? {} : def.swoop;
  const margin = o.margin ?? SWOOP_MARGIN;
  return {
    x0: def.minX - margin,
    x1: def.maxX + margin,
    y0: def.y - (o.above ?? SWOOP_ABOVE),
    y1: def.y + (o.below ?? SWOOP_BELOW),
  };
};

/** The nearest airborne body inside a swooping bat's zone, or -1. */
const swoopPick = (
  def: BatDef,
  b: BatState,
  bodies: readonly BatBody[]
): number => {
  const z = swoopZone(def);
  if (!z) return -1;
  let best = -1;
  let bestD = Infinity;
  bodies.forEach((body, i) => {
    if (!body.alive || !body.airborne) return;
    const cx = body.x + body.w / 2;
    const cy = body.y + body.h / 2;
    if (cx < z.x0 || cx > z.x1 || cy < z.y0 || cy > z.y1) return;
    const d = (cx - b.x) * (cx - b.x) + (cy - b.y) * (cy - b.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

/**
 * Moves a climbing (or flaring) bat from where its climb began toward its
 * path over 30 ticks; true once it's back on the path.
 */
const climbTo = (def: BatDef, b: BatState, tick: number): boolean => {
  const p = batPathPos(def, tick);
  const ox = b.portalOffset?.x ?? 0;
  const oy = b.portalOffset?.y ?? 0;
  const f = Math.min(1, (tick - b.riseStart) / SWOOP_CLIMB_TICKS);
  b.x = b.riseFrom.x + (p.x + ox - b.riseFrom.x) * f;
  b.y = b.riseFrom.y + (p.y + oy - b.riseFrom.y) * f;
  b.facing = p.facing;
  return f >= 1;
};

/** Starts the climb back onto its path from where the bat is. */
const startClimb = (b: BatState, tick: number): void => {
  b.mode = 'climb';
  b.riseFrom = { x: b.x, y: b.y };
  b.riseStart = tick;
  b.swoopTarget = -1;
  b.swoopTicks = 0;
};

/**
 * A Stun Arrow drops a bat: 3 s, or half that within 2 s of its last wake;
 * a third in a row is shrugged off (it stays up, "wary"). Returns whether
 * it was stunned. A bell's pulse stuns for `ticks` (1.5 s, `bells.ts`).
 */
export const stunBat = (
  b: BatState,
  tick: number,
  events: string[],
  ticks = BAT_STUN_TICKS
): boolean => {
  b.stunChain = tick - b.wokeAt <= BAT_CHAIN_WINDOW ? b.stunChain + 1 : 0;
  if (b.stunChain >= 2) {
    events.push(`bat-wary:${b.id}`);
    return false;
  }
  b.mode = 'fall';
  b.vy = 0;
  b.hitTick = tick;
  b.stunTicks = b.stunChain === 1 ? ticks / 2 : ticks;
  events.push(`bat-stunned:${b.id}`);
  return true;
};

// ---------------------------------------------------------------------------
// On the chain (`BAT_CHAIN_API.md`)
// ---------------------------------------------------------------------------

/** A bat's chain point (its centre), or null once it's gone. */
export const batChainPoint = (
  bats: readonly BatState[],
  id: string
): Point | null => {
  const b = bats.find((x) => x.id === id);
  return b && !b.destroyed && b.mode !== 'gone' ? { x: b.x, y: b.y } : null;
};

const batBox = (
  x: number,
  y: number
): { x: number; y: number; w: number; h: number } => ({
  x: x - BAT_STEP_WIDTH / 2,
  y: y - BAT_STEP_HEIGHT / 2,
  w: BAT_STEP_WIDTH,
  h: BAT_STEP_HEIGHT,
});

const boxHitsPlatform = (
  a: { x: number; y: number; w: number; h: number },
  p: PlatformDef
): boolean =>
  a.x < p.x + p.width &&
  a.x + a.w > p.x &&
  a.y < p.y + p.height &&
  a.y + a.h > p.y;

/**
 * A chain moves a bat (a reel's drag, or a leash towing it after its
 * holder) through open air; a solid block (not a ledge) it would newly
 * enter stops it. A lying bat lifted off its floor falls again.
 */
export const moveBat = (
  bats: readonly BatState[],
  id: string,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): void => {
  const b = bats.find((x) => x.id === id);
  if (!b || b.destroyed || b.mode === 'gone') return;
  const from = batBox(b.x, b.y);
  const to = batBox(b.x + dx, b.y + dy);
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor || p.id.startsWith('bat-')) continue;
    if (boxHitsPlatform(to, p) && !boxHitsPlatform(from, p)) return;
  }
  b.x += dx;
  b.y += dy;
  if (b.mode === 'lie' && dy < -0.01) {
    b.mode = 'fall';
    b.vy = 0;
  }
};

/**
 * Reeled all the way in: an awake bat arrives dazed (harmless, hovering
 * where it is) for `ticks`. A stunned one stays down.
 */
export const dazeBat = (b: BatState, ticks: number, events: string[]): void => {
  if (!batAwake(b)) return;
  b.mode = 'fly';
  b.swoopTarget = -1;
  b.swoopTicks = 0;
  b.dazedTicks = ticks;
  b.offPath = true;
  events.push(`bat-dazed:${b.id}`);
};

/** Whether a bat rings bells by the off-path rule (it enters a bell's box). */
export const batRingsByBox = (b: BatState): boolean =>
  b.mode === 'flare' ||
  b.mode === 'dive' ||
  b.mode === 'climb' ||
  (b.mode === 'fly' && Boolean(b.offPath)) ||
  (Boolean(b.dragged) && b.mode !== 'gone');

/** `waitForBat` (`presets.ts`): every condition given holds for bat `id`. */
export const batWaitDone = (
  state: { bats: readonly BatState[] },
  wait: BatWait
): boolean => {
  const b = state.bats.find((x) => x.id === wait.id);
  if (!b) return true;
  if (wait.minX !== undefined && b.x < wait.minX) return false;
  if (wait.maxX !== undefined && b.x > wait.maxX) return false;
  if (wait.minY !== undefined && b.y < wait.minY) return false;
  if (wait.maxY !== undefined && b.y > wait.maxY) return false;
  if (wait.dir !== undefined && b.facing !== wait.dir) return false;
  if (wait.awake !== undefined && batAwake(b) !== wait.awake) return false;
  return true;
};

/** On a chain, dazed or off its path: its turn is `stepChainedBat`. */
const batChained = (b: BatState): boolean =>
  (b.leashes?.length ?? 0) > 0 ||
  Boolean(b.dragged) ||
  (b.dazedTicks ?? 0) > 0 ||
  Boolean(b.offPath) ||
  b.mode === 'dangle';

/** The nearest point to `p` inside every leash circle. */
const clampToLeashes = (p: Point, leashes: readonly BatLeash[]): Point => {
  let x = p.x;
  let y = p.y;
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (const l of leashes) {
      const dx = x - l.x;
      const dy = y - l.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= l.length * l.length + 1e-6) continue;
      const d = Math.sqrt(d2);
      x = l.x + (dx * l.length) / d;
      y = l.y + (dy * l.length) / d;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, y };
};

const apart = (a: Point, b: Point): boolean =>
  Math.abs(a.x - b.x) > 1e-6 || Math.abs(a.y - b.y) > 1e-6;

/** Moves a bat toward (x, y) at most `max` px; true once it's there. */
const flyToward = (b: BatState, x: number, y: number, max: number): boolean => {
  const dx = x - b.x;
  const dy = y - b.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= max) {
    b.x = x;
    b.y = y;
    return true;
  }
  b.x += (dx * max) / d;
  b.y += (dy * max) / d;
  return false;
};

/** Where its flight puts it at `tick` (a portal shift included). */
const pathPoint = (
  def: BatDef,
  b: BatState,
  tick: number
): { x: number; y: number; facing: 1 | -1 } => {
  const p = batPathPos(def, tick);
  return {
    x: p.x + (b.portalOffset?.x ?? 0),
    y: p.y + (b.portalOffset?.y ?? 0),
    facing: p.facing,
  };
};

/** A falling (or dangling) bat that crossed a platform's top lies there. */
const landBat = (
  b: BatState,
  prevBottom: number,
  platforms: readonly PlatformDef[],
  events: string[]
): boolean => {
  const bottom = b.y + BAT_STEP_HEIGHT / 2;
  for (const p of platforms) {
    if (p.id.startsWith('bat-')) continue;
    if (b.x < p.x || b.x > p.x + p.width) continue;
    if (prevBottom <= p.y && bottom >= p.y) {
      b.y = p.y - BAT_STEP_HEIGHT / 2;
      b.vy = 0;
      b.mode = 'lie';
      events.push(`bat-landed:${b.id}`);
      return true;
    }
  }
  return false;
};

/** Starts the rise back to its path from where it is (the stun is over). */
const startRise = (b: BatState, tick: number, events: string[]): void => {
  b.mode = 'rise';
  b.riseFrom = { x: b.x, y: b.y };
  b.riseStart = tick;
  events.push(`bat-rising:${b.id}`);
};

/**
 * A stunned bat on a chain falls until a leash catches it, then dangles at
 * the link's end (harmless, no step), swaying down to its lowest point,
 * until its stun runs out. One that lands within its leash lies there.
 */
const stepLeashedFall = (
  b: BatState,
  leashes: readonly BatLeash[],
  tick: number,
  platforms: readonly PlatformDef[],
  worldHeight: number,
  events: string[]
): void => {
  const prevBottom = b.y + BAT_STEP_HEIGHT / 2;
  if (b.mode === 'dangle') {
    if (tick - b.hitTick >= b.stunTicks) {
      startRise(b, tick, events);
      return;
    }
    const drop = { x: b.x, y: b.y + BAT_RETURN_SPEED };
    const c = clampToLeashes(drop, leashes);
    if (apart(c, drop)) {
      b.x = c.x;
      b.y = c.y;
      b.taut = true;
      landBat(b, prevBottom, platforms, events);
      return;
    }
    // Its link went slack (or it was let go): it falls on.
    b.mode = 'fall';
    b.vy = 0;
  }
  b.vy = Math.min(b.vy + GRAVITY * DT, MAX_FALL);
  const free = { x: b.x, y: b.y + b.vy * DT };
  const c = clampToLeashes(free, leashes);
  b.x = c.x;
  b.y = c.y;
  if (apart(c, free)) {
    b.mode = 'dangle';
    b.vy = 0;
    b.taut = true;
  }
  if (landBat(b, prevBottom, platforms, events)) return;
  if (b.mode === 'fall' && b.y > worldHeight + 40) b.mode = 'gone';
};

/**
 * One chained bat's turn (on a chain this tick, dazed, dangling, or flying
 * back to its path). It keeps its flight (path, bob, swoop), but:
 * - dragged by a reel this tick, it doesn't fly (an awake one stays awake
 *   and drops its swoop; a stunned or rising one is carried, still down);
 * - dazed, it hovers where it is;
 * - its goal is pulled back onto every leash circle (`taut` when it is),
 *   and off its path it flies toward that goal at ≤ 4 px a tick, back on
 *   its path once it reaches the (unclamped) path point;
 * - stunned, it falls until a leash catches it and dangles there; its
 *   rise back is clamped too.
 * Each slack → taut turn fires `bat-taut:<id>` (`tautAt`).
 */
const stepChainedBat = (
  def: BatDef,
  b: BatState,
  tick: number,
  platforms: readonly PlatformDef[],
  worldHeight: number,
  events: string[],
  bodies: readonly BatBody[]
): void => {
  const leashes = b.leashes ?? [];
  const wasTaut = Boolean(b.taut);
  b.taut = false;
  const finish = (): void => {
    if (!b.taut || wasTaut) return;
    b.tautAt = tick;
    events.push(`bat-taut:${b.id}`);
  };
  if (b.mode === 'gone') {
    b.offPath = false;
    stepFreeBat(def, b, tick, platforms, worldHeight, events, bodies);
    return;
  }
  if (b.dragged) {
    if (batAwake(b) || b.mode === 'fly') {
      b.mode = 'fly';
      b.swoopTarget = -1;
      b.swoopTicks = 0;
      b.offPath = true;
    } else {
      b.mode = 'fall';
      b.vy = 0;
    }
    return;
  }
  if (b.mode !== 'fly') b.dazedTicks = 0;
  if ((b.dazedTicks ?? 0) > 0) {
    b.offPath = true;
    return;
  }
  if (b.mode === 'fall' || b.mode === 'dangle') {
    stepLeashedFall(b, leashes, tick, platforms, worldHeight, events);
    finish();
    return;
  }
  if (b.mode === 'lie') {
    // Towed off its floor, it falls again.
    const bottom = b.y + BAT_STEP_HEIGHT / 2;
    const held = platforms.some(
      (p) =>
        !p.id.startsWith('bat-') &&
        b.x >= p.x &&
        b.x <= p.x + p.width &&
        Math.abs(bottom - p.y) <= 1
    );
    if (!held) {
      b.mode = 'fall';
      b.vy = 0;
      stepLeashedFall(b, leashes, tick, platforms, worldHeight, events);
      finish();
      return;
    }
    if (tick - b.hitTick >= b.stunTicks) startRise(b, tick, events);
    return;
  }
  if (b.mode === 'rise') {
    const p = pathPoint(def, b, tick);
    const f = Math.min(1, (tick - b.riseStart) / BAT_RISE_TICKS);
    const free = {
      x: b.riseFrom.x + (p.x - b.riseFrom.x) * f,
      y: b.riseFrom.y + (p.y - b.riseFrom.y) * f,
    };
    const c = clampToLeashes(free, leashes);
    b.x = c.x;
    b.y = c.y;
    b.facing = p.facing;
    b.taut = apart(c, free);
    if (f >= 1) {
      b.mode = 'fly';
      b.wokeAt = tick;
      b.offPath = apart(c, p);
    }
    finish();
    return;
  }
  if (b.mode === 'fly' && b.offPath) {
    // A swooper off its path flares from where it is (no jump to its path).
    const target = def.swoop ? swoopPick(def, b, bodies) : -1;
    if (target >= 0) {
      b.riseFrom = { x: b.x, y: b.y };
      b.riseStart = tick;
      b.mode = 'flare';
      b.swoopTarget = target;
      b.swoopTicks = 0;
      climbTo(def, b, tick);
      events.push(`bat-flare:${b.id}`);
    } else {
      const p = pathPoint(def, b, tick);
      const goal = clampToLeashes(p, leashes);
      b.taut = apart(goal, p);
      const there = flyToward(b, goal.x, goal.y, BAT_RETURN_SPEED);
      b.facing = p.facing;
      if (there && !b.taut) b.offPath = false;
      finish();
      return;
    }
  } else {
    // On its path, or swooping: its own flight, then the leashes.
    stepFreeBat(def, b, tick, platforms, worldHeight, events, bodies);
  }
  const free = { x: b.x, y: b.y };
  const c = clampToLeashes(free, leashes);
  b.x = c.x;
  b.y = c.y;
  b.taut = apart(c, free);
  b.offPath = b.mode !== 'fly' || b.taut;
  finish();
};

/** One free bat's turn (no chain on it and on its path). */
const stepFreeBat = (
  def: BatDef,
  b: BatState,
  tick: number,
  platforms: readonly PlatformDef[],
  worldHeight: number,
  events: string[],
  bodies: readonly BatBody[]
): void => {
  // A swooping bat that's flying (or climbing back) sees someone in the
  // air in its zone: it flares its wings (still flying its way), then dives.
  if (def.swoop && (b.mode === 'fly' || b.mode === 'climb')) {
    const target = swoopPick(def, b, bodies);
    if (target >= 0) {
      if (b.mode === 'fly') {
        // A finished climb: the flare follows its path exactly.
        b.riseFrom = { x: b.x, y: b.y };
        b.riseStart = tick - SWOOP_CLIMB_TICKS;
      }
      b.mode = 'flare';
      b.swoopTarget = target;
      b.swoopTicks = 0;
      climbTo(def, b, tick);
      events.push(`bat-flare:${b.id}`);
      return;
    }
  }
  if (b.mode === 'flare' || b.mode === 'dive') {
    // Once it has flared it's committed: it comes for its target, landed
    // or not, until it hits or the dive runs out. If its target is gone
    // it turns on anyone else in the air in its zone (a baited swoop
    // opens no window).
    let body = bodies[b.swoopTarget ?? -1];
    if (!body?.alive) {
      b.swoopTarget = swoopPick(def, b, bodies);
      body = bodies[b.swoopTarget];
      if (b.mode === 'dive') b.swoopTicks = 0;
    }
    b.swoopTicks = (b.swoopTicks ?? 0) + 1;
    if (!body?.alive) {
      startClimb(b, tick);
    } else if (b.mode === 'flare') {
      climbTo(def, b, tick);
      b.facing = body.x + body.w / 2 >= b.x ? 1 : -1;
      if (b.swoopTicks >= SWOOP_FLARE_TICKS) {
        b.mode = 'dive';
        b.swoopTicks = 0;
        events.push(`bat-dive:${b.id}`);
      }
      return;
    } else {
      const dx = body.x + body.w / 2 - b.x;
      const dy = body.y + body.h / 2 - b.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const k = d > SWOOP_SPEED ? SWOOP_SPEED / d : 1;
      b.x += dx * k;
      b.y += dy * k;
      b.facing = dx >= 0 ? 1 : -1;
      if (b.swoopTicks >= SWOOP_DIVE_TICKS) startClimb(b, tick);
      return;
    }
  }
  if (b.mode === 'climb') {
    if (climbTo(def, b, tick)) b.mode = 'fly';
    return;
  }
  if (b.mode === 'fly') {
    const p = batPathPos(def, tick);
    b.x = p.x + (b.portalOffset?.x ?? 0);
    b.y = p.y + (b.portalOffset?.y ?? 0);
    b.facing = p.facing;
  } else if (b.mode === 'fall') {
    const prevBottom = b.y + BAT_STEP_HEIGHT / 2;
    b.vy = Math.min(b.vy + GRAVITY * DT, MAX_FALL);
    b.y += b.vy * DT;
    const bottom = b.y + BAT_STEP_HEIGHT / 2;
    for (const p of platforms) {
      if (p.id.startsWith('bat-')) continue;
      if (b.x < p.x || b.x > p.x + p.width) continue;
      if (prevBottom <= p.y && bottom >= p.y) {
        b.y = p.y - BAT_STEP_HEIGHT / 2;
        b.vy = 0;
        b.mode = 'lie';
        events.push(`bat-landed:${b.id}`);
        break;
      }
    }
    if (b.mode === 'fall' && b.y > worldHeight + 40) b.mode = 'gone';
  } else if (b.mode === 'lie') {
    if (tick - b.hitTick >= b.stunTicks) {
      b.mode = 'rise';
      b.riseFrom = { x: b.x, y: b.y };
      b.riseStart = tick;
      events.push(`bat-rising:${b.id}`);
    }
  } else if (b.mode === 'rise') {
    const p = batPathPos(def, tick);
    const f = Math.min(1, (tick - b.riseStart) / BAT_RISE_TICKS);
    b.x = b.riseFrom.x + (p.x - b.riseFrom.x) * f;
    b.y = b.riseFrom.y + (p.y - b.riseFrom.y) * f;
    b.facing = p.facing;
    if (f >= 1) {
      b.mode = 'fly';
      b.wokeAt = tick;
    }
  } else if (tick - b.hitTick >= BAT_REFORM_TICKS) {
    const p = batPathPos(def, tick);
    b.mode = 'fly';
    b.x = p.x;
    b.y = p.y;
    b.wokeAt = tick;
  }
};

/**
 * The spike strip a bat's 28 × 20 box is in, or null: the reach bodies get
 * (the strip and 14 px above it, 4 px in from each end).
 */
export const batSpikeHit = (
  b: BatState,
  spikes: readonly SpikeStripDef[]
): SpikeStripDef | null => {
  const box = batBox(b.x, b.y);
  return (
    spikes.find(
      (sp) =>
        box.x + box.w > sp.x + 4 &&
        box.x < sp.x + sp.width - 4 &&
        box.y + box.h >= sp.y - 14 &&
        box.y <= sp.y + 6
    ) ?? null
  );
};

/**
 * Bats advance to `tick`: flying ones follow their path; stunned ones fall
 * onto the first platform below, lie there as a step until the stun ends,
 * then rise back onto their path. A bat on a chain (or still flying back
 * to its path) takes its turn in `stepChainedBat`.
 */
export const stepBats = (
  level: LevelDef,
  bats: BatState[],
  tick: number,
  platforms: readonly PlatformDef[],
  worldHeight: number,
  events: string[],
  bodies: readonly BatBody[] = []
): void => {
  const defs = level.bats ?? [];
  for (const b of bats) {
    const def = defs.find((d) => d.id === b.id);
    if (!def || b.destroyed) continue;
    // Reeled into spikes (daily-027): a Light enemy a reel drags onto a strip
    // is destroyed, as a reeled mite is (`enemyChain.ts`).
    const spike = b.dragged ? batSpikeHit(b, level.spikes) : null;
    if (spike) {
      b.mode = 'gone';
      b.destroyed = true;
      b.vy = 0;
      events.push(`bat-destroyed:${b.id}:spikes`);
      continue;
    }
    if (batChained(b)) {
      stepChainedBat(def, b, tick, platforms, worldHeight, events, bodies);
    } else {
      stepFreeBat(def, b, tick, platforms, worldHeight, events, bodies);
    }
  }
};

/** Whether an awake bat (flying or swooping) touches an actor's box. */
export const batTouches = (
  b: BatState,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  if (!batAwake(b)) return false;
  const cx = Math.max(x, Math.min(b.x, x + w));
  const cy = Math.max(y, Math.min(b.y, y + h));
  const dx = b.x - cx;
  const dy = b.y - cy;
  return dx * dx + dy * dy <= BAT_CONTACT_RADIUS * BAT_CONTACT_RADIUS;
};
