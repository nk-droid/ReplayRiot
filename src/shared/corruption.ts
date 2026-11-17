import type { LampDef, LevelDef, PlatformDef, Point } from './levels';
import { turnCos, turnSin } from './fields';
import { createMoteState, nodeSuppressed, type MoteState } from './motes';
import type { ActorState, SimulationState, Strain } from './simulation';

/**
 * Corruption from stage 59 (`plans/mechanics/corrupted_clones.md` §3.1, §4,
 * §5): rift fields that fracture an echo after a second of exposure, rift
 * nodes a crate smothers, stalled echoes as world geometry, the rift-field
 * vault lock and plate-switched clarity lamps. Strains, fracturing and
 * purification (resume-late) live in `simulation.ts`; this module adds the
 * rules on top through small hooks.
 *
 * The runner is immune (the present can't contradict itself): only echoes
 * build exposure. Every rule reads positions only, so the server replays it
 * exactly.
 */

/** Consecutive ticks an echo's centre must spend in a live field to fracture. */
export const RIFT_EXPOSURE_TICKS = 60;

/** The actor box (`simulation.ts` ACTOR_WIDTH / ACTOR_HEIGHT). */
const ACTOR_W = 28;
const ACTOR_H = 38;

export type RiftStrain = Exclude<Strain, 'none'>;

/**
 * A rift field: a box of static. An echo whose centre point stays inside it
 * for 60 consecutive ticks fractures into its strain (a ring around the echo
 * fills as it goes; leaving empties it). The field is dead while its node is
 * covered by a resting crate, a statue or a stalled echo.
 * Drifting fields are `LevelDef.rifts` (wakes on a rail), not these.
 */
export type RiftZoneDef = {
  id: string;
  rect: { x: number; y: number; w: number; h: number };
  strain: RiftStrain;
  /** `static` is always on; `pulse` follows `pulse` like a pulsing laser. */
  mode: 'static' | 'pulse';
  pulse?: { onTicks: number; offTicks: number; offsetTicks?: number };
  /** The emitter crystal. Anything covering this point smothers the field. */
  nodeAt: Point;
  /** False: the node sits behind a grille and nothing can cover it. */
  nodeCoverable?: boolean;
  /**
   * Arrows pass the node. Unshielded, an arrow on it darkens the field 4 s
   * (`motes.ts`). Default: shielded only behind a grille (not coverable).
   */
  nodeShielded?: boolean;
};

export type CorruptionState = {
  /** Consecutive ticks each clone's centre has been inside a live field. */
  exposure: number[];
  /** The field each clone's ring is filling in ('' when none). */
  exposureField: string[];
  /**
   * The runner's would-be ring: what an echo of this run would feel. A
   * preview for the client only (you are immune); no rule reads it.
   */
  runnerExposure: number;
  /** Fields whose node is covered this tick. */
  smothered: Record<string, boolean>;
  /** Rift motes and arrow-darkened nodes (`motes.ts`). */
  motes: MoteState;
};

export const createCorruptionState = (
  level: LevelDef,
  ghostCount: number
): CorruptionState | null => {
  // Stage 62: the Hollow Twin's puddles are rift fields too (`hollowTwin.ts`).
  if (
    !level.riftFields?.length &&
    !level.motes?.length &&
    !level.hollowTwin?.length
  ) {
    return null;
  }
  const smothered: Record<string, boolean> = {};
  for (const f of level.riftFields ?? []) smothered[f.id] = false;
  return {
    exposure: Array.from({ length: ghostCount }, () => 0),
    exposureField: Array.from({ length: ghostCount }, () => ''),
    runnerExposure: 0,
    smothered,
    motes: createMoteState(level),
  };
};

/** Whether a pulsing field is in the "on" part of its cycle (static: always). */
export const riftPulseOn = (def: RiftZoneDef, tick: number): boolean => {
  if (def.mode !== 'pulse' || !def.pulse) return true;
  const period = Math.max(1, def.pulse.onTicks + def.pulse.offTicks);
  return (tick + (def.pulse.offsetTicks ?? 0)) % period < def.pulse.onTicks;
};

/**
 * Whether a field fractures echoes this tick: on, its node uncovered and
 * not darkened by an arrow.
 */
export const riftFieldLive = (
  state: SimulationState,
  def: RiftZoneDef
): boolean =>
  riftPulseOn(def, state.tick) &&
  !state.corruption?.smothered[def.id] &&
  !nodeSuppressed(state, def);

const inRect = (def: RiftZoneDef, x: number, y: number): boolean =>
  x >= def.rect.x &&
  x <= def.rect.x + def.rect.w &&
  y >= def.rect.y &&
  y <= def.rect.y + def.rect.h;

