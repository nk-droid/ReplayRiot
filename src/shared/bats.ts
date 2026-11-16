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

export type BatMode = 'fly' | 'fall' | 'lie' | 'rise' | 'gone';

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

/** Flying or rising bats can be hit by arrows. */
export const batHittable = (b: BatState): boolean =>
  b.mode === 'fly' || b.mode === 'rise';

/**
 * A Stun Arrow drops a bat: 3 s, or half that within 2 s of its last wake;
 * a third in a row is shrugged off (it stays up, "wary"). Returns whether
 * it was stunned.
 */
export const stunBat = (b: BatState, tick: number, events: string[]): boolean => {
  b.stunChain = tick - b.wokeAt <= BAT_CHAIN_WINDOW ? b.stunChain + 1 : 0;
  if (b.stunChain >= 2) {
    events.push(`bat-wary:${b.id}`);
    return false;
  }
  b.mode = 'fall';
  b.vy = 0;
  b.hitTick = tick;
  b.stunTicks = b.stunChain === 1 ? BAT_STUN_TICKS / 2 : BAT_STUN_TICKS;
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
  events: string[]
): void => {
  const defs = level.bats ?? [];
  for (const b of bats) {
    const def = defs.find((d) => d.id === b.id);
    if (!def) continue;
    if (b.mode === 'fly') {
      const p = batPathPos(def, tick);
      b.x = p.x;
      b.y = p.y;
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

/** Whether a flying bat touches an actor's box. */
export const batTouches = (
  b: BatState,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  if (b.mode !== 'fly') return false;
  const cx = Math.max(x, Math.min(b.x, x + w));
  const cy = Math.max(y, Math.min(b.y, y + h));
  const dx = b.x - cx;
  const dy = b.y - cy;
  return dx * dx + dy * dy <= BAT_CONTACT_RADIUS * BAT_CONTACT_RADIUS;
};
