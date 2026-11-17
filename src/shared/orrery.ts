import type { OrreryPower } from './bosses';
import { turnCos, turnSin } from './fields';
import { damageWindowMultiplier } from './satchel';
import {
  crateRope,
  type LevelDef,
  type PlatformDef,
  type Point,
} from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  SimulationState,
} from './simulation';

/**
 * Stage 23 · The Orrery Archer (the Starlight Observatory's finale). A
 * porcelain archer bolted to the perch deck at the end of the orrery's arm.
 * Its rules, on top of the shared engine:
 * - The arm: locked at 12 o'clock in phase 1; in phases 2–3 it turns from
 *   its phase's start angle, and while the phase's brake plate is held it
 *   stops and the Archer can't draw. The perch deck is a solid platform that stays level;
 *   while the arm turns it throws off anyone standing on it.
 * - Aimed shots: on its cadence it draws (45 ticks) at the nearest actor it
 *   can see (stone and metal block its sight; wood and rope don't; ties go
 *   to the oldest echo, then you), locks onto it for the last 24 and looses
 *   only if that actor is standing still: the arrow strikes at once along
 *   the line, cutting every rope it crosses, then killing you, shooting an
 *   echo, snapping on stone and metal, or sticking in wood as a 40 px step
 *   (the panel's `stuckTicks`). Phase 3 looses fans of three.
 * - It never looses at you through wood (it waits for a clear shot): only an
 *   echo behind the oak can steer its arrows into it.
 * - Phase 1: each planet weight whose rope it cuts drops into the gears (a
 *   seal); the first jolts the arm a notch. You throw the clutch once both
 *   are down, while both star plates are held (the Phase Break).
 * - Phases 2–3: you pull the gimbal pin (deck's west end) or kick the
 *   counterweight latch (east end), worth two seals, only while the brake
 *   holds the perch at the brass pointer.
 * - Defeat: the brake screams `slipTicks`, the arm swings it down into the
 *   gears, the empty deck rests at 6 o'clock and the Meridian Bow lands on
 *   it; take it and the exit opens.
 * Every rule is a pure function of the phase tick, the brake plate and
 * actor positions, so the server can verify a clear by replaying it. Spec:
 * plans/campaign/bosses/orrery-archer.md and stages/stage_023.md.
 */

/** One phase of the fight (one segment of the chamber). */
export type OrreryPhaseDef = {
  /** Shown on the boss bar. */
  name: string;
  /** What the phase asks of you (its title card). */
  rule: string;
  /**
   * Platforms, plates, panels, crates and spikes that exist only in this
   * phase. Pieces in no phase's layer exist in every phase.
   */
  layer: string[];
  /** The arm is locked at this angle (degrees clockwise from 12 o'clock)… */
  armFixedDeg?: number;
  /** …or turns this fast (degrees a tick; negative turns anticlockwise)… */
  degPerTick?: number;
  /** …starting from this angle (default 12 o'clock). */
  startDeg?: number;
  /** Its shots release at `fireFirst + fireEvery·k`. */
  fireFirst: number;
  fireEvery: number;
  /** Arrows per shot (a fan spreads them `fanDeg` apart). */
  fan?: number;
  fanDeg?: number;
  /** While this plate is held the arm stops and it can't draw. */
  brakeSwitch?: string;
  /** Planet weights (crate ids): each that drops into the gears is a seal. */
  planets?: string[];
  /** When the first planet falls, the gears jolt the arm to this angle. */
  joltDeg?: number;
  /**
   * The gear clutch: the phase breaks when you touch it once every planet
   * is down, while every one of these plates is held.
   */
  clutch?: { x: number; y: number; plates: string[] };
  /**
   * The takedown on its deck: the gimbal pin (west end) or the counterweight
   * latch (east end), live while the arm is braked between these angles.
   */
  takedown?: { kind: 'pin' | 'latch'; fromDeg: number; toDeg: number };
  /** The gold star inlay behind the ring post (presentation). */
  decoyStar?: Point;
  /** Seals this phase is worth. */
  seals: number;
};