/** The live field whose box holds this point, if any (first listed wins). */
export const liveFieldAt = (
  state: SimulationState,
  x: number,
  y: number
): RiftZoneDef | null =>
  [
    ...(state.level.riftFields ?? []),
    // Stage 62: the Hollow Twin's puddles (`hollowTwin.ts`).
    ...(state.hollowTwin?.puddles ?? []),
  ].find((f) => riftFieldLive(state, f) && inRect(f, x, y)) ?? null;

const centreField = (
  state: SimulationState,
  a: ActorState
): RiftZoneDef | null =>
  liveFieldAt(state, a.x + ACTOR_W / 2, a.y + ACTOR_H / 2);

/**
 * Whether something covers a field's node: a crate (hanging ones don't
 * count), a statue or a stalled echo whose box holds the node point.
 */
export const nodeCovered = (
  state: SimulationState,
  def: RiftZoneDef
): boolean => {
  if (def.nodeCoverable === false) return false;
  const { x, y } = def.nodeAt;
  const holds = (bx: number, by: number, bw: number, bh: number): boolean =>
    x >= bx && x <= bx + bw && y >= by && y <= by + bh;
  if (state.crates.some((c) => !c.hung && holds(c.x, c.y, c.size, c.size))) {
    return true;
  }
  return state.ghosts.some(
    (g) =>
      (g.fate === 'petrified' || (g.alive && g.strain === 'stall')) &&
      holds(g.x, g.y, ACTOR_W, ACTOR_H)
  );
};

/**
 * Smothers fields whose nodes are covered, then fills each clean echo's
 * exposure ring; a full ring fractures it with the field's strain. Rings
 * hold still while a boss freezes the clones, and corrupted echoes ignore
 * fields until purified (purification starts a fresh ring).
 */
export const stepRiftFields = (
  state: SimulationState,
  fracture: (ghostIndex: number, strain: RiftStrain) => void,
  clonesFrozen: boolean
): void => {
  const cor = state.corruption;
  if (!cor) return;
  for (const def of state.level.riftFields ?? []) {
    const covered = nodeCovered(state, def);
    if (covered !== Boolean(cor.smothered[def.id])) {
      state.events.push(
        `${covered ? 'rift-node-smothered' : 'rift-node-bare'}:${def.id}`
      );
    }
    cor.smothered[def.id] = covered;
  }
  state.ghosts.forEach((g, i) => {
    if (!g.alive || g.strain !== 'none') {
      cor.exposure[i] = 0;
      cor.exposureField[i] = '';
      return;
    }
    if (clonesFrozen) return;
    const field = centreField(state, g);
    if (!field) {
      cor.exposure[i] = 0;
      cor.exposureField[i] = '';
      return;
    }
    cor.exposure[i] = (cor.exposure[i] ?? 0) + 1;
    cor.exposureField[i] = field.id;
    if ((cor.exposure[i] ?? 0) >= RIFT_EXPOSURE_TICKS) {
      cor.exposure[i] = 0;
      cor.exposureField[i] = '';
      state.events.push(`rift-fracture:${field.id}:${i}`);
      fracture(i, field.strain);
    }
  });
  const p = state.player;
  cor.runnerExposure =
    p.alive && centreField(state, p) ? cor.runnerExposure + 1 : 0;
};

/**
 * The Echo Vault's one exception: a mount whose centre is inside a live
 * rift field gives no vault (its rider can't jump off it in the air).
 */
export const mountInRift = (
  state: SimulationState,
  body: ActorState
): boolean => Boolean(state.corruption) && centreField(state, body) !== null;

/**
 * A stalled echo is immovable world geometry: stone you stand on, bump
 * into and push crates against (a stall in a 40 px crawl plugs it).
 */
export const stallPlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  state.ghosts.forEach((g, i) => {
    if (!g.alive || g.strain !== 'stall') return;
    out.push({
      id: `stall-${i}`,
      x: g.x,
      y: g.y,
      width: ACTOR_W,
      height: ACTOR_H,
      style: 'stone',
    });
  });
  return out;
};

/**
 * A clarity lamp shining straight down from (x, y): its cone is
 * `halfWidthAtFloor` wide either side where it meets `floorY`. Lit always,
 * or only while `switchId` is on (`offWhileHeld` inverts that).
 */
export const coneLamp = (def: {
  id: string;
  x: number;
  y: number;
  halfWidthAtFloor: number;
  floorY: number;
  switchId?: string;
  offWhileHeld?: boolean;
}): LampDef => {
  const depth = Math.max(1, def.floorY - def.y);
  return {
    id: def.id,
    x: def.x,
    y: def.y,
    length: Math.ceil(
      Math.sqrt(depth * depth + def.halfWidthAtFloor * def.halfWidthAtFloor)
    ),
    halfWidthRatio: def.halfWidthAtFloor / depth,
    aimY: def.floorY,
    ...(def.switchId ? { switchId: def.switchId } : {}),
    ...(def.offWhileHeld ? { offWhileHeld: true } : {}),
  };
};

