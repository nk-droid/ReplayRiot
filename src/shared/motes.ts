import type { LevelDef, Point } from './levels';
import type { RiftStrain, RiftZoneDef } from './corruption';
import type { ArrowKind, ShotState, SimulationState } from './simulation';

/**
 * Rift motes and arrows on rift nodes (stage 64, `plans/mechanics/
 * enemies.md` §7, `corrupted_clones.md` §3.3, §5).
 *
 * - A mote is a fist-sized knot of static drifting a fixed path at a fixed
 *   speed. Its position is a pure function of the tick (each segment
 *   restarts at tick 0), so the client draws it and the server replays it
 *   from the same number. Touching a clean echo fractures it at once into
 *   the mote's strain. It passes through you (a sting, nothing more),
 *   crates and walls.
 * - Any arrow that reaches a mote disperses it for 4 s: it keeps drifting
 *   as a faint outline and can't corrupt. The arrow drops where it hit.
 *   A Resonance Arrow destroys it outright, for the rest of the run, and
 *   is spent (stage 72).
 * - An arrow on a rift node (24 × 24 round `nodeAt`) darkens its field for
 *   4 s and shatters. A dark field fills no ring and empties the rings
 *   inside it; when it relights, rings start from zero. Shielded nodes
 *   (`nodeShielded`, and by default nodes behind a grille) let arrows by.
 */

/** A dispersed mote stays an outline this long (4 s). */
export const MOTE_DISPERSE_TICKS = 240;
/** An arrow on a node darkens its field this long (4 s). */
export const NODE_SUPPRESS_TICKS = 240;
/** A mote's radius when its def gives none. */
export const MOTE_RADIUS = 12;
/** Half the node's arrow hit box (24 × 24). */
export const NODE_HIT_HALF = 12;
/** An arrow catches a mote's crackle this far outside its radius. */
const MOTE_SHOT_SLACK = 4;

/** The actor box (`simulation.ts` ACTOR_WIDTH / ACTOR_HEIGHT). */
const ACTOR_W = 28;
const ACTOR_H = 38;

export type MoteDef = {
  id: string;
  strain: RiftStrain;
  /** Its centre's path: there and back (`pingpong`, default) or a loop. */
  path: Point[];
  mode?: 'pingpong' | 'loop';
  /** px/s along the path (60 in the docs). */
  speed: number;
  /** Default 12. */
  radius?: number;
  /** Starts this many ticks along its path. */
  offsetTicks?: number;
};

export type MoteState = {
  /** A mote is an outline while the tick is below this. */
  dispersedUntil: Record<string, number>;
  /** A field is dark while the tick is below this (an arrow hit its node). */
  suppressedUntil: Record<string, number>;
  /** Motes inside you last tick (a sting on the way in). */
  stinging: Record<string, boolean>;
  /** Motes a Resonance Arrow has destroyed (gone for the run). */
  destroyed?: Record<string, boolean>;
};

export const createMoteState = (level: LevelDef): MoteState => {
  const dispersedUntil: Record<string, number> = {};
  for (const m of level.motes ?? []) dispersedUntil[m.id] = 0;
  const suppressedUntil: Record<string, number> = {};
  for (const f of level.riftFields ?? []) suppressedUntil[f.id] = 0;
  return { dispersedUntil, suppressedUntil, stinging: {} };
};

/** A mote's centre at a tick (a pure function of time). */
export const motePosition = (def: MoteDef, tick: number): Point => {
  const pts =
    def.mode === 'loop' && def.path.length > 2
      ? [...def.path, def.path[0]!]
      : def.path;
  const first = pts[0] ?? { x: 0, y: 0 };
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const len = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
    lens.push(len);
    total += len;
  }
  if (total <= 0) return first;
  const t = Math.max(0, tick + (def.offsetTicks ?? 0));
  let d = (def.speed * t) / 60;
  if (def.mode === 'loop' && def.path.length > 2) {
    d %= total;
  } else {
    d %= 2 * total;
    if (d > total) d = 2 * total - d;
  }
  for (let i = 0; i < lens.length; i += 1) {
    const len = lens[i]!;
    if (d <= len || i === lens.length - 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const f = len > 0 ? Math.min(1, d / len) : 0;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    d -= len;
  }
  return first;
};

/** Which way a mote is drifting along x at a tick (+1 east, -1 west, 0). */
export const moteHeading = (def: MoteDef, tick: number): -1 | 0 | 1 => {
  const a = motePosition(def, tick);
  const b = motePosition(def, tick + 1);
  return b.x > a.x ? 1 : b.x < a.x ? -1 : 0;
};

export const moteRadius = (def: MoteDef): number => def.radius ?? MOTE_RADIUS;

/** Whether a mote is a dispersed outline at a tick (or destroyed). */
export const moteDispersed = (state: SimulationState, def: MoteDef): boolean =>
  state.corruption?.motes.destroyed?.[def.id] === true ||
  state.tick < (state.corruption?.motes.dispersedUntil[def.id] ?? 0);