/** A release, kept for the renderer (one line per arrow). */
export type OrreryShot = {
  tick: number;
  from: Point;
  to: Point;
  /** What stopped it. */
  end: 'stuck' | 'snap' | 'kill' | 'out';
};

export type OrreryDraw = {
  /** The release tick it is drawing for. */
  release: number;
  /** Locked on (the last `lockTicks`): -1 you, an echo index, -2 nobody. */
  locked: boolean;
  target: number;
};

export type OrreryState = {
  phase: number;
  /** Arm angle, degrees clockwise from 12 o'clock (unwrapped). */
  angle: number;
  /** The arm moved this tick (riders are thrown). */
  turning: boolean;
  braked: boolean;
  /** Who its telescope is on: -1 you, an echo index, -2 nobody. */
  focus: number;
  draw: OrreryDraw | null;
  /** Releases (newest last; the renderer animates the recent ones). */
  shots: OrreryShot[];
  /** Each actor's position last tick (you, then echoes): "standing still". */
  last: Point[];
  sealsBroken: number;
  dropped: string[];
  /** This phase is broken (phases 1–2). */
  broken: boolean;
  /** Phase 3: the latch was kicked on this tick (-1 before). */
  kickedAt: number;
  /** The arm angle when the swing began. */
  swingFrom: number;
  defeated: boolean;
  defeatedAt: number;
  /** Where the Meridian Bow lies (after the defeat), and whether you took it. */
  bow: Point | null;
  bowTaken: boolean;
  /** Replay stagger end tick (-1 when not staggered). */
  staggeredUntil?: number;
};

/** What the engine lends the boss each tick (avoids a module cycle). */
export type OrreryCtx = {
  actorWidth: number;
  actorHeight: number;
  worldWidth: number;
  worldHeight: number;
  /** Platforms solid this tick (the deck included). */
  solidPlatforms: readonly PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/** The perch deck's platform id. */
export const ORRERY_DECK_ID = 'orrery-deck';
/** A stuck arrow is a one-way step this wide (the engine's panel rule). */
const STEP_WIDTH = 40;
const DEFAULT_STUCK_TICKS = 300;
/** An arrow this close to a rope cuts it. */
const ROPE_HALF = 5;
/** The pin and latch: this wide at each end of the deck, this tall above it. */
export const ORRERY_GRIP = { w: 18, h: 34 };
/** The bow lies this far above the resting deck, and is taken within this. */
const BOW_LIFT = 12;
const BOW_REACH = 30;
/** You throw the clutch from this close (centre x). */
const CLUTCH_REACH = 20;
/** Releases kept for the renderer. */
const SHOTS_KEPT = 12;

export const orreryPower = (level: LevelDef): OrreryPower | null => {
  const p = level.boss?.boss.power;
  return p?.kind === 'orrery-archer' ? p : null;
};

export const orreryPhase = (
  level: LevelDef,
  phase: number
): OrreryPhaseDef | null => level.orrery?.[phase] ?? null;

export const isFinalOrreryPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.orrery?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's pieces (plus
 * everything in no phase's layer). Other chambers come back unchanged.
 */
export const orreryPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.orrery;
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
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    switches: level.switches.filter(keep),
    crates: level.crates.filter(keep),
    spikes: level.spikes.filter(keep),
    ...(level.panels ? { panels: level.panels.filter(keep) } : {}),
  };
  cache.set(segment, out);
  return out;
};

// ── The arm ───────────────────────────────────────────────────────────────

/** The perch point (the deck's top centre) at an arm angle. */
export const orreryPerch = (power: OrreryPower, angleDeg: number): Point => {
  const turns = angleDeg / 360;
  return {
    x: power.hub.x + power.radius * turnSin(turns),
    y: power.hub.y - power.radius * turnCos(turns),
  };
};

/** The perch deck as a platform at an arm angle. */
export const orreryDeck = (
  power: OrreryPower,
  angleDeg: number
): PlatformDef => {
  const p = orreryPerch(power, angleDeg);
  return {
    id: ORRERY_DECK_ID,
    x: p.x - power.deck.w / 2,
    y: p.y,
    width: power.deck.w,
    height: power.deck.h,
    style: 'stone',
  };
};

