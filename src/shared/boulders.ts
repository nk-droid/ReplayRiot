import { isIceBlock, strikeIceBlock } from './ice';
import type { LevelDef, PlatformDef, TripwireDef } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * Rolling boulders (stage 113, `plans/mechanics/environment_objects.md` §2):
 * rune-banded 80 px stones on the Frozen Spire's shelves, released by an
 * ankle-wire, a plate or the clock.
 *
 * - **Rest.** Before release it sits where it was placed: an 80 × 80 stone
 *   block (`boulder-<id>`) you can stand on.
 * - **Rolling.** 200 px/s along its `dir`, kinematic. Gravity when nothing
 *   holds it; it keeps rolling through a drop and after it lands. It stands
 *   on whatever is under its centre, and bridges a gap of 40 px or less
 *   (a plate pit, a body in one).
 * - **Stops** for good at a step-up of 40 px or more (a wall, a closed gate),
 *   at a statue or a stalled echo (mid-air too, whatever its height), at an
 *   iron, stone or fixed crate, at an ice block (the block takes its speed
 *   when it's free: the cradle), at another boulder and at the world's edge.
 *   A lower step it climbs. Once stopped it never rolls again, but it still
 *   falls if what holds it goes.
 * - **Crushes** wooden crates and clock-bombs in its way, and, while it
 *   moves, anyone within 38 px of its centre: you die, an echo is shattered.
 *   One rule for both (recording = replay).
 * - Not a plate body, never trips a wire, not hookable, doesn't ride movers.
 *
 * Every rule is a pure function of the run's state, so echoes and the
 * server replay it exactly.
 */

export const BOULDER_SIZE = 80;
/** px/s. */
export const BOULDER_SPEED = 200;
/** A step up of this much or more stops it; a lower one it climbs. */
export const BOULDER_STEP = 40;
/** A gap this wide or narrower under it is bridged. */
export const BOULDER_BRIDGE = 40;
/** Crush reach from its centre (its radius less 2 px of grace). */
export const BOULDER_CRUSH_RADIUS = BOULDER_SIZE / 2 - 2;

const ACTOR_W = 28;
const ACTOR_H = 38;
const DT = 1 / 60;
/** A drop at least this long reports a landing (dust, thud). */
const LANDING_DROP = 8;
const EPS = 0.5;

export type BoulderTrigger =
  string | { tick: number } | { segmentTick: number };

/** A boulder placed in a chamber (`LevelDef.boulders`). */
export type BoulderDef = {
  id: string;
  /** Left edge. */
  x: number;
  /** Top edge (resting on a floor at F: F − 80). */
  y: number;
  /** The way it rolls once released. */
  dir: 1 | -1;
  /**
   * What releases it (the first that fires): a tripwire id (walked
   * through), a plate / lever / timer / bullseye circuit id (its rising
   * edge), `{ tick }` (the run's clock: segment 0 only) or
   * `{ segmentTick }` (each live segment's own clock). A tripwire whose
   * `trapIds` name it releases it too.
   */
  trigger?: BoulderTrigger | BoulderTrigger[];
  /** The segments its triggers are live in (default: every one). */
  segment?: number | number[];
  /** Default 80. */
  size?: number;
  /** px/s, default 200. */
  speed?: number;
};

export type BoulderMode = 'rest' | 'rolling' | 'stopped';

/** A boulder's running state (`SimulationState.boulders`). */
export type BoulderState = {
  id: string;
  x: number;
  y: number;
  vy: number;
  dir: 1 | -1;
  size: number;
  /** px/s. */
  speed: number;
  mode: BoulderMode;
  /** The tick it was released (-1: still on its shelf). */
  releasedAt: number;
  /** What stopped it ('' while it rolls or rests). */
  stoppedBy: string;
  /** px rolled so far (the renderer turns it by this). */
  rolled: number;
  /** Where its current drop began (null while it's held). */
  fallFrom: number | null;
  /** The face of a low step it is climbing: held until its centre passes it. */
  stepFace: number | null;
  /** The last value of each circuit it watches (rising edges). */
  seen: Record<string, boolean>;
};

/** Who a boulder can crush or answer to (`stepBoulders`). */
export type BoulderContext = {
  /** This tick's solid platforms (gates as they stand). */
  platforms: PlatformDef[];
  gravity: number;
  maxFallSpeed: number;
  worldWidth: number;
  worldHeight: number;
  failRun: (reason: string) => void;
  endClone: (ghost: ActorState) => void;
};

type Box = { x: number; y: number; w: number; h: number };

const triggersOf = (def: BoulderDef): BoulderTrigger[] =>
  def.trigger === undefined
    ? []
    : Array.isArray(def.trigger)
      ? def.trigger
      : [def.trigger];

/** Whether a boulder's triggers are live in this segment. */
export const boulderLiveIn = (def: BoulderDef, segment: number): boolean =>
  def.segment === undefined ||
  (Array.isArray(def.segment)
    ? def.segment.includes(segment)
    : def.segment === segment);

export const createBoulderStates = (level: LevelDef): BoulderState[] | null => {
  if (!level.boulders?.length) return null;
  return level.boulders.map((def) => ({
    id: def.id,
    x: def.x,
    y: def.y,
    vy: 0,
    dir: def.dir,
    size: def.size ?? BOULDER_SIZE,
    speed: def.speed ?? BOULDER_SPEED,
    mode: 'rest',
    releasedAt: -1,
    stoppedBy: '',
    rolled: 0,
    fallFrom: null,
    stepFace: null,
    seen: {},
  }));
};

export const boulderState = (
  state: SimulationState,
  id: string
): BoulderState | undefined => state.boulders?.find((b) => b.id === id);

export const boulderBox = (b: BoulderState): Box => ({
  x: b.x,
  y: b.y,
  w: b.size,
  h: b.size,
});

/** Whether it is moving this tick (rolling, or falling). */
export const boulderMoving = (b: BoulderState): boolean =>
  b.mode === 'rolling' || b.vy !== 0;

/** Boulders lying still are 80 × 80 stone blocks. */
export const boulderPlatforms = (state: SimulationState): PlatformDef[] =>
  (state.boulders ?? [])
    .filter((b) => !boulderMoving(b))
    .map((b) => ({
      id: `boulder-${b.id}`,
      x: b.x,
      y: b.y,
      width: b.size,
      height: b.size,
      style: 'stone',
    }));

const release = (state: SimulationState, b: BoulderState): void => {
  if (b.mode !== 'rest') return;
  b.mode = 'rolling';
  b.releasedAt = state.tick;
  state.events.push(`boulder-released:${b.id}`);
};

const defOf = (level: LevelDef, id: string): BoulderDef | undefined =>
  level.boulders?.find((d) => d.id === id);

/** A tripwire fired: release the boulders it names or that name it. */
export const releaseBouldersOnWire = (
  state: SimulationState,
  tw: TripwireDef
): void => {
  for (const b of state.boulders ?? []) {
    const def = defOf(state.level, b.id);
    if (!def || !boulderLiveIn(def, state.segment)) continue;
    if (tw.trapIds.includes(b.id) || triggersOf(def).includes(tw.id)) {
      release(state, b);
    }
  }
};

/** Clock and circuit triggers (tripwires come through `stepTripwires`). */
const stepTriggers = (state: SimulationState): void => {
  const wires = new Set((state.level.tripwires ?? []).map((t) => t.id));
  for (const b of state.boulders ?? []) {
    const def = defOf(state.level, b.id);
    if (!def || !boulderLiveIn(def, state.segment)) continue;
    for (const t of triggersOf(def)) {
      if (typeof t === 'string') {
        if (wires.has(t)) continue;
        const on = Boolean(state.activeSwitches[t]);
        const was = b.seen[t] ?? false;
        b.seen[t] = on;
        if (on && !was) release(state, b);
      } else if ('segmentTick' in t) {
        if (state.tick >= t.segmentTick) release(state, b);
      } else if (state.segment === 0 && state.tick >= t.tick) {
        release(state, b);
      }
    }
  }
};

/** Something in a rolling boulder's way. */
type Obstacle = {
  box: Box;
  /** 'climb' = a platform it may climb; 'crush' = a crate it crushes. */
  kind: 'stop' | 'climb' | 'crush' | 'ice';
  what: string;
  crateId?: string;
};

const isStone = (g: ActorState): boolean =>
  g.fate === 'petrified' || (g.alive && g.strain === 'stall');

const obstaclesFor = (
  state: SimulationState,
  b: BoulderState,
  ctx: BoulderContext
): Obstacle[] => {
  const out: Obstacle[] = [];
  for (const p of ctx.platforms) {
    if (p.style === 'ledge' || p.solidFor) continue;
    // Stalls and boulders come in below, as bodies.
    if (p.id.startsWith('stall-') || p.id.startsWith('boulder-')) continue;
    out.push({
      box: { x: p.x, y: p.y, w: p.width, h: p.height },
      kind: 'climb',
      what: p.controlledBySwitchId ? `gate:${p.id}` : `wall:${p.id}`,
    });
  }
  for (const c of state.crates) {
    const def = state.level.crates.find((d) => d.id === c.id);
    const box = { x: c.x, y: c.y, w: c.size, h: c.size };
    if (isIceBlock(state.level, c.id)) {
      out.push({ box, kind: 'ice', what: `ice:${c.id}`, crateId: c.id });
    } else if (
      c.heavy ||
      def?.material === 'iron' ||
      def?.material === 'stone' ||
      def?.fixed
    ) {
      out.push({ box, kind: 'stop', what: `crate:${c.id}` });
    } else {
      out.push({ box, kind: 'crush', what: c.id, crateId: c.id });
    }
  }
  state.ghosts.forEach((g, i) => {
    if (!isStone(g)) return;
    out.push({
      box: { x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H },
      kind: 'stop',
      what: g.fate === 'petrified' ? `statue:${i}` : `stall:${i}`,
    });
  });
  for (const o of state.boulders ?? []) {
    if (o === b) continue;
    out.push({ box: boulderBox(o), kind: 'stop', what: `boulder:${o.id}` });
  }
  return out;
};

/** Rolls a boulder one tick along its way: climbs, crushes or stops. */
const roll = (
  state: SimulationState,
  b: BoulderState,
  ctx: BoulderContext
): void => {
  const dx = b.dir * b.speed * DT;
  let target = b.x + dx;
  let stopAt: { x: number; what: string } | null = null;
  // World edges.
  if (target < 0) stopAt = { x: 0, what: 'edge' };
  else if (target + b.size > ctx.worldWidth) {
    stopAt = { x: ctx.worldWidth - b.size, what: 'edge' };
  }
  // The things ahead, nearest first.
  const ahead = obstaclesFor(state, b, ctx)
    .map((o) => {
      const near = b.dir > 0 ? o.box.x : o.box.x + o.box.w;
      const lead = b.dir > 0 ? b.x + b.size : b.x;
      return { o, near, gap: (near - lead) * b.dir };
    })
    // In front of its middle, and reached this tick.
    .filter(({ gap }) => gap <= Math.abs(dx) + 1e-9 && gap >= -b.size / 2)
    .sort((a, c) => a.gap - c.gap);
  for (const { o, near } of ahead) {
    // Only what it meets at its own height (after any climb so far).
    if (!(o.box.y < b.y + b.size - EPS && o.box.y + o.box.h > b.y + EPS)) {
      continue;
    }
    const flush = b.dir > 0 ? near - b.size : near;
    if (stopAt && (flush - stopAt.x) * b.dir >= 0) break;
    if (o.kind === 'crush' && o.crateId) {
      const c = state.crates.find((k) => k.id === o.crateId);
      if (c) {
        c.y = ctx.worldHeight + 400;
        c.vy = 0;
        c.hung = true;
        state.events.push(`boulder-crushed-crate:${c.id}:${b.id}`);
      }
      continue;
    }
    // Only a boulder on the ground climbs; one dropping into a gap stops.
    if (o.kind === 'climb' && b.vy === 0) {
      const step = b.y + b.size - o.box.y;
      if (step > 0 && step < BOULDER_STEP) {
        b.y = o.box.y - b.size;
        b.vy = 0;
        b.fallFrom = null;
        b.stepFace = near;
        state.events.push(`boulder-climbed:${b.id}`);
        continue;
      }
    }
    // The cradle: a free ice block takes its speed (`ice.ts`).
    if (o.kind === 'ice' && o.crateId) {
      strikeIceBlock(state, o.crateId, b.dir * b.speed);
    }
    stopAt = { x: flush, what: o.what };
    break;
  }
  if (stopAt) {
    // Never backwards: flush with what it met, or where it is.
    target = (stopAt.x - b.x) * b.dir < 0 ? b.x : stopAt.x;
    b.rolled += Math.abs(target - b.x);
    b.x = target;
    b.mode = 'stopped';
    b.stoppedBy = stopAt.what;
    state.events.push(`boulder-stopped:${b.id}:${stopAt.what}`);
    return;
  }
  b.rolled += Math.abs(dx);
  b.x = target;
};

/** The spans (x0..x1) of every surface whose top is at y. */
const spansAt = (
  state: SimulationState,
  b: BoulderState,
  ctx: BoulderContext,
  y: number
): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  const at = (top: number): boolean => Math.abs(top - y) <= EPS;
  for (const p of ctx.platforms) {
    if (p.solidFor || p.id === `boulder-${b.id}`) continue;
    if (at(p.y)) out.push([p.x, p.x + p.width]);
  }
  for (const c of state.crates) {
    if (at(c.y)) out.push([c.x, c.x + c.size]);
  }
  for (const g of state.ghosts) {
    if (g.fate === 'petrified' && at(g.y)) out.push([g.x, g.x + ACTOR_W]);
  }
  for (const o of state.boulders ?? []) {
    if (o !== b && !boulderMoving(o) && at(o.y)) {
      out.push([o.x, o.x + o.size]);
    }
  }
  return out;
};