/** Whether a Resonance Arrow has destroyed a mote (for the rest of the run). */
export const moteDestroyed = (state: SimulationState, def: MoteDef): boolean =>
  state.corruption?.motes.destroyed?.[def.id] === true;

/** Ticks left of a mote's dispersal (0 while it's whole). */
export const moteDispersedLeft = (
  state: SimulationState,
  def: MoteDef
): number =>
  Math.max(
    0,
    (state.corruption?.motes.dispersedUntil[def.id] ?? 0) - state.tick
  );

/** Whether an arrow has a field dark right now. */
export const nodeSuppressed = (
  state: SimulationState,
  def: RiftZoneDef
): boolean =>
  state.tick < (state.corruption?.motes.suppressedUntil[def.id] ?? 0);

/** Ticks left of a field's darkness (0 while it's lit). */
export const nodeSuppressedLeft = (
  state: SimulationState,
  def: RiftZoneDef
): number =>
  Math.max(
    0,
    (state.corruption?.motes.suppressedUntil[def.id] ?? 0) - state.tick
  );

/** Arrows pass a shielded node (by default, one behind a grille). */
export const nodeShieldedFromArrows = (def: RiftZoneDef): boolean =>
  def.nodeShielded ?? def.nodeCoverable === false;

const circleHitsBox = (
  cx: number,
  cy: number,
  r: number,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  const nx = Math.min(x + w, Math.max(x, cx));
  const ny = Math.min(y + h, Math.max(y, cy));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
};

/**
 * An arrow's tip at (x, y) this substep: it disperses a whole mote (and
 * drops there) or darkens a field whose node it strikes (and shatters).
 * True when the arrow is spent. Called from `stepShots`.
 */
export const moteShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  drop: (kind: ArrowKind, x: number, y: number) => void
): boolean => {
  const cor = state.corruption;
  if (!cor) return false;
  const at = state.tick + 1;
  for (const def of state.level.motes ?? []) {
    if (moteDispersed(state, def)) continue;
    const c = motePosition(def, at);
    const r = moteRadius(def) + MOTE_SHOT_SLACK;
    if ((x - c.x) ** 2 + (y - c.y) ** 2 > r * r) continue;
    // One note unmakes it: a Resonance Arrow destroys a mote and is spent.
    if (shot.kind === 'resonance') {
      (cor.motes.destroyed ??= {})[def.id] = true;
      state.events.push(`mote-destroyed:${def.id}:${shot.owner}`);
      return true;
    }
    cor.motes.dispersedUntil[def.id] = state.tick + MOTE_DISPERSE_TICKS;
    state.events.push(`mote-dispersed:${def.id}:${shot.owner}`);
    drop(shot.kind, x, y);
    return true;
  }
  for (const def of state.level.riftFields ?? []) {
    if (nodeShieldedFromArrows(def)) continue;
    const n = def.nodeAt;
    if (
      Math.abs(x - n.x) > NODE_HIT_HALF ||
      Math.abs(y - n.y) > NODE_HIT_HALF
    ) {
      continue;
    }
    cor.motes.suppressedUntil[def.id] = state.tick + NODE_SUPPRESS_TICKS;
    state.events.push(`rift-node-hit:${def.id}:${shot.owner}`);
    return true;
  }
  return false;
};

/**
 * Motes drift (their position is the tick's), reform, relight their
 * fields, sting you and fracture clean echoes they touch. Runs once a tick
 * before the rift fields; a boss freeze keeps them from corrupting.
 */
export const stepMotes = (
  state: SimulationState,
  fracture: (ghostIndex: number, strain: RiftStrain) => void,
  clonesFrozen: boolean
): void => {
  const cor = state.corruption;
  if (!cor) return;
  const ms = cor.motes;
  for (const def of state.level.riftFields ?? []) {
    if (ms.suppressedUntil[def.id] === state.tick && state.tick > 0) {
      state.events.push(`rift-node-relit:${def.id}`);
    }
  }
  const at = state.tick + 1;
  const p = state.player;
  for (const def of state.level.motes ?? []) {
    if (ms.dispersedUntil[def.id] === state.tick && state.tick > 0) {
      state.events.push(`mote-reformed:${def.id}`);
    }
    if (moteDispersed(state, def)) {
      ms.stinging[def.id] = false;
      continue;
    }
    const c = motePosition(def, at);
    const r = moteRadius(def);
    const inRunner =
      p.alive && circleHitsBox(c.x, c.y, r, p.x, p.y, ACTOR_W, ACTOR_H);
    if (inRunner && !ms.stinging[def.id]) {
      state.events.push(`mote-sting:${def.id}`);
    }
    ms.stinging[def.id] = inRunner;
    if (clonesFrozen) continue;
    state.ghosts.forEach((g, i) => {
      if (!g.alive || g.strain !== 'none') return;
      if (!circleHitsBox(c.x, c.y, r, g.x, g.y, ACTOR_W, ACTOR_H)) return;
      state.events.push(`mote-touch:${def.id}:${i}`);
      fracture(i, def.strain);
    });
  }
};