/** The arm's angle in [0, 360). */
export const wrapDeg = (deg: number): number =>
  deg - 360 * Math.floor(deg / 360);

const startAngle = (def: OrreryPhaseDef | null): number =>
  def?.armFixedDeg ?? def?.startDeg ?? 0;

export const createOrreryState = (
  level: LevelDef,
  segment: number
): OrreryState | null => {
  if (!orreryPower(level) || !level.orrery?.length) return null;
  return {
    phase: segment,
    angle: startAngle(orreryPhase(level, segment)),
    turning: false,
    braked: false,
    focus: -2,
    draw: null,
    shots: [],
    last: [],
    sealsBroken: 0,
    dropped: [],
    broken: false,
    kickedAt: -1,
    swingFrom: 0,
    defeated: false,
    defeatedAt: -1,
    bow: null,
    bowTaken: false,
  };
};

/** The brake plate is held (it holds the arm and the bow). */
const brakeHeld = (state: SimulationState, def: OrreryPhaseDef): boolean =>
  Boolean(def.brakeSwitch && state.activeSwitches[def.brakeSwitch]);

/**
 * The arm's turn, at the start of a tick (after movers): it advances unless
 * the brake held at the end of last tick; after the kick it slips, then
 * swings down to 6 o'clock.
 */
export const stepOrreryArm = (state: SimulationState): void => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  const def = oa ? orreryPhase(state.level, oa.phase) : null;
  if (!oa || !power || !def) return;
  const before = oa.angle;
  oa.braked = brakeHeld(state, def);
  if (oa.kickedAt >= 0) {
    // Kicked: the brake screams, then the arm swings it down into the gears.
    const t = state.tick - oa.kickedAt - power.slipTicks;
    oa.braked = t < 0;
    if (t >= 0) {
      if (t === 0) {
        oa.swingFrom = oa.angle;
        state.events.push('orrery-swing');
      }
      const f = Math.min(1, (t + 1) / power.swingTicks);
      oa.angle = oa.swingFrom + (180 - wrapDeg(oa.swingFrom)) * f;
    }
  } else if (oa.defeated) {
    oa.braked = true;
  } else if (def.degPerTick && !oa.braked) {
    oa.angle += def.degPerTick;
  }
  oa.turning = oa.angle !== before;
};

/** The deck where it is this tick (solid like stone). */
export const orreryPlatforms = (state: SimulationState): PlatformDef[] => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  return oa && power ? [orreryDeck(power, oa.angle)] : [];
};

// ── Sight and arrows ──────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number };

/**
 * Where the segment a→b first enters a box, as a fraction of a→b (0 if a
 * is inside), or Infinity if it misses (Liang–Barsky).
 */
const enterBox = (a: Point, b: Point, box: Box): number => {
  let lo = 0;
  let hi = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: Array<[number, number]> = [
    [-dx, a.x - box.x],
    [dx, box.x + box.w - a.x],
    [-dy, a.y - box.y],
    [dy, box.y + box.h - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return Infinity;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > hi) return Infinity;
      if (r > lo) lo = r;
    } else {
      if (r < lo) return Infinity;
      if (r < hi) hi = r;
    }
  }
  return lo < hi ? lo : Infinity;
};

const distToSegment = (p: Point, a: Point, b: Point): number => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  let f = len2 > 0 ? ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - p.x;
  const dy = a.y + vy * f - p.y;
  return Math.sqrt(dx * dx + dy * dy);
};

const cross = (o: Point, a: Point, b: Point): number =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Whether two segments pass within `r` of each other. */
const segmentsNear = (
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  r: number
): boolean => {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  return (
    distToSegment(a, c, d) <= r ||
    distToSegment(b, c, d) <= r ||
    distToSegment(c, a, b) <= r ||
    distToSegment(d, a, b) <= r
  );
};

/** Stone and metal it can't see through: walls, floors, crates, statues. */
const sightBlockers = (state: SimulationState, ctx: OrreryCtx): Box[] => {
  const out: Box[] = [];
  for (const p of ctx.solidPlatforms) {
    if (p.style === 'ledge' || p.id === ORRERY_DECK_ID) continue;
    out.push({ x: p.x, y: p.y, w: p.width, h: p.height });
  }
  for (const c of state.crates)
    out.push({ x: c.x, y: c.y, w: c.size, h: c.size });
  for (const g of state.ghosts) {
    if (g.fate === 'petrified') {
      out.push({ x: g.x, y: g.y, w: ctx.actorWidth, h: ctx.actorHeight });
    }
  }
  return out;
};