/**
 * Whether surfaces hold a boulder centred at cx: one under its centre, or
 * the gap under it is at most `maxGap` wide with ground on both sides.
 */
const holds = (
  spans: Array<[number, number]>,
  cx: number,
  maxGap: number
): boolean => {
  let left = -Infinity;
  let right = Infinity;
  for (const [a, z] of spans) {
    if (a <= cx && z >= cx) return true;
    if (z < cx) left = Math.max(left, z);
    if (a > cx) right = Math.min(right, a);
  }
  return right - left <= maxGap;
};

/**
 * The widest gap that holds it: rolling, 40 px (it bridges a plate pit);
 * stopped, anything narrower than itself (it wedges across).
 */
const maxGapFor = (b: BoulderState): number =>
  b.mode === 'rolling' ? BOULDER_BRIDGE : b.size - 2;

/** The highest surface top it lands on falling from `from` to `to` (bottom y). */
const landingTop = (
  state: SimulationState,
  b: BoulderState,
  ctx: BoulderContext,
  from: number,
  to: number
): number | null => {
  const cx = b.x + b.size / 2;
  const tops = new Set<number>();
  for (const p of ctx.platforms) {
    if (p.solidFor || p.id === `boulder-${b.id}`) continue;
    if (p.y >= from - EPS && p.y <= to + EPS) tops.add(p.y);
  }
  for (const c of state.crates) {
    if (c.y >= from - EPS && c.y <= to + EPS) tops.add(c.y);
  }
  for (const g of state.ghosts) {
    if (isStone(g) && g.y >= from - EPS && g.y <= to + EPS) tops.add(g.y);
  }
  for (const o of state.boulders ?? []) {
    if (o !== b && o.y >= from - EPS && o.y <= to + EPS) tops.add(o.y);
  }
  const sorted = [...tops].sort((a, z) => a - z);
  for (const top of sorted) {
    if (holds(spansAt(state, b, ctx, top), cx, maxGapFor(b))) return top;
  }
  return null;
};

