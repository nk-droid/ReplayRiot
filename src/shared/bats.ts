import { turnSin } from './fields';
import type { BatDef, LevelDef, PlatformDef, Point } from './levels';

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
  | 'climb';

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

/** An awake bat: flying its path or swooping (it kills on contact). */
export const batAwake = (b: BatState): boolean =>
  b.mode === 'fly' || b.mode === 'flare' || b.mode === 'dive' || b.mode === 'climb';

/** Flying, swooping or rising bats can be hit by arrows. */
export const batHittable = (b: BatState): boolean =>
  batAwake(b) || b.mode === 'rise';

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

/**
 * Bats advance to `tick`: flying ones follow their path; stunned ones fall
 * onto the first platform below, lie there as a step until the stun ends,
 * then rise back onto their path.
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
        continue;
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
        continue;
      } else {
        const dx = body.x + body.w / 2 - b.x;
        const dy = body.y + body.h / 2 - b.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const k = d > SWOOP_SPEED ? SWOOP_SPEED / d : 1;
        b.x += dx * k;
        b.y += dy * k;
        b.facing = dx >= 0 ? 1 : -1;
        if (b.swoopTicks >= SWOOP_DIVE_TICKS) startClimb(b, tick);
        continue;
      }
    }
    if (b.mode === 'climb') {
      if (climbTo(def, b, tick)) b.mode = 'fly';
      continue;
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