/** Actors by the Archer's index: -1 you, else the echo's index. */
const actorAt = (state: SimulationState, idx: number): ActorState | null =>
  idx === -1 ? state.player : (state.ghosts[idx] ?? null);

const centreOf = (a: ActorState, ctx: OrreryCtx): Point => ({
  x: a.x + ctx.actorWidth / 2,
  y: a.y + ctx.actorHeight / 2,
});

/** The Archer's eye and bow: the perch point. */
export const orreryEye = (state: SimulationState): Point | null => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  return oa && power ? orreryPerch(power, oa.angle) : null;
};

const sees = (eye: Point, target: Point, blockers: readonly Box[]): boolean =>
  blockers.every((b) => enterBox(eye, target, b) >= 1);

/**
 * The nearest live actor it can see (ties: the oldest echo, then you), as
 * -1 for you, an echo index, or -2 for nobody.
 */
const nearestVisible = (
  state: SimulationState,
  eye: Point,
  blockers: readonly Box[],
  ctx: OrreryCtx
): number => {
  let best = -2;
  let bestD = Infinity;
  const order = [...state.ghosts.map((_, i) => i), -1];
  for (const idx of order) {
    const a = actorAt(state, idx);
    if (!a?.alive) continue;
    const c = centreOf(a, ctx);
    const d = (c.x - eye.x) * (c.x - eye.x) + (c.y - eye.y) * (c.y - eye.y);
    if (d < bestD && sees(eye, c, blockers)) {
      best = idx;
      bestD = d;
    }
  }
  return best;
};

/** Standing still since last tick (on its feet, not moved a hair). */
const standingStill = (
  oa: OrreryState,
  idx: number,
  a: ActorState
): boolean => {
  const prev = oa.last[idx + 1];
  return (
    a.onGround &&
    prev !== undefined &&
    Math.abs(prev.x - a.x) < 0.01 &&
    Math.abs(prev.y - a.y) < 0.01
  );
};

type Stop =
  | { kind: 'actor'; actor: ActorState }
  | { kind: 'panel'; panelId: string; box: Box; stuckTicks: number }
  | { kind: 'snap' };

/**
 * One arrow from `from` along `dir`, resolved at once: every rope it
 * crosses before it stops is cut; then it kills, sticks or snaps.
 */
