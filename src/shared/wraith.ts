import type { WorldRewindPower } from './bosses';
import { shackleChains } from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 30 · The Rewind Wraith (Moonlit Rooftops finale). Its power is the
 * `world-rewind` (`bosses.ts`): every 360 ticks from 300 the world goes back
 * 180 ticks. The rewind is generic: the world part of `SimulationState`
 * (every field except the actors, their quivers, seals and boss state, the
 * run's clock and recording, the id counters and the event log) is copied
 * into a 180-tick ring buffer each tick and restored whole at a rewind, so
 * any world object added to the engine later is rewound too. Projectiles
 * younger than 180 ticks simply aren't in the old frame, so they vanish.
 *
 * On top of it, the Wraith's rules:
 * - Exposure: for 60 ticks after each rewind its chest clasp is open; a Stun
 *   Arrow aimed at the hourglass staggers it 120 ticks and breaks a seal,
 *   then a 240-tick white rim snaps arrows off. Anything else snaps on its
 *   body.
 * - The Hand-Spear: a timed throw at whoever is nearest when it locks; it
 *   kills you, shoots echoes, snaps on stone and sticks in wood as a step.
 *   Spears are world objects (rewound).
 * - Phases (one per segment): P1 two staggers; P2 it drifts, and a weight
 *   dropped on it while staggered (it sinks to the roof) breaks the phase;
 *   P3 an iris shutter covers the hourglass unless a bullseye is lit, and
 *   two actors' hits within 30 ticks (a coordinated strike) defeat it.
 * Every rule is a pure function of the tick and the run's state, so the
 * server replays a clear exactly. Spec: plans/campaign/bosses/rewind-wraith.md.
 */

/** One phase of the fight (one segment of the chamber). */
export type WraithPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks. */
  seals: number;
  /**
   * What breaks the phase's last seal: a stagger (`arrow`), a weight landing
   * on it while staggered (`takedown`), or a coordinated strike. Staggers
   * break one seal each, but never the last one unless the break is `arrow`.
   */
  phaseBreak: 'arrow' | 'takedown' | 'coordinated' | 'shackle';
  /**
   * Daily 45's `shackle` break: once `afterSeals` seals are broken, a brass
   * ring on its trailing chain hangs at `ring` through every lash exposure.
   * Hooked and tied to post `postId`, it anchors the Wraith to the present:
   * at its next rewind it folds time against the chain and its hourglass
   * cracks (the last seal).
   */
  shackle?: { ring: Point; postId: string; afterSeals: number };
  /**
   * Daily 45: 45° hits from the floor count. Without it, phase 1 judges a
   * 45° shot by the archer's height and wants the gantry (stage 30).
   */
  floorShots?: boolean;
  /** Where its hourglass hangs while it hovers (P2: its lane's height). */
  hourglass: Point;
  /**
   * Drifts back and forth between minX and maxX (hourglass x), passing the
   * middle at every rewind, moving `dirAtRewind` at the first one.
   */
  drift?: {
    minX: number;
    maxX: number;
    periodTicks: number;
    dirAtRewind: 1 | -1;
  };
  /** Staggered, its hem sinks onto this floor (y) and rises after. */
  sinkTo?: number;
  /** `takedown`: the hanging crate that must land on it. */
  takedownCrateId?: string;
  /** An iris shutter covers the hourglass unless this bullseye is lit. */
  shutterTargetId?: string;
  /**
   * Platforms, panels, crates, bullseyes, plates, levers and racks that
   * exist only in this phase. Pieces in no phase's layer exist in all.
   */
  layer: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

/** A Hand-Spear in flight, or stuck in wood as a step (`stuck`). */
export type WraithSpear = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: { x: number; y: number; dir: 1 | -1; ticksLeft: number } | null;
};

/**
 * The world as it was at the start of one tick: every SimulationState field
 * except `NOT_WORLD`, deep-copied, plus the Wraith's spears.
 */
export type RewindFrame = {
  tick: number;
  world: Partial<SimulationState>;
  spears: WraithSpear[];
};

export type WraithState = {
  phase: number;
  /** Seals broken in this phase. */
  sealsBroken: number;
  /** Tick of the last stagger (-1 never), who caused it, and where it was. */
  staggerAt: number;
  staggerOwner: number;
  staggerX: number;
  /** The phase broke (non-final phases end the run there). */
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** The Hand-Spears (world objects: rewound with the world). */
  spears: WraithSpear[];
  nextSpearId: number;
  /** Where the next spear will fly (locked), and at whom (-1 you, else echo). */
  aim: Point | null;
  aimTarget: number;
  /**
   * Daily 45: whom the lash will strike (-1 you, else the echo; -2 none),
   * marked at a lash rewind's snap.
   */
  lashTarget: number;
  /**
   * The world at the start of each of the last ring-size ticks (slot
   * tick % size; the size is the longest look-back).
   */
  ring: Array<RewindFrame | undefined>;
};