/**
 * A sweeping clarity lamp, angle form (stage 86's Keeper's Eye): a cone
 * `cone.lengthPx` long and `cone.halfAngleDeg` either side of its axis,
 * turning about (x, y) from `sweep.fromDeg` to `sweep.toDeg` and back as a
 * triangle wave over `sweep.periodTicks` (0° = right, 90° = straight down;
 * at tick 0 it points at `fromDeg`). The same purify rule as every lamp:
 * 30 consecutive ticks inside a lit cone. Angles go through `turnSin` /
 * `turnCos`, so every engine computes the same cone.
 */
export const sweepLamp = (def: {
  id: string;
  x: number;
  y: number;
  cone: { lengthPx: number; halfAngleDeg: number };
  sweep: { fromDeg: number; toDeg: number; periodTicks: number };
  switchId?: string;
  offWhileHeld?: boolean;
}): LampDef => {
  const half = def.cone.halfAngleDeg / 360;
  return {
    id: def.id,
    x: def.x,
    y: def.y,
    length: def.cone.lengthPx,
    halfWidthRatio: turnSin(half) / turnCos(half),
    aimY: def.y + def.cone.lengthPx,
    arc: { ...def.sweep },
    cone: { ...def.cone },
    ...(def.switchId ? { switchId: def.switchId } : {}),
    ...(def.offWhileHeld ? { offWhileHeld: true } : {}),
  };
};

/** How far through a sweep a lamp is: 0 → 1 → 0 over the period. */
const sweepFrac = (periodTicks: number, tick: number): number => {
  const period = Math.max(2, periodTicks);
  const t = tick % period;
  const half = period / 2;
  return t < half ? t / half : (period - t) / half;
};

/** A lamp's cone axis angle this tick, in degrees (angle form only). */
export const lampAngleDeg = (lamp: LampDef, tick: number): number | null =>
  lamp.arc
    ? lamp.arc.fromDeg +
      (lamp.arc.toDeg - lamp.arc.fromDeg) *
        sweepFrac(lamp.arc.periodTicks, tick)
    : null;

/**
 * Where a lamp's cone points this tick: the axis runs from (x, y) through
 * this point. The floor-width form aims along `aimY` (sweeping between
 * `sweep.fromX` and `toX`); the angle form aims `length` px out at its
 * angle.
 */
export const lampAimPoint = (lamp: LampDef, tick: number): Point => {
  const deg = lampAngleDeg(lamp, tick);
  if (deg !== null) {
    return {
      x: lamp.x + turnCos(deg / 360) * lamp.length,
      y: lamp.y + turnSin(deg / 360) * lamp.length,
    };
  }
  if (!lamp.sweep) return { x: lamp.x, y: lamp.aimY };
  const frac = sweepFrac(lamp.sweep.periodTicks, tick);
  return {
    x: lamp.sweep.fromX + (lamp.sweep.toX - lamp.sweep.fromX) * frac,
    y: lamp.aimY,
  };
};

/**
 * A switched lamp's state: on while its plate, lever or bullseye circuit is
 * (or, `offWhileHeld`, isn't). Null for a lamp with no `switchId`.
 */
export const lampSwitchLit = (
  state: SimulationState,
  lamp: LampDef
): boolean | null => {
  if (lamp.switchId === undefined) return null;
  const on = Boolean(state.activeSwitches[lamp.switchId]);
  return lamp.offWhileHeld ? !on : on;
};

/** The waypoint `waitForClone`: a clone is (or isn't) corrupted with a strain. */
export const cloneStrainIs = (
  state: SimulationState,
  clone: number,
  strain: Strain | 'any'
): boolean => {
  const g = state.ghosts[clone];
  if (!g) return true;
  if (strain === 'any') return g.strain !== 'none';
  return g.strain === strain;
};

/**
 * Mirror (`corrupted_clones.md` §4.3, stage 67): a Mirror echo keeps
 * playing its recording with Left ↔ Right swapped (`ghostInputFor` in
 * `simulation.ts`; its recording clock keeps running). Its facing turns at
 * the fracture and back at purification, so FIRE and CHAIN go the mirrored
 * way even before it moves. Standing still changes nothing, so its later
 * path is the recorder's, reflected about where it fractured.
 */
export const turnMirrored = (ghost: ActorState): void => {
  ghost.facing = ghost.facing === 1 ? -1 : 1;
};