const loose = (
  state: SimulationState,
  oa: OrreryState,
  from: Point,
  dir: Point,
  ctx: OrreryCtx
): void => {
  // Far enough to leave the world from anywhere.
  const reach = 4 * (ctx.worldWidth + ctx.worldHeight);
  const len = Math.sqrt(dir.x * dir.x + dir.y * dir.y) || 1;
  const to = {
    x: from.x + (dir.x / len) * reach,
    y: from.y + (dir.y / len) * reach,
  };
  const best: { t: number; stop: Stop | null } = { t: Infinity, stop: null };
  const consider = (t: number, s: Stop): void => {
    if (t < best.t) {
      best.t = t;
      best.stop = s;
    }
  };
  for (const idx of [...state.ghosts.map((_, i) => i), -1]) {
    const a = actorAt(state, idx);
    if (!a) continue;
    const box = { x: a.x, y: a.y, w: ctx.actorWidth, h: ctx.actorHeight };
    if (a.alive) consider(enterBox(from, to, box), { kind: 'actor', actor: a });
    else if (a.fate === 'petrified')
      consider(enterBox(from, to, box), { kind: 'snap' });
  }
  for (const pn of state.level.panels ?? []) {
    const box = { x: pn.x, y: pn.y, w: pn.width, h: pn.height };
    consider(enterBox(from, to, box), {
      kind: 'panel',
      panelId: pn.id,
      box,
      stuckTicks: pn.stuckTicks ?? DEFAULT_STUCK_TICKS,
    });
  }
  for (const p of ctx.solidPlatforms) {
    if (p.style === 'ledge' || p.id === ORRERY_DECK_ID) continue;
    consider(enterBox(from, to, { x: p.x, y: p.y, w: p.width, h: p.height }), {
      kind: 'snap',
    });
  }
  for (const c of state.crates) {
    consider(enterBox(from, to, { x: c.x, y: c.y, w: c.size, h: c.size }), {
      kind: 'snap',
    });
  }
  const t = Math.min(1, best.t);
  const end = {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  };

  // Ropes it crosses before it stops are cut (and it flies on).
  for (const crate of state.crates) {
    if (!crate.hung) continue;
    const cdef = state.level.crates.find((c) => c.id === crate.id);
    const rope = cdef ? crateRope(cdef, crate) : null;
    if (!rope) continue;
    for (let k = 1; k < rope.length; k += 1) {
      if (segmentsNear(from, end, rope[k - 1]!, rope[k]!, ROPE_HALF)) {
        crate.hung = false;
        state.events.push(`crate-cut:${crate.id}`);
        break;
      }
    }
  }

  const found = best.stop;
  let kind: OrreryShot['end'] = 'out';
  if (found?.kind === 'actor') {
    kind = 'kill';
    if (found.actor.isGhost) {
      ctx.endClone(found.actor, 'shot');
      // An Aegis may take it (the arrow still stops there).
      if (!found.actor.alive) {
        state.events.push(`clone-shot:${found.actor.ghostIndex}:orrery`);
      }
    } else {
      ctx.failRun('arrow', 'Shot by the Orrery Archer!');
    }
  } else if (found?.kind === 'panel') {
    kind = 'stuck';
    // It sticks out of the face it struck, toward the Archer.
    const west = dir.x < 0;
    const id = state.nextArrowId;
    state.nextArrowId += 1;
    state.stuckArrows.push({
      id,
      panelId: found.panelId,
      x: west ? found.box.x + found.box.w : found.box.x - STEP_WIDTH,
      y: end.y,
      dir: west ? -1 : 1,
      ticksLeft: found.stuckTicks,
    });
    state.events.push(`arrow-stuck:${found.panelId}:${id}`);
  } else if (found?.kind === 'snap') {
    kind = 'snap';
    state.events.push(`arrow-snap:${Math.round(end.x)}:${Math.round(end.y)}`);
  }
  oa.shots.push({ tick: state.tick, from, to: end, end: kind });
  if (oa.shots.length > SHOTS_KEPT) oa.shots.shift();
};

/** Its cadence: the release a draw on this tick belongs to, or -1. */
export const releaseFor = (
  def: OrreryPhaseDef,
  power: OrreryPower,
  tick: number
): number => {
  const k = Math.max(0, Math.ceil((tick - def.fireFirst) / def.fireEvery));
  const release = def.fireFirst + k * def.fireEvery;
  return tick >= release - power.drawTicks && tick <= release ? release : -1;
};