export type WraithContext = {
  actorWidth: number;
  actorHeight: number;
  worldWidth: number;
  worldHeight: number;
  solidPlatforms: PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/**
 * Its hem hangs this far below the hourglass (the sheet's clasp sits ~62%
 * up a 200 px figure; the doc's 80 put the drawn clasp 40 px too high), and
 * its body box is 80 × 180 up from the hem.
 */
export const WRAITH_HEM_BELOW = 120;
export const WRAITH_BOX_W = 80;
export const WRAITH_BOX_H = 180;
/** Its drawn height (world px): the sheet's figure is ~430 px, so ≤ 0.5×. */
export const WRAITH_HEIGHT = 200;
/** The minute-hand tip (where spears leave) from the hourglass, facing left. */
export const SPEAR_TIP = { x: 21, y: -77 };
/** Drawn length of a spear in flight. */
export const SPEAR_LENGTH = 96;
/** Staggered, it sinks onto the roof over this long, and rises after. */
export const WRAITH_SINK_TICKS = 20;
const SPEAR_SUBSTEPS = 4;
const SPEAR_STEP_HEIGHT = 8;

/**
 * SimulationState fields that are not the world: the rewind never touches
 * them. Everything else (crates, ropes, panels' stuck arrows, plates,
 * levers, bullseyes, bridges, crumbles, pickups, shots, enemies, and any
 * world field added later) is copied and restored whole.
 */
const NOT_WORLD: ReadonlySet<string> = new Set([
  'level',
  'tick',
  'status',
  'failReason',
  'failCause',
  'segment',
  // Actors (their quivers live on them) and their recordings.
  'player',
  'ghosts',
  'ghostRuns',
  'ghostClock',
  'ghostClocks',
  'recordedInputs',
  'recordedKeyframes',
  'playerTrips',
  // The key is carried; the exit is recomputed every tick.
  'keyCollected',
  'keyPosition',
  'exitUnlocked',
  // Bosses (seals) and the Gaol Chain (part of the runner, not the world).
  'lastEcho',
  'copycat',
  'lagwarden',
  'wraith',
  'chain',
  // A boss's shackle points are republished every tick (daily 45's ring).
  'shackles',
  // The runner's loadout and what it has picked up are carried like the
  // key. (An Aegis lives on its actor, so a spent one is never handed back.)
  'loadout',
  'goldFragmentCollected',
  'collectedInkCaches',
  // Ids only grow, so a restored object never shares one with a new one.
  'nextShotId',
  'nextArrowId',
  'events',
]);

/** A deep copy of plain data (arrays and plain objects); anything else is shared. */
const copyData = (v: unknown): unknown => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const out = new Array<unknown>(v.length);
    for (let i = 0; i < v.length; i += 1) out[i] = copyData(v[i]);
    return out;
  }
  const proto: unknown = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = copyData(x);
  return out;
};

const copySpears = (spears: WraithSpear[]): WraithSpear[] =>
  spears.map((s) => ({ ...s, stuck: s.stuck ? { ...s.stuck } : null }));

const takeFrame = (state: SimulationState, w: WraithState): RewindFrame => {
  const world: Partial<SimulationState> = {};
  for (const [k, v] of Object.entries(state)) {
    if (!NOT_WORLD.has(k)) Reflect.set(world, k, copyData(v));
  }
  return { tick: state.tick, world, spears: copySpears(w.spears) };
};

/** Puts a frame's world back (the frame's objects become the live ones). */
const restoreFrame = (
  state: SimulationState,
  w: WraithState,
  frame: RewindFrame
): void => {
  for (const k of Object.keys(state)) {
    if (!NOT_WORLD.has(k) && !(k in frame.world)) {
      Reflect.deleteProperty(state, k);
    }
  }
  for (const [k, v] of Object.entries(frame.world)) Reflect.set(state, k, v);
  w.spears = frame.spears;
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's rewind power, if the Wraith runs it. */
export const wraithPower = (level: LevelDef): WorldRewindPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'world-rewind' && level.wraith?.length ? p : null;
};

/** The phase being played (its seals, position and rules). */
export const wraithPhase = (
  level: LevelDef,
  phase: number
): WraithPhaseDef | null => level.wraith?.[phase] ?? null;