/** Gravity: it drops while nothing holds it, and lands on what does. */
const fall = (
  state: SimulationState,
  b: BoulderState,
  ctx: BoulderContext
): void => {
  const bottom = b.y + b.size;
  const cx = b.x + b.size / 2;
  // Up a low step: the step's corner holds it until its centre is over it.
  if (b.stepFace !== null) {
    if ((cx - b.stepFace) * b.dir < 0 && b.mode === 'rolling') return;
    b.stepFace = null;
  }
  const held = holds(spansAt(state, b, ctx, bottom), cx, maxGapFor(b));
  if (b.vy === 0 && held) return;
  if (b.fallFrom === null) b.fallFrom = b.y;
  b.vy = Math.min(b.vy + ctx.gravity * DT, ctx.maxFallSpeed);
  const next = bottom + b.vy * DT;
  const top = landingTop(state, b, ctx, bottom, next);
  if (top !== null) {
    b.y = top - b.size;
    b.vy = 0;
    if (b.fallFrom !== null && b.y - b.fallFrom >= LANDING_DROP) {
      state.events.push(`boulder-landed:${b.id}`);
    }
    b.fallFrom = null;
    return;
  }
  b.y = next - b.size;
  // Out of the world: gone for good, still and harmless.
  if (b.y > ctx.worldHeight + 200) {
    b.vy = 0;
    b.mode = 'stopped';
    b.stoppedBy = b.stoppedBy || 'fell';
  }
};