/** The draw: track, lock, then loose at a target standing still. */
const stepDraw = (
  state: SimulationState,
  oa: OrreryState,
  def: OrreryPhaseDef,
  power: OrreryPower,
  ctx: OrreryCtx
): void => {
  const eye = orreryPerch(power, oa.angle);
  const blockers = sightBlockers(state, ctx);
  const tick = state.tick;
  // Braked, staggered, or going down: it can't draw.
  if (
    oa.braked ||
    oa.kickedAt >= 0 ||
    oa.defeated ||
    tick < (oa.staggeredUntil ?? -1)
  ) {
    if (oa.draw) state.events.push('orrery-draw-cancel');
    oa.draw = null;
    return;
  }
  const release = releaseFor(def, power, tick);
  if (release < 0) {
    oa.draw = null;
    oa.focus = nearestVisible(state, eye, blockers, ctx);
    return;
  }
  if (!oa.draw || oa.draw.release !== release) {
    oa.draw = { release, locked: false, target: -2 };
    state.events.push(`orrery-draw:${release}`);
  }
  const draw = oa.draw;
  if (!draw.locked) {
    draw.target = nearestVisible(state, eye, blockers, ctx);
    if (tick >= release - power.lockTicks) {
      draw.locked = true;
      state.events.push(`orrery-lock:${draw.target}`);
    }
  }
  oa.focus = draw.target;
  if (tick !== release) return;
  oa.draw = null;
  const a = actorAt(state, draw.target);
  // It never wastes an arrow on you through wood: only an echo behind the
  // oak can steer its shot into it.
  const throughWood = (target: ActorState): boolean =>
    (state.level.panels ?? []).some(
      (pn) =>
        enterBox(eye, centreOf(target, ctx), {
          x: pn.x,
          y: pn.y,
          w: pn.width,
          h: pn.height,
        }) < 1
    );
  const ok =
    draw.target !== -2 &&
    a !== null &&
    a.alive &&
    standingStill(oa, draw.target, a) &&
    sees(eye, centreOf(a, ctx), blockers) &&
    (a.isGhost || !throughWood(a));
  if (!a || !ok) {
    state.events.push('orrery-hold');
    return;
  }
  const c = centreOf(a, ctx);
  const dir = { x: c.x - eye.x, y: c.y - eye.y };
  state.events.push(`orrery-loose:${draw.target}`);
  loose(state, oa, eye, dir, ctx);
  const fan = Math.max(1, def.fan ?? 1);
  if (fan > 1 && state.status === 'running') {
    const spread = (def.fanDeg ?? 8) / 360;
    for (let i = 1; i <= Math.floor(fan / 2); i += 1) {
      for (const sign of [-1, 1]) {
        const s = turnSin(sign * i * spread);
        const co = turnCos(i * spread);
        const rot = { x: dir.x * co - dir.y * s, y: dir.x * s + dir.y * co };
        loose(state, oa, eye, rot, ctx);
        if (state.status !== 'running') return;
      }
    }
  }
};

/** The gimbal pin (west end) or counterweight latch (east end) on the deck. */
export const orreryGrip = (
  power: OrreryPower,
  angleDeg: number,
  kind: 'pin' | 'latch'
): Box => {
  const deck = orreryDeck(power, angleDeg);
  return {
    x: kind === 'pin' ? deck.x : deck.x + deck.width - ORRERY_GRIP.w,
    y: deck.y - ORRERY_GRIP.h,
    w: ORRERY_GRIP.w,
    h: ORRERY_GRIP.h,
  };
};

/** The brake holds the perch at the brass pointer (the takedown is live). */
export const orreryAtPointer = (
  oa: OrreryState,
  def: OrreryPhaseDef
): boolean => {
  const td = def.takedown;
  if (!td || !oa.braked) return false;
  const a = wrapDeg(oa.angle);
  return a >= td.fromDeg && a <= td.toDeg;
};

const overlaps = (a: ActorState, b: Box, ctx: OrreryCtx): boolean =>
  a.x + ctx.actorWidth > b.x &&
  a.x < b.x + b.w &&
  a.y + ctx.actorHeight > b.y &&
  a.y < b.y + b.h;

const breakSeals = (
  state: SimulationState,
  oa: OrreryState,
  n: number
): void => {
  for (let i = 0; i < n; i += 1) {
    oa.sealsBroken += 1;
    state.events.push(`seal-broken:${oa.sealsBroken}`);
  }
};

const phaseBreak = (state: SimulationState, oa: OrreryState): void => {
  oa.broken = true;
  state.status = 'escaped';
  state.events.push(`phase-cleared:${oa.phase}`);
  state.events.push('level-escaped');
};

/**
 * The Archer's turn, after every body, plate and arrow moved this tick:
 * riders thrown, planets dropped, its draw, the takedown and its fall.
 */