export const isFinalWraithPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.wraith?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer (plus what
 * belongs to no layer), and the phase's quiver. Other chambers come back
 * unchanged.
 */
export const wraithPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.wraith;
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
    switches: level.switches.filter(keep),
    crates: level.crates.filter(keep),
    ...(level.panels ? { panels: level.panels.filter(keep) } : {}),
    ...(level.targets ? { targets: level.targets.filter(keep) } : {}),
    ...(level.levers ? { levers: level.levers.filter(keep) } : {}),
    ...(level.racks ? { racks: level.racks.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createWraithState = (
  level: LevelDef,
  segment: number
): WraithState | null => {
  const power = wraithPower(level);
  if (!power) return null;
  return {
    phase: segment,
    sealsBroken: 0,
    staggerAt: -1,
    staggerOwner: -2,
    staggerX: 0,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    spears: [],
    nextSpearId: 1,
    aim: null,
    aimTarget: -2,
    lashTarget: -2,
    ring: new Array<RewindFrame | undefined>(rewindRingSize(power)),
  };
};

// ── The clock ─────────────────────────────────────────────────────────────

/** One rewind in each cycle (`WorldRewindPower.rewinds`). */
export type RewindSlot = NonNullable<WorldRewindPower['rewinds']>[number];

/** The rewinds of each cycle (stage 30: one, `rewindTicks` back). */
export const rewindSchedule = (power: WorldRewindPower): RewindSlot[] =>
  power.rewinds ?? [
    {
      atOffset: 0,
      lookBack: power.rewindTicks,
      exposeTicks: power.exposeTicks,
    },
  ];

/** Frames kept: the longest look-back. */
const rewindRingSize = (power: WorldRewindPower): number =>
  Math.max(power.rewindTicks, ...rewindSchedule(power).map((r) => r.lookBack));

/** Ticks since this rewind last snapped (negative: not yet), within a cycle. */
const sinceSnap = (
  power: WorldRewindPower,
  r: RewindSlot,
  tick: number
): number => {
  const s = tick - power.firstRewind - r.atOffset;
  return s < 0 ? s : s % power.cycleTicks;
};

/** The rewind landing at the start of this tick, if any. */
export const rewindAt = (
  power: WorldRewindPower,
  tick: number
): RewindSlot | null =>
  rewindSchedule(power).find((r) => sinceSnap(power, r, tick) === 0) ?? null;

/** A rewind lands at the start of this tick. */
export const isRewindTick = (power: WorldRewindPower, tick: number): boolean =>
  rewindAt(power, tick) !== null;

/** The first rewind at or after this tick. */
export const nextRewindAt = (power: WorldRewindPower, tick: number): number =>
  Math.min(
    ...rewindSchedule(power).map((r) => {
      const start = power.firstRewind + r.atOffset;
      return tick <= start
        ? start
        : start +
            Math.ceil((tick - start) / power.cycleTicks) * power.cycleTicks;
    })
  );

/** The rewind whose exposure is open on this tick, and how long it has been. */
export const exposureAt = (
  power: WorldRewindPower,
  tick: number
): { rewind: RewindSlot; since: number } | null => {
  for (const r of rewindSchedule(power)) {
    const since = sinceSnap(power, r, tick);
    if (since >= 0 && since < r.exposeTicks) return { rewind: r, since };
  }
  return null;
};

/** The clasp is open (the hourglass can be hit) on this tick. */
export const isExposed = (power: WorldRewindPower, tick: number): boolean =>
  exposureAt(power, tick) !== null;

/** What the rewind clock is doing on a tick (progress runs 0 → 1). */
export type RewindPhase =
  | { kind: 'calm'; ticksToRewind: number }
  | { kind: 'windup'; progress: number; ticksLeft: number }
  | { kind: 'exposed'; progress: number; ticksLeft: number };

export const rewindPhaseAt = (
  power: WorldRewindPower,
  tick: number
): RewindPhase => {
  const open = exposureAt(power, tick);
  if (open) {
    const { since, rewind } = open;
    return {
      kind: 'exposed',
      progress: since / rewind.exposeTicks,
      ticksLeft: rewind.exposeTicks - since,
    };
  }
  const next = nextRewindAt(power, tick);
  const left = next - tick;
  if (left <= power.windupTicks) {
    return {
      kind: 'windup',
      progress: 1 - left / power.windupTicks,
      ticksLeft: left,
    };
  }
  return { kind: 'calm', ticksToRewind: left };
};

export const wraithStaggered = (
  w: WraithState,
  power: WorldRewindPower,
  tick: number
): boolean => w.staggerAt >= 0 && tick - w.staggerAt < power.staggerTicks;

/** The white rim after a stagger. */
export const wraithRim = (
  w: WraithState,
  power: WorldRewindPower,
  tick: number
): boolean => {
  if (w.staggerAt < 0) return false;
  const since = tick - w.staggerAt;
  return (
    since >= power.staggerTicks &&
    since < power.staggerTicks + power.staggerCooldownTicks
  );
};

/** P3's iris shutter is open (its bullseye is lit), or there is none. */
export const wraithShutterOpen = (
  state: Pick<SimulationState, 'targetsLit'>,
  def: WraithPhaseDef
): boolean =>
  !def.shutterTargetId || (state.targetsLit[def.shutterTargetId] ?? 0) > 0;

// ── Where it is ───────────────────────────────────────────────────────────

/** A triangle wave through the lane's middle at every rewind. */
const driftX = (
  drift: NonNullable<WraithPhaseDef['drift']>,
  power: WorldRewindPower,
  tick: number
): number => {
  const p = Math.max(4, drift.periodTicks);
  const u = (((tick - power.firstRewind) % p) + p) % p;
  const f = u / p;
  const tri = f < 0.25 ? 4 * f : f < 0.75 ? 2 - 4 * f : 4 * f - 4;
  const mid = (drift.minX + drift.maxX) / 2;
  const half = (drift.maxX - drift.minX) / 2;
  return mid + drift.dirAtRewind * half * tri;
};

const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * Math.max(0, Math.min(1, t));

/** Its hourglass this tick (P2: drifting, frozen and sunk while staggered). */
export const wraithHourglass = (
  level: LevelDef,
  w: WraithState,
  tick: number
): Point => {
  const def = wraithPhase(level, w.phase);
  const power = wraithPower(level);
  if (!def || !power) return { x: 0, y: 0 };
  let x = def.drift ? driftX(def.drift, power, tick) : def.hourglass.x;
  let y = def.hourglass.y;
  if (w.staggerAt >= 0) {
    const since = tick - w.staggerAt;
    const end = power.staggerTicks;
    const rise = (since - end) / WRAITH_SINK_TICKS;
    if (def.drift) {
      if (since < end) x = w.staggerX;
      else if (rise < 1) x = lerp(w.staggerX, x, rise);
    }
    if (def.sinkTo !== undefined) {
      const sunk = def.sinkTo - WRAITH_HEM_BELOW;
      if (since < end) y = lerp(y, sunk, since / WRAITH_SINK_TICKS);
      else if (rise < 1) y = lerp(sunk, y, rise);
    }
  }
  return { x, y };
};

/** Its body box (arrows snap on it; a weight lands on it). */
export const wraithBox = (
  hg: Point
): { x: number; y: number; w: number; h: number } => ({
  x: hg.x - WRAITH_BOX_W / 2,
  y: hg.y + WRAITH_HEM_BELOW - WRAITH_BOX_H,
  w: WRAITH_BOX_W,
  h: WRAITH_BOX_H,
});

/** Whoever is nearest its hourglass (-1 you, else the echo's index). */
export const wraithNearestActor = (
  state: SimulationState,
  from: Point,
  box: { actorWidth: number; actorHeight: number } = {
    actorWidth: 28,
    actorHeight: 38,
  }
): { idx: number; x: number; y: number } | null => {
  let best: { idx: number; x: number; y: number } | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const x = a.x + box.actorWidth / 2;
    const y = a.y + box.actorHeight / 2;
    const d = (x - from.x) * (x - from.x) + (y - from.y) * (y - from.y);
    if (d < bestD) {
      bestD = d;
      best = { idx: a.isGhost ? a.ghostIndex : -1, x, y };
    }
  }
  return best;
};

/** The minute-hand tip, turned toward `towardX`. */
export const wraithSpearOrigin = (hg: Point, towardX: number): Point => ({
  x: hg.x + (towardX < hg.x ? SPEAR_TIP.x : -SPEAR_TIP.x),
  y: hg.y + SPEAR_TIP.y,
});

/** Where the Hand-Spear stands on a tick: telegraph (aim locked or not). */
export const spearTelegraph = (
  power: WorldRewindPower,
  tick: number
): { ticksLeft: number; locked: boolean } | null => {
  const sp = power.spear;
  const next =
    tick <= sp.first
      ? sp.first
      : sp.first + Math.ceil((tick - sp.first) / sp.every) * sp.every;
  const left = next - tick;
  if (left <= 0 || left > sp.telegraph) return null;
  return { ticksLeft: left, locked: left <= sp.lock };
};

// ── The rewind (start of every tick) ──────────────────────────────────────

/**
 * Called first thing in every tick: on a rewind tick the world goes back to
 * its frame from 180 ticks ago; then this tick's frame is stored.
 */
export const wraithTickStart = (state: SimulationState): void => {
  const w = state.wraith;
  const power = wraithPower(state.level);
  if (!w || !power || w.defeated || w.broken) return;
  const t = state.tick;
  const size = w.ring.length;
  const slot = t % size;
  const rewind = rewindAt(power, t);
  if (rewind) {
    // Daily 45: anchored by its shackle, it folds time against the chain.
    const def = wraithPhase(state.level, w.phase);
    if (def && shackleAnchored(state, def)) {
      w.sealsBroken = def.seals;
      state.shackles = [];
      state.events.push(`wraith-anchored:${t}`);
      phaseBreak(state, w);
      return;
    }
    const back = t - rewind.lookBack;
    const frame = w.ring[((back % size) + size) % size];
    if (frame && frame.tick === back) {
      // Whatever didn't exist 3 s ago is unmade (the client marks it).
      const oldShots = new Set((frame.world.shots ?? []).map((s) => s.id));
      for (const s of state.shots) {
        if (!oldShots.has(s.id)) {
          state.events.push(
            `wraith-unmade:${Math.round(s.x)}:${Math.round(s.y)}`
          );
        }
      }
      const oldSteps = new Set(
        (frame.world.stuckArrows ?? []).map((s) => s.id)
      );
      for (const s of state.stuckArrows) {
        if (!oldSteps.has(s.id)) {
          state.events.push(
            `wraith-unstuck:${Math.round(s.x)}:${Math.round(s.y)}:${s.dir}`
          );
        }
      }
      restoreFrame(state, w, frame);
    }
    state.events.push(`wraith-rewind:${t}`);
    // Daily 45: a lash rewind marks whoever is nearest its mask now.
    if (rewind.lash) {
      const target = wraithNearestActor(
        state,
        power.lashFrom ?? wraithHourglass(state.level, w, t)
      );
      w.lashTarget = target ? target.idx : -2;
      if (target) state.events.push(`wraith-lash-mark:${target.idx}`);
    }
  }
  w.ring[slot] = takeFrame(state, w);
};

/** The frame the next rewind will restore (for its telegraph), if stored. */
export const upcomingRewindFrame = (
  state: SimulationState
): { at: number; frame: RewindFrame } | null => {
  const w = state.wraith;
  const power = wraithPower(state.level);
  if (!w || !power || w.defeated || w.broken) return null;
  const at = nextRewindAt(power, state.tick);
  const rewind = rewindAt(power, at);
  if (!rewind) return null;
  const back = at - rewind.lookBack;
  const size = w.ring.length;
  const frame = w.ring[((back % size) + size) % size];
  return frame && frame.tick === back ? { at, frame } : null;
};

/** Daily 45: the shackle ring's id in `SimulationState.shackles`. */
export const WRAITH_SHACKLE = 'wraith-shackle';

/** Daily 45: its shackle is hooked and tied off at the phase's post. */
export const shackleAnchored = (
  state: SimulationState,
  def: WraithPhaseDef
): boolean =>
  def.phaseBreak === 'shackle' &&
  def.shackle !== undefined &&
  shackleChains(state, WRAITH_SHACKLE).some(
    (c) =>
      c.phase === 'tied' &&
      c.tie?.kind === 'post' &&
      c.tie.id === def.shackle?.postId
  );

/** Spears stuck in wood are one-way steps. */
export const wraithPlatforms = (state: SimulationState): PlatformDef[] => {
  const w = state.wraith;
  const power = wraithPower(state.level);
  if (!w || !power) return [];
  const out: PlatformDef[] = [];
  for (const s of w.spears) {
    if (!s.stuck) continue;
    out.push({
      id: `wraith-spear-${s.id}`,
      x: s.stuck.x,
      y: s.stuck.y,
      width: power.spear.woodStepPx,
      height: SPEAR_STEP_HEIGHT,
      style: 'ledge',
    });
  }
  return out;
};

// ── Its turn (end of every tick) ──────────────────────────────────────────

const inBox = (
  x: number,
  y: number,
  b: { x: number; y: number; w: number; h: number }
): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** The Hand-Spear: lock, throw, fly, stick or snap. */
const stepSpears = (
  state: SimulationState,
  w: WraithState,
  power: WorldRewindPower,
  ctx: WraithContext
): void => {
  const sp = power.spear;
  const t = state.tick;
  const hg = wraithHourglass(state.level, w, t);
  if (!w.defeated && !w.broken) {
    const toLock = t + sp.lock - sp.first;
    if (toLock >= 0 && toLock % sp.every === 0) {
      const target = wraithNearestActor(state, hg, ctx);
      w.aim = target ? { x: target.x, y: target.y } : null;
      w.aimTarget = target ? target.idx : -2;
      if (target) {
        state.events.push(
          `wraith-spear-lock:${target.idx}:${Math.round(target.x)}:${Math.round(target.y)}`
        );
      }
    }
    const since = t - sp.first;
    if (since >= 0 && since % sp.every === 0) {
      if (w.aim && !wraithStaggered(w, power, t)) {
        const from = wraithSpearOrigin(hg, w.aim.x);
        const dx = w.aim.x - from.x;
        const dy = w.aim.y - from.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const speed = sp.pxPerSec / 60;
        const id = w.nextSpearId;
        w.nextSpearId += 1;
        w.spears.push({
          id,
          x: from.x,
          y: from.y,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed,
          stuck: null,
        });
        state.events.push(`wraith-spear:${id}:${w.aimTarget}`);
      }
      w.aim = null;
      w.aimTarget = -2;
    }
  }

  const kept: WraithSpear[] = [];
  for (const s of w.spears) {
    if (s.stuck) {
      s.stuck.ticksLeft -= 1;
      if (s.stuck.ticksLeft > 0) kept.push(s);
      else state.events.push(`wraith-spear-drop:${s.id}`);
      continue;
    }
    let done = false;
    for (let k = 0; k < SPEAR_SUBSTEPS && !done; k += 1) {
      s.x += s.vx / SPEAR_SUBSTEPS;
      s.y += s.vy / SPEAR_SUBSTEPS;
      const { x, y } = s;
      const hits = (a: ActorState): boolean =>
        a.alive &&
        x >= a.x &&
        x <= a.x + ctx.actorWidth &&
        y >= a.y &&
        y <= a.y + ctx.actorHeight;
      if (hits(state.player)) {
        ctx.failRun('arrow', 'Run through by the Hand-Spear!');
        if (state.status !== 'running') return;
        // An Aegis absorbed it: the spear is spent.
        done = true;
        break;
      }
      const ghost = state.ghosts.find(hits);
      if (ghost) {
        ctx.endClone(ghost, 'shot');
        // An Aegis may take it: the echo lives on, the spear is spent.
        if (!ghost.alive) {
          state.events.push(`clone-shot:${ghost.ghostIndex}:wraith-spear`);
        }
        done = true;
        break;
      }
      // Wood: it sticks out of the panel's face as a step.
      const panel = (state.level.panels ?? []).find(
        (pn) =>
          x > pn.x && x < pn.x + pn.width && y > pn.y && y < pn.y + pn.height
      );
      if (panel) {
        const dir: 1 | -1 = s.vx >= 0 ? 1 : -1;
        s.stuck = {
          x: dir > 0 ? panel.x - sp.woodStepPx : panel.x + panel.width,
          y,
          dir,
          ticksLeft: sp.woodTicks,
        };
        state.events.push(`wraith-spear-stuck:${s.id}`);
        kept.push(s);
        done = true;
        break;
      }
      if (
        ctx.solidPlatforms.some(
          (p) =>
            p.style !== 'ledge' &&
            !p.solidFor &&
            x > p.x &&
            x < p.x + p.width &&
            y > p.y &&
            y < p.y + p.height
        )
      ) {
        state.events.push(
          `wraith-spear-snap:${Math.round(x)}:${Math.round(y)}`
        );
        done = true;
        break;
      }
      if (
        x < -60 ||
        x > ctx.worldWidth + 60 ||
        y < -80 ||
        y > ctx.worldHeight + 40
      ) {
        done = true;
        break;
      }
    }
    if (!done) kept.push(s);
  }
  w.spears = kept;
};

/** The arrow's line passes within `r` of the hourglass, ahead of its tip. */
const aimedAt = (shot: ShotState, hg: Point, r: number): boolean => {
  const dx = hg.x - shot.x;
  const dy = hg.y - shot.y;
  const v2 = shot.vx * shot.vx + shot.vy * shot.vy;
  if (v2 === 0) return dx * dx + dy * dy <= r * r;
  const cross = shot.vx * dy - shot.vy * dx;
  const dot = shot.vx * dx + shot.vy * dy;
  return cross * cross <= r * r * v2 && dot >= -r * Math.sqrt(v2);
};

const phaseBreak = (state: SimulationState, w: WraithState): void => {
  if (!isFinalWraithPhase(state.level, w.phase)) {
    w.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${w.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: it unwinds, and the exit portal opens on the roof.
  w.defeated = true;
  w.defeatedAt = state.tick;
  state.events.push('wraith-defeated');
};

/** An arrow reached its body: the hourglass takes it, or it snaps off. */
const arrowOnWraith = (
  state: SimulationState,
  w: WraithState,
  def: WraithPhaseDef,
  power: WorldRewindPower,
  shot: ShotState,
  hg: Point
): void => {
  const t = state.tick;
  const owner = shot.owner;
  const snap = (reason: string): void => {
    state.events.push(`wraith-snap:${reason}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`);
  };
  if (shot.kind !== 'stun' || !aimedAt(shot, hg, power.hourglassRadius)) {
    snap('body');
    return;
  }
  // Stage 30 P1: require weak-point shots from gantry height (or level flight),
  // closing the blind floor-alley jump-up shot. A 45° hit always reaches the
  // body at about the same height wherever it was loosed, so judge it by
  // where the archer stood: the shot's start, back along its flight.
  if (w.phase === 0 && shot.vy !== 0 && !def.floorShots) {
    const speed = Math.sqrt(shot.vx * shot.vx + shot.vy * shot.vy);
    const fromY = shot.y - (shot.vy * shot.travelled) / speed;
    if (fromY > 210) {
      snap('body');
      return;
    }
  }
  if (!wraithShutterOpen(state, def)) {
    snap('shutter');
    return;
  }
  if (wraithStaggered(w, power, t)) {
    // P3: a second actor's hit inside the window is a coordinated strike.
    if (
      def.phaseBreak === 'coordinated' &&
      t - w.staggerAt <= power.coordinatedWindowTicks &&
      owner !== w.staggerOwner
    ) {
      w.sealsBroken = def.seals;
      state.events.push(`wraith-strike:${owner}:${w.staggerOwner}`);
      phaseBreak(state, w);
      return;
    }
    snap('staggered');
    return;
  }
  if (wraithRim(w, power, t)) {
    snap('rim');
    return;
  }
  if (!isExposed(power, t)) {
    snap('closed');
    return;
  }
  // A stagger: one seal (never the phase's last unless a stagger breaks it).
  w.staggerAt = t;
  w.staggerOwner = owner;
  w.staggerX = hg.x;
  if (def.phaseBreak === 'arrow' || w.sealsBroken < def.seals - 1) {
    w.sealsBroken = Math.min(def.seals, w.sealsBroken + 1);
  }
  state.events.push(`wraith-stagger:${owner}:${w.sealsBroken}`);
  if (def.phaseBreak === 'arrow' && w.sealsBroken >= def.seals) {
    phaseBreak(state, w);
  }
};

/**
 * The Wraith's turn, after every body and arrow moved this tick: its spears,
 * arrows that reached it, and P2's weight.
 */
export const stepWraith = (
  state: SimulationState,
  ctx: WraithContext
): void => {
  const w = state.wraith;
  const power = wraithPower(state.level);
  if (!w || !power || state.status !== 'running') return;
  const def = wraithPhase(state.level, w.phase);
  if (!def) return;
  stepSpears(state, w, power, ctx);
  if (state.status !== 'running' || w.defeated || w.broken) return;

  const t = state.tick;
  const hg = wraithHourglass(state.level, w, t);
  const box = wraithBox(hg);
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    if (w.broken || w.defeated || !inBox(shot.x, shot.y, box)) {
      kept.push(shot);
      continue;
    }
    arrowOnWraith(state, w, def, power, shot, hg);
  }
  state.shots = kept;
  if (w.broken || w.defeated) return;

  // P2: the weight lands on it while it lies staggered on the roof.
  if (def.phaseBreak === 'takedown' && wraithStaggered(w, power, t)) {
    const c = state.crates.find((cr) => cr.id === def.takedownCrateId);
    if (
      c &&
      !c.hung &&
      c.vy > 0 &&
      c.x < box.x + box.w &&
      c.x + c.size > box.x &&
      c.y < box.y + box.h &&
      c.y + c.size > box.y
    ) {
      w.sealsBroken = def.seals;
      state.events.push(`wraith-takedown:${c.id}`);
      phaseBreak(state, w);
    }
  }

  if (power.rewinds) {
    stepLash(state, w, power, ctx);
    if (state.status !== 'running') return;
    publishShackle(state, w, def, power);
  }
};

/**
 * Daily 45's lash: as a lash rewind's exposure ends, its clock hands strike
 * the actor marked at the snap (or, if that one is gone, whoever is nearest),
 * anywhere in the court. It kills you and shoots an echo.
 */
const stepLash = (
  state: SimulationState,
  w: WraithState,
  power: WorldRewindPower,
  ctx: WraithContext
): void => {
  const t = state.tick;
  const due = rewindSchedule(power).some(
    (r) => r.lash && sinceSnap(power, r, t) === r.exposeTicks
  );
  if (!due) return;
  const marked =
    w.lashTarget === -1
      ? state.player
      : state.ghosts.find((g) => g.ghostIndex === w.lashTarget);
  w.lashTarget = -2;
  let idx = marked?.alive ? (marked.isGhost ? marked.ghostIndex : -1) : -2;
  if (idx === -2) {
    const nearest = wraithNearestActor(
      state,
      power.lashFrom ?? wraithHourglass(state.level, w, t),
      ctx
    );
    if (!nearest) return;
    idx = nearest.idx;
  }
  state.events.push(`wraith-lash:${idx}`);
  if (idx === -1) {
    ctx.failRun('arrow', "Struck by the Wraith's lash!");
    return;
  }
  const ghost = state.ghosts.find((g) => g.ghostIndex === idx);
  if (!ghost) return;
  ctx.endClone(ghost, 'shot');
  if (!ghost.alive) state.events.push(`clone-shot:${idx}:wraith-lash`);
};

/**
 * Daily 45: once enough seals are broken its shackle ring hangs on its
 * trailing chain through every lash exposure (hookable while no chain is
 * on it), and stays while a chain is tied to it.
 */
const publishShackle = (
  state: SimulationState,
  w: WraithState,
  def: WraithPhaseDef,
  power: WorldRewindPower
): void => {
  const sh = def.phaseBreak === 'shackle' ? def.shackle : undefined;
  if (!sh || w.sealsBroken < sh.afterSeals) {
    state.shackles = [];
    return;
  }
  const open = exposureAt(power, state.tick);
  const lashOpen = Boolean(open?.rewind.lash);
  const chains = shackleChains(state, WRAITH_SHACKLE);
  const tied = chains.some((c) => c.phase === 'tied');
  if (!lashOpen && !tied) {
    state.shackles = [];
    return;
  }
  state.shackles = [
    {
      id: WRAITH_SHACKLE,
      x: sh.ring.x,
      y: sh.ring.y,
      hookable: lashOpen && chains.length === 0,
    },
  ];
};

/** The exit portal opens once it is defeated (last phase). */
export const wraithExitOpen = (w: WraithState): boolean => w.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const wraithSealCount = (level: LevelDef): number =>
  (level.wraith ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const wraithSealsIntact = (state: SimulationState): boolean[] => {
  const w = state.wraith;
  if (!w) return [];
  return (state.level.wraith ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < w.phase) return false;
      if (i > w.phase) return true;
      if (w.broken || w.defeated) return false;
      return k >= w.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const wraithBar = (
  state: SimulationState
): { state: string; status: string } => {
  const w = state.wraith;
  const power = wraithPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (ticks / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!w || !power) return say('calm', '');
  const t = state.tick;
  if (w.defeated) {
    return say(
      state.status === 'escaped' ? 'defeated' : 'vulnerable',
      state.status === 'escaped' ? 'Unwound' : 'Unwound · to the portal!'
    );
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (wraithStaggered(w, power, t)) return say('vulnerable', 'Staggered');
  // Daily 45: tied to the post, it waits for its next fold to crack.
  const def = wraithPhase(state.level, w.phase);
  if (def && shackleAnchored(state, def)) {
    return say(
      'vulnerable',
      `Anchored · cracks in ${secs(nextRewindAt(power, t) - t)}s`
    );
  }
  const open = exposureAt(power, t);
  if (open?.rewind.lash && !wraithRim(w, power, t)) {
    return say(
      'vulnerable',
      `Clasp open · lash in ${secs(open.rewind.exposeTicks - open.since)}s`
    );
  }
  const phase = rewindPhaseAt(power, t);
  if (phase.kind === 'windup') {
    return say('windup', `Rewind in ${secs(phase.ticksLeft)}s`);
  }
  if (phase.kind === 'exposed') {
    return wraithRim(w, power, t)
      ? say(
          'stop',
          `White rim · ${secs(w.staggerAt + power.staggerTicks + power.staggerCooldownTicks - t)}s`
        )
      : say('vulnerable', `Clasp open · ${secs(phase.ticksLeft)}s`);
  }
  if (wraithRim(w, power, t)) return say('stop', 'White rim');
  return say('calm', `Rewind in ${secs(phase.ticksToRewind)}s`);
};