/** Whether an actor's box is within the crush reach of a boulder's centre. */
export const boulderCrushes = (b: BoulderState, a: ActorState): boolean => {
  const cx = b.x + b.size / 2;
  const cy = b.y + b.size / 2;
  const nx = Math.max(a.x, Math.min(cx, a.x + ACTOR_W));
  const ny = Math.max(a.y, Math.min(cy, a.y + ACTOR_H));
  const r = b.size / 2 - 2;
  const ddx = cx - nx;
  const ddy = cy - ny;
  return ddx * ddx + ddy * ddy < r * r;
};

/** One tick of every boulder: triggers, rolls, drops, crushes. */
export const stepBoulders = (
  state: SimulationState,
  ctx: BoulderContext
): void => {
  if (!state.boulders) return;
  stepTriggers(state);
  for (const b of state.boulders) {
    if (b.mode === 'rest') continue;
    if (b.y > ctx.worldHeight + 200) continue;
    const x0 = b.x;
    const y0 = b.y;
    // A boulder that stops this tick still crushes whoever it pins.
    const rolling = b.mode === 'rolling';
    if (rolling) roll(state, b, ctx);
    fall(state, b, ctx);
    if (!rolling && b.x === x0 && b.y === y0) continue;
    for (const g of state.ghosts) {
      if (!g.alive || g.strain === 'stall' || !boulderCrushes(b, g)) continue;
      ctx.endClone(g);
      if (!g.alive) state.events.push(`clone-crushed:${g.ghostIndex}:${b.id}`);
    }
    if (state.player.alive && boulderCrushes(b, state.player)) {
      ctx.failRun('Crushed by a rolling boulder!');
      if (state.status !== 'running') return;
    }
  }
};

export type BoulderWait =
  | { id: string; until: 'released' | 'stopped' | 'rest' }
  | { id: string; pastX: number };

/** Whether a `waitForBoulder` waypoint is satisfied. */
export const boulderWaitDone = (
  state: SimulationState,
  wait: BoulderWait
): boolean => {
  const b = boulderState(state, wait.id);
  if (!b) return true;
  if ('pastX' in wait) {
    const lead = b.dir > 0 ? b.x + b.size : b.x;
    return (lead - wait.pastX) * b.dir >= 0;
  }
  if (wait.until === 'released') return b.mode !== 'rest';
  if (wait.until === 'stopped') return b.mode === 'stopped' && b.vy === 0;
  return b.mode === 'rest';
};

/** Whether a chamber has boulders. */
export const levelHasBoulders = (level: LevelDef): boolean =>
  (level.boulders?.length ?? 0) > 0;