export const stepOrrery = (state: SimulationState, ctx: OrreryCtx): void => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  const def = oa ? orreryPhase(state.level, oa.phase) : null;
  if (!oa || !power || !def || state.status !== 'running') return;
  const actors = [state.player, ...state.ghosts];

  // A turning arm throws off whoever stands on its deck, into the gears.
  if (oa.turning) {
    for (const g of state.ghosts) {
      if (g.alive && g.groundId === ORRERY_DECK_ID) {
        ctx.endClone(g, 'lost');
        state.events.push(`clone-lost:${g.ghostIndex}`);
        state.events.push(`orrery-fling:${g.ghostIndex}`);
      }
    }
    if (state.player.alive && state.player.groundId === ORRERY_DECK_ID) {
      ctx.failRun('fall', 'Flung off the orrery arm!');
      return;
    }
  }

  // Planets whose ropes were cut fall into the gears.
  for (const id of def.planets ?? []) {
    if (oa.dropped.includes(id)) continue;
    const crate = state.crates.find((c) => c.id === id);
    if (!crate || crate.y < ctx.worldHeight - 20) continue;
    oa.dropped.push(id);
    state.events.push(`orrery-planet:${id}`);
    breakSeals(state, oa, 1);
    // The gears bite the first planet and the arm lurches round a notch.
    if (def.joltDeg !== undefined && oa.dropped.length === 1) {
      oa.angle = def.joltDeg;
      state.events.push('orrery-jolt');
    }
    const allDown = oa.dropped.length >= (def.planets?.length ?? 0);
    if (allDown && !def.clutch && !oa.broken) {
      phaseBreak(state, oa);
      return;
    }
  }
  // The clutch wakes the orrery: every planet down, every plate held.
  if (def.clutch && orreryClutchLive(state, def) && state.player.alive) {
    const c = centreOf(state.player, ctx);
    const feet = state.player.y + ctx.actorHeight;
    if (
      Math.abs(c.x - def.clutch.x) <= CLUTCH_REACH &&
      Math.abs(feet - def.clutch.y) <= 40
    ) {
      state.events.push('orrery-clutch');
      phaseBreak(state, oa);
      return;
    }
  }

  // Replay staggers: with the Meridian Bow already owned, a Stun Arrow hitting
  // the Archer during its 24-tick aim lock staggers it for 2 s.
  if (
    !oa.braked &&
    oa.kickedAt < 0 &&
    !oa.defeated &&
    oa.draw?.locked &&
    state.tick >= (oa.staggeredUntil ?? -1) &&
    state.shots.length > 0
  ) {
    const eye = orreryPerch(power, oa.angle);
    const keptShots: typeof state.shots = [];
    let hit = false;
    for (const s of state.shots) {
      if (
        !hit &&
        s.kind === 'stun' &&
        (s.x - eye.x) * (s.x - eye.x) + (s.y - eye.y) * (s.y - eye.y) <= 28 * 28
      ) {
        hit = true;
        oa.draw = null;
        const dur = Math.round(120 * damageWindowMultiplier(state.loadout));
        oa.staggeredUntil = state.tick + dur;
        state.events.push('orrery-staggered');
      } else {
        keptShots.push(s);
      }
    }
    if (hit) state.shots = keptShots;
  }

  stepDraw(state, oa, def, power, ctx);
  if (state.status !== 'running') return;

  // The takedown: only you, only while braked at the pointer.
  const td = def.takedown;
  if (td && oa.kickedAt < 0 && !oa.defeated && state.player.alive) {
    const grip = orreryGrip(power, oa.angle, td.kind);
    if (overlaps(state.player, grip, ctx) && orreryAtPointer(oa, def)) {
      breakSeals(state, oa, def.seals);
      if (td.kind === 'pin') {
        state.events.push('orrery-pin');
        if (!isFinalOrreryPhase(state.level, oa.phase)) {
          phaseBreak(state, oa);
          return;
        }
      } else {
        state.events.push('orrery-kick');
      }
      oa.kickedAt = state.tick;
    }
  }

  // Down into the gears; the empty deck rests at 6 o'clock with the bow.
  if (oa.kickedAt >= 0 && !oa.defeated) {
    if (state.tick >= oa.kickedAt + power.slipTicks + power.swingTicks) {
      oa.defeated = true;
      oa.defeatedAt = state.tick;
      state.events.push('orrery-defeated');
    }
  }
  if (
    oa.defeated &&
    !oa.bow &&
    state.tick >= oa.defeatedAt + power.bowDelayTicks
  ) {
    const deck = orreryDeck(power, oa.angle);
    oa.bow = { x: deck.x + deck.width / 2, y: deck.y - BOW_LIFT };
    state.events.push('orrery-bow');
  }
  const bow = oa.bow;
  if (bow && !oa.bowTaken && state.player.alive) {
    const c = centreOf(state.player, ctx);
    if (
      Math.abs(c.x - bow.x) <= BOW_REACH &&
      Math.abs(c.y - bow.y) <= BOW_REACH
    ) {
      oa.bowTaken = true;
      state.events.push('orrery-bow-taken');
    }
  }

  oa.last = actors.map((a) => ({ x: a.x, y: a.y }));
};

/** The clutch is live: every planet down and every clutch plate held. */
export const orreryClutchLive = (
  state: SimulationState,
  def: OrreryPhaseDef
): boolean => {
  const oa = state.orrery;
  if (!oa || !def.clutch) return false;
  return (
    oa.dropped.length >= (def.planets?.length ?? 0) &&
    def.clutch.plates.every((id) => Boolean(state.activeSwitches[id]))
  );
};

/** The exit opens once you hold the Meridian Bow. */
export const orreryExitOpen = (oa: OrreryState): boolean => oa.bowTaken;

/** Seals across the whole fight. */
export const orrerySealCount = (level: LevelDef): number =>
  (level.orrery ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const orrerySealsIntact = (state: SimulationState): boolean[] => {
  const oa = state.orrery;
  const phases = state.level.orrery ?? [];
  if (!oa) return [];
  return phases.flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < oa.phase) return false;
      if (i > oa.phase) return true;
      return k >= oa.sealsBroken;
    })
  );
};

/**
 * The aim line for the renderer: from its bow to whoever it is drawing on
 * (tracking or locked), or null while it isn't drawing.
 */
export const orreryAim = (
  state: SimulationState,
  actorWidth: number,
  actorHeight: number
): { from: Point; to: Point; locked: boolean; progress: number } | null => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  const eye = orreryEye(state);
  if (!oa?.draw || !power || !eye || oa.draw.target === -2) return null;
  const a = actorAt(state, oa.draw.target);
  if (!a?.alive) return null;
  return {
    from: eye,
    to: { x: a.x + actorWidth / 2, y: a.y + actorHeight / 2 },
    locked: oa.draw.locked,
    progress: 1 - (oa.draw.release - state.tick) / power.drawTicks,
  };
};

/** Who an Archer index is, for the boss bar. */
const whoIs = (idx: number): string => (idx === -1 ? 'you' : `Echo ${idx + 1}`);

/** The boss bar: the phase, and what the Archer is doing. */
export const orreryBar = (
  state: SimulationState
): { state: string; status: string } => {
  const oa = state.orrery;
  const power = orreryPower(state.level);
  const def = oa ? orreryPhase(state.level, oa.phase) : null;
  const name = def?.name ?? '';
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!oa || !power || !def) return say('calm', '');
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  if (oa.bowTaken) {
    return say(
      state.status === 'escaped' ? 'defeated' : 'vulnerable',
      state.status === 'escaped' ? 'Defeated!' : 'Meridian Bow taken · escape!'
    );
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (oa.defeated) return say('vulnerable', 'In the gears · take the bow');
  if (oa.kickedAt >= 0)
    return say('vulnerable', 'Latch kicked · off the deck!');
  if (state.tick < (oa.staggeredUntil ?? -1)) {
    return say('vulnerable', 'Staggered · rush the brake!');
  }
  if (oa.braked) {
    return orreryAtPointer(oa, def)
      ? say('vulnerable', 'Braked at the pointer · climb!')
      : say('stop', 'Braked · it can’t draw');
  }
  const draw = oa.draw;
  if (draw) {
    if (draw.target === -2) return say('calm', 'Drawing on nothing');
    return say(
      'windup',
      `${draw.locked ? 'Locked on' : 'Tracking'} ${whoIs(draw.target)} · ${secs(draw.release - state.tick)}s`
    );
  }
  const k = Math.max(
    0,
    Math.ceil((state.tick + 1 - def.fireFirst) / def.fireEvery)
  );
  const next = def.fireFirst + k * def.fireEvery - power.drawTicks;
  return say('calm', `Draws in ${secs(next - state.tick)}s`);
};
