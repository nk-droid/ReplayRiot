import type { LevelDef, PlatformDef } from './levels';
import { MITE_HEIGHT, MITE_WIDTH } from './mites';
import type { ActorState, CrateState, SimulationState } from './simulation';
import { levelSkates, skateKnock } from './skating';

/**
 * Ice (stage 111, Frozen Spire; `plans/mechanics/engine_dependencies.md`
 * "Ice", `environment_objects.md` ice floor / ice block, `ICE_API.md`).
 *
 * - **Ice floors** (`PlatformDef.surface: 'ice'`): an actor standing on one
 *   is in *ice mode* (`ActorState.iceVx`). Its horizontal speed moves toward
 *   what its input asks by at most 5 px/s a tick (300 px/s²): 0.78 s to full
 *   speed, a ≈ 90 px slide from full speed, 1.6 s to reverse. Ice mode keeps
 *   through jumps and falls (air control at the same rate) and ends when it
 *   lands on anything that isn't ice. A wall stops it dead. Every actor
 *   (you, echoes, ferals) runs the same rule, so recording matches replay.
 * - **Crates and ice blocks on ice** (`CrateState.slideVx`) keep their speed
 *   until something stops them: a push sends them at the pusher's speed, a
 *   chain tug at the reel's. A loose block stops the tick it reaches stone.
 * - **Curling:** a sliding block that meets another stops dead, and the
 *   struck block slides on with its speed (equal masses swap speeds).
 * - **Ice blocks** (`LevelDef.iceBlocks`) are Light 40 × 40 crates; a Heavy
 *   Arrow shatters them (`heavyArrow.ts`). **Cracked ice walls**
 *   (`LevelDef.iceWalls`) are solid until a Heavy Arrow breaks them.
 * - **Arrow shrines** (`LevelDef.arrowShrines`) fill whoever touches them
 *   with their arrows, once per actor per attempt.
 * - **Knockback** (`heavyKnock`): a Heavy Arrow throws Light and Medium
 *   enemies 80 px; on ice they slide on until something stops them.
 *
 * Pure state, stepped once a tick with + − × ÷ only, so the server replays
 * it exactly.
 */

const DT = 1 / 60;
const ACTOR_W = 28;
const ACTOR_H = 38;
/** Ice acceleration, px/s² (5 px/s a tick). */
export const ICE_ACCEL = 300;
/** How much an actor's speed changes on ice each tick, px/s. */
export const ICE_ACCEL_TICK = ICE_ACCEL * DT;
/** Ice blocks are 40 × 40. */
export const ICE_BLOCK_SIZE = 40;
/** A Heavy Arrow knocks Light and Medium bodies this far (off ice). */
export const KNOCK_PX = 80;
/** ...at this speed (on ice they keep it until something stops them). */
export const KNOCK_SPEED = 360;
/** Ticks a knocked actor is thrown (80 px at 360 px/s). */
export const KNOCK_TICKS = Math.ceil(KNOCK_PX / (KNOCK_SPEED * DT));
/** An altar reaches this far either side of its centre. */
export const SHRINE_HALF = 20;
/** A move bigger than this in one tick is a teleport, not a tug. */
const TUG_MAX = 20;
const EPS = 0.01;

/** A block of ice: a Light 40 × 40 crate (x, y top-left). */
export type IceBlockDef = {
  id: string;
  x: number;
  y: number;
  /** The chamber's gold fragment is frozen inside (give it `insideCrateId`). */
  contains?: 'goldFragment';
  /**
   * A bullseye (`targets` id) frozen inside (stage 138): it can't be lit
   * while the block stands, and the block is frozen in place (Fixed).
   */
  encases?: string;
  /**
   * daily-071: rime-glazed. A chain hook skids off it like crystal (a bind's
   * second hook too), so it moves only when something pushes it.
   */
  glazed?: boolean;
};

/** daily-071: whether this crate is a glazed ice block (hooks skid off). */
export const isGlazedIceBlock = (level: LevelDef, id: string): boolean =>
  (level.iceBlocks ?? []).some((b) => b.id === id && b.glazed === true);

/** A cracked ice wall: solid until a Heavy Arrow breaks it. */
export type IceWallDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** An altar: x is its centre, y the floor it stands on. */
export type ArrowShrineDef = {
  id: string;
  x: number;
  y: number;
  grants: { heavy?: number };
};

/** A body thrown by a Heavy Arrow, sliding until it stops. */
export type IceKnock = {
  kind: 'mite' | 'sentinel' | 'crate';
  id: string;
  /** px/s, signed. */
  vx: number;
  /** px left to travel off ice (on ice it doesn't run down). */
  left: number;
};

export type IceState = {
  /** Cracked ice walls a Heavy Arrow has broken. */
  wallsBroken: Record<string, boolean>;
  /** `<shrineId>:<owner>` for every actor an altar has filled. */
  shrineTaken: Record<string, boolean>;
  knocks: IceKnock[];
  /** Each crate's x after the last `stepIce` (outside moves become speed). */
  lastX: Record<string, number>;
};

/** An ice floor of `width` with its top at `y` (a stone block, iced). */
export const iceFloor = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 120
): PlatformDef => ({ id, x, y, width, height, style: 'stone', surface: 'ice' });

export const isIceSurface = (p: PlatformDef | undefined): boolean =>
  p?.surface === 'ice';

export const isIceBlock = (level: LevelDef, id: string): boolean =>
  (level.iceBlocks ?? []).some((b) => b.id === id);

/** Whether a chamber hands out Heavy Arrows (spawned with, or at an altar). */
export const levelUsesHeavy = (level: LevelDef): boolean =>
  (level.quiver?.heavy ?? 0) > 0 ||
  (level.arrowShrines ?? []).some((s) => (s.grants.heavy ?? 0) > 0);

/** Whether a chamber has anything icy (or Heavy Arrows) at all. */
export const levelUsesIce = (level: LevelDef): boolean =>
  level.platforms.some((p) => p.surface === 'ice') ||
  (level.iceBlocks?.length ?? 0) > 0 ||
  (level.iceWalls?.length ?? 0) > 0 ||
  levelUsesHeavy(level);

export const createIceState = (level: LevelDef): IceState | null =>
  levelUsesIce(level)
    ? { wallsBroken: {}, shrineTaken: {}, knocks: [], lastX: {} }
    : null;

/** The chamber's ice blocks as crates (pushed after its crates and bombs). */
export const iceBlockCrates = (level: LevelDef): CrateState[] =>
  (level.iceBlocks ?? []).map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vy: 0,
    size: ICE_BLOCK_SIZE,
    // A block with a bullseye frozen in it is frozen in place too.
    ...(b.encases ? { hung: true } : {}),
  }));

/**
 * Whether a bullseye is frozen inside an ice block that still stands
 * (`IceBlockDef.encases`): arrows and bolts meet the ice, not the target.
 */
export const targetEncased = (
  state: SimulationState,
  targetId: string
): boolean =>
  (state.level.iceBlocks ?? []).some(
    (b) => b.encases === targetId && state.crates.some((c) => c.id === b.id)
  );

/** Cracked ice walls still standing, as stone to everything. */
export const iceWallPlatforms = (state: SimulationState): PlatformDef[] =>
  (state.level.iceWalls ?? [])
    .filter((w) => !state.ice?.wallsBroken[w.id])
    .map((w) => ({
      id: `ice-wall:${w.id}`,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height,
      style: 'stone',
    }));

// ---------------------------------------------------------------------------
// Actors
// ---------------------------------------------------------------------------

/** Whether an actor is in ice mode (on ice, or airborne off it). */
export const actorOnIce = (a: Pick<ActorState, 'iceVx'>): boolean =>
  a.iceVx !== undefined;

/** One tick of ice: `v` moves toward `target` by at most 5 px/s. */
export const iceStep = (v: number, target: number): number =>
  v < target
    ? Math.min(target, v + ICE_ACCEL_TICK)
    : Math.max(target, v - ICE_ACCEL_TICK);

/** Ticks a release takes to stop from speed v on ice. */
export const iceStopTicks = (v: number): number =>
  Math.ceil(Math.abs(v) / ICE_ACCEL_TICK - EPS);

/** How far (px) a release from speed v slides on ice before it stops. */
export const iceStopDistance = (v: number): number => {
  let s = Math.abs(v);
  let d = 0;
  while (s > EPS) {
    s = Math.max(0, s - ICE_ACCEL_TICK);
    d += s * DT;
  }
  return d;
};

/**
 * Ice mode's speed this tick (`stepActorPhysics`, right after the input
 * sets `vx`): what the input asks for, reached 5 px/s a tick.
 */
export const iceActorVx = (actor: ActorState, wanted: number): number =>
  actor.iceVx === undefined ? wanted : iceStep(actor.iceVx, wanted);

/**
 * After the horizontal move: ice mode keeps the speed it used (a knock or
 * a swing launch included), and a wall, the world's edge or a crate that
 * wouldn't move stops it dead.
 */
export const iceAfterMove = (actor: ActorState, nextX: number): void => {
  if (actor.iceVx === undefined) return;
  const blocked =
    (actor.vx > 0 && actor.x < nextX - EPS) ||
    (actor.vx < 0 && actor.x > nextX + EPS);
  actor.iceVx = blocked ? 0 : actor.vx;
};

/**
 * After landing: standing on an ice floor starts (or keeps) ice mode with
 * the speed you have; standing on anything else ends it, and so does
 * swimming. In the air it keeps.
 */
export const iceAfterLanding = (
  actor: ActorState,
  platforms: readonly PlatformDef[],
  swimming: boolean
): void => {
  if (swimming) {
    if (actor.iceVx !== undefined) delete actor.iceVx;
    return;
  }
  if (!actor.onGround) return;
  // On ice only if every floor under your feet is ice (not a crate, a head
  // or a mover): straddling an ice edge onto stone, you're on stone.
  let ice = false;
  let other = actor.groundId === '';
  const feet = actor.y + ACTOR_H;
  for (const p of platforms) {
    if (actor.x + ACTOR_W <= p.x + 2 || actor.x >= p.x + p.width - 2) continue;
    if (Math.abs(p.y - feet) > 0.5) continue;
    if (isIceSurface(p)) ice = true;
    else other = true;
  }
  if (ice && !other) actor.iceVx ??= actor.vx;
  else if (actor.iceVx !== undefined) delete actor.iceVx;
};

// ---------------------------------------------------------------------------
// Crates on ice
// ---------------------------------------------------------------------------

/** A crate that a sliding crate can pass its speed to. */
const freeOnIce = (c: CrateState): boolean =>
  c.slideVx !== undefined && !c.hung && !c.heavy;

const overlapsY = (
  c: { y: number; size: number },
  top: number,
  height: number
): boolean => top < c.y + c.size - 0.5 && top + height > c.y + 0.5;

export const setSlide = (crate: CrateState, vx: number): void => {
  crate.slideVx = vx;
};

export const stopSlide = (crate: CrateState): void => {
  if (crate.slideVx !== undefined) crate.slideVx = 0;
};

/** A sliding crate meets `struck`: it passes its speed on, or stops dead. */
const curl = (
  mover: CrateState,
  struck: CrateState,
  events: string[] | null
): void => {
  if (freeOnIce(struck)) {
    const v = mover.slideVx ?? 0;
    mover.slideVx = struck.slideVx ?? 0;
    struck.slideVx = v;
    if (events) events.push(`ice-curl:${mover.id}:${struck.id}`);
    else struck.curledBy = mover.id;
  } else {
    mover.slideVx = 0;
  }
};

/**
 * A body pushing a crate that rests on ice (`stepActorPhysics`, after the
 * push placed it): it takes the pusher's speed, and if the push drove it
 * into another crate it stops dead at that crate's face and the struck
 * crate takes the speed (curling).
 */
export const iceShove = (
  crate: CrateState,
  crates: readonly CrateState[],
  vx: number
): void => {
  if (crate.slideVx === undefined || vx === 0) return;
  const v = crate.slideVx;
  if (v * vx <= 0 || Math.abs(vx) > Math.abs(v)) crate.slideVx = vx;
  for (const other of crates) {
    if (other === crate || !overlapsY(crate, other.y, other.size)) continue;
    if (vx > 0) {
      if (other.x < crate.x || other.x >= crate.x + crate.size) continue;
      crate.x = other.x - crate.size;
    } else {
      const face = other.x + other.size;
      if (face > crate.x + crate.size || face <= crate.x) continue;
      crate.x = face;
    }
    curl(crate, other, null);
    return;
  }
};

/** Whether a crate rests only on ice floors (null: on nothing, in the air). */
const crateSupport = (
  state: SimulationState,
  crate: CrateState,
  platforms: readonly PlatformDef[]
): 'ice' | 'other' | null => {
  const bottom = crate.y + crate.size;
  let ice = false;
  for (const p of platforms) {
    if (crate.x + crate.size <= p.x || crate.x >= p.x + p.width) continue;
    if (Math.abs(bottom - p.y) > 0.5) continue;
    if (!isIceSurface(p)) return 'other';
    ice = true;
  }
  for (const c of state.crates) {
    if (c === crate || crate.x + crate.size <= c.x || crate.x >= c.x + c.size) {
      continue;
    }
    if (Math.abs(bottom - c.y) <= 0.5) return 'other';
  }
  return ice ? 'ice' : null;
};

/** Whether a crate rests on ice (and so slides). */
export const crateOnIce = (
  state: SimulationState,
  crate: CrateState,
  platforms: readonly PlatformDef[]
): boolean => crateSupport(state, crate, platforms) === 'ice';

type Box = { x: number; y: number; w: number; h: number };

/** Bodies that stop a sliding crate: live actors, statues, mites. */
const bodyBoxes = (state: SimulationState): Box[] => {
  const out: Box[] = [];
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    out.push({ x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H });
  }
  for (const m of state.mites) {
    out.push({
      x: m.x - MITE_WIDTH / 2,
      y: m.y - MITE_HEIGHT,
      w: MITE_WIDTH,
      h: MITE_HEIGHT,
    });
  }
  return out;
};

/** Whether a chain is reeling this crate (it drives it, not the ice). */
const chainDrives = (state: SimulationState, crate: CrateState): boolean =>
  (state.chain?.chains ?? []).some(
    (c) => c.target?.kind === 'crate' && c.target.id === crate.id && c.reeling
  );

/** Moves one sliding crate a tick, stopping or curling at what it meets. */
const slideOne = (
  state: SimulationState,
  crate: CrateState,
  walls: readonly PlatformDef[],
  bodies: readonly Box[]
): void => {
  const v = crate.slideVx ?? 0;
  if (v === 0) return;
  const size = crate.size;
  const worldW = Math.max(960, state.level.width ?? 960);
  let to = crate.x + v * DT;
  let hit: CrateState | 'wall' | null = null;
  const lo = 40;
  const hi = worldW - 60 - size;
  if (v > 0 && to > hi) {
    to = Math.max(crate.x, hi);
    hit = 'wall';
  } else if (v < 0 && to < lo) {
    to = Math.min(crate.x, lo);
    hit = 'wall';
  }
  const meet = (x: number, w: number, what: CrateState | 'wall'): void => {
    if (v > 0) {
      if (x >= crate.x + size - EPS && x < to + size) {
        to = x - size;
        hit = what;
      }
    } else {
      const face = x + w;
      if (face <= crate.x + EPS && face > to) {
        to = face;
        hit = what;
      }
    }
  };
  for (const p of walls) {
    if (p.style === 'ledge' || !overlapsY(crate, p.y, p.height)) continue;
    meet(p.x, p.width, 'wall');
  }
  for (const b of bodies) {
    if (overlapsY(crate, b.y, b.h)) meet(b.x, b.w, 'wall');
  }
  for (const c of state.crates) {
    if (c !== crate && overlapsY(crate, c.y, c.size)) meet(c.x, c.size, c);
  }
  const moved = Math.abs(to - crate.x) > EPS;
  crate.x = to;
  if (hit === 'wall') {
    crate.slideVx = 0;
    if (moved) state.events.push(`ice-stop:${crate.id}`);
  } else if (hit) {
    curl(crate, hit, state.events);
  }
};

/**
 * Ice's turn (after crate gravity, before plates): altars fill quivers,
 * outside moves set crates sliding (or brake them), crates on ice slide
 * and curl in x order, and knocked bodies slide.
 */
export const stepIce = (
  state: SimulationState,
  platforms: readonly PlatformDef[]
): void => {
  const ice = state.ice;
  if (!ice) return;
  stepShrines(state, ice);
  // A push that curled (`iceShove`) is announced here.
  for (const c of state.crates) {
    if (c.curledBy === undefined) continue;
    state.events.push(`ice-curl:${c.curledBy}:${c.id}`);
    delete c.curledBy;
  }
  const upfall = Boolean(state.bellringer?.upfall);
  for (const crate of state.crates) {
    if (crate.hung || crate.afloat || upfall) {
      if (crate.slideVx !== undefined) delete crate.slideVx;
      continue;
    }
    // A tug (a reel, a belt, a magnet) last tick: speed in its direction;
    // a pull against the slide (a taut chain, a bind) is a brake.
    const last = ice.lastX[crate.id];
    const prev = crate.prevX ?? crate.x;
    if (crate.slideVx !== undefined && last !== undefined) {
      const ext = prev - last;
      if (Math.abs(ext) > EPS && Math.abs(ext) <= TUG_MAX) {
        const v = ext / DT;
        const s = crate.slideVx;
        if (s * v < 0) crate.slideVx = 0;
        else if (Math.abs(v) > Math.abs(s)) crate.slideVx = v;
      }
    }
    const support = crateSupport(state, crate, platforms);
    if (support === 'ice') crate.slideVx ??= 0;
    else if (support === 'other' && crate.slideVx !== undefined) {
      if (crate.slideVx !== 0) state.events.push(`ice-stop:${crate.id}`);
      delete crate.slideVx;
    }
  }
  // East-movers first (the eastmost first), then west-movers (westmost
  // first): a leader moves before the crate behind it.
  const moving = state.crates.filter(
    (c) => (c.slideVx ?? 0) !== 0 && !chainDrives(state, c)
  );
  const east = moving
    .filter((c) => (c.slideVx ?? 0) > 0)
    .sort((a, b) => b.x - a.x);
  const west = moving
    .filter((c) => (c.slideVx ?? 0) < 0)
    .sort((a, b) => a.x - b.x);
  if (east.length + west.length > 0) {
    const bodies = bodyBoxes(state);
    for (const c of [...east, ...west]) slideOne(state, c, platforms, bodies);
  }
  stepKnocks(state, ice, platforms);
  for (const c of state.crates) ice.lastX[c.id] = c.x;
};

/**
 * A boulder (or anything else) strikes an ice block with speed vx: the
 * block takes it if it's free to slide. Returns whether it did.
 */
export const strikeIceBlock = (
  state: SimulationState,
  crateId: string,
  vx: number
): boolean => {
  const c = state.crates.find((k) => k.id === crateId);
  if (!c || !freeOnIce(c)) return false;
  c.slideVx = vx;
  state.events.push(`ice-shove:${c.id}:${Math.round(vx)}`);
  return true;
};

// ---------------------------------------------------------------------------
// Altars
// ---------------------------------------------------------------------------

/** Whether a body (top-left x, y, 28 × 38) touches an altar. */
export const touchesShrine = (
  def: ArrowShrineDef,
  a: Pick<ActorState, 'x' | 'y'>
): boolean => {
  const feet = a.y + ACTOR_H;
  return (
    a.x + ACTOR_W > def.x - SHRINE_HALF &&
    a.x < def.x + SHRINE_HALF &&
    feet <= def.y + 1 &&
    feet >= def.y - 60
  );
};

const stepShrines = (state: SimulationState, ice: IceState): void => {
  const defs = state.level.arrowShrines ?? [];
  if (defs.length === 0) return;
  for (const def of defs) {
    for (const a of [state.player, ...state.ghosts]) {
      if (!a.alive || !a.bow || !touchesShrine(def, a)) continue;
      const owner = a.isGhost ? a.ghostIndex : -1;
      const key = `${def.id}:${owner}`;
      if (ice.shrineTaken[key]) continue;
      ice.shrineTaken[key] = true;
      const heavy = def.grants.heavy ?? 0;
      if (heavy > a.bow.heavy) a.bow.heavy = heavy;
      state.events.push(`shrine-granted:${def.id}:${owner}`);
    }
  }
};

/** Whether this actor has taken this altar's arrows this attempt. */
export const shrineTaken = (
  state: SimulationState,
  shrineId: string,
  owner: number
): boolean => Boolean(state.ice?.shrineTaken[`${shrineId}:${owner}`]);

// ---------------------------------------------------------------------------
// Knockback
// ---------------------------------------------------------------------------

/** Whether the floor under (x, footY) is ice. */
const iceUnder = (
  platforms: readonly PlatformDef[],
  x: number,
  footY: number
): boolean =>
  platforms.some(
    (p) =>
      isIceSurface(p) &&
      x >= p.x &&
      x <= p.x + p.width &&
      Math.abs(p.y - footY) <= 2
  );

/**
 * A Heavy Arrow throws a body `dir` (1 east, -1 west): 80 px at 360 px/s,
 * and on ice it slides on until something stops it. A feral or corrupted
 * echo is thrown by its own physics (`knockTicks`); ice mode then keeps it
 * sliding.
 */
export const heavyKnock = (
  state: SimulationState,
  kind: IceKnock['kind'] | 'actor',
  id: string,
  dir: 1 | -1,
  actor?: ActorState
): void => {
  if (kind === 'actor') {
    if (!actor) return;
    actor.knockTicks = KNOCK_TICKS;
    actor.knockVx = dir * KNOCK_SPEED;
    state.events.push(`heavy-knock:actor:${id}`);
    return;
  }
  const ice = (state.ice ??= {
    wallsBroken: {},
    shrineTaken: {},
    knocks: [],
    lastX: {},
  });
  ice.knocks = ice.knocks.filter((k) => !(k.kind === kind && k.id === id));
  ice.knocks.push({ kind, id, vx: dir * KNOCK_SPEED, left: KNOCK_PX });
  state.events.push(`heavy-knock:${kind}:${id}`);
};

const stepKnocks = (
  state: SimulationState,
  ice: IceState,
  platforms: readonly PlatformDef[]
): void => {
  if (ice.knocks.length === 0) return;
  const walls = platforms.filter((p) => p.style !== 'ledge');
  const blocked = (b: Box): boolean =>
    walls.some(
      (p) =>
        b.x < p.x + p.width &&
        b.x + b.w > p.x &&
        b.y < p.y + p.height - 0.5 &&
        b.y + b.h > p.y + 0.5
    );
  ice.knocks = ice.knocks.filter((k) => {
    const step = k.vx * DT;
    if (k.kind === 'mite') {
      const m = state.mites.find((x) => x.id === k.id);
      if (!m) return false;
      // Thrown off its floor: it flies on and falls (`stepMites`).
      if (m.mode === 'air' || (m.mode === 'stunned' && m.vy !== 0)) {
        m.airVx = k.vx;
        return false;
      }
      const onIce = iceUnder(platforms, m.x, m.y);
      const move = onIce
        ? step
        : Math.sign(step) * Math.min(k.left, Math.abs(step));
      const box = {
        x: m.x + move - MITE_WIDTH / 2,
        y: m.y - MITE_HEIGHT,
        w: MITE_WIDTH,
        h: MITE_HEIGHT,
      };
      const crate = state.crates.some(
        (c) =>
          box.x < c.x + c.size &&
          box.x + box.w > c.x &&
          box.y < c.y + c.size &&
          box.y + box.h > c.y
      );
      if (blocked(box) || crate) return false;
      m.x += move;
      if (!onIce) k.left -= Math.abs(move);
      return k.left > EPS;
    }
    if (k.kind === 'sentinel') {
      const s = state.sentinels.find((x) => x.id === k.id);
      if (!s) return false;
      // daily-076: in a skating chamber it isn't held to its band.
      if (levelSkates(state.level)) return skateKnock(state, s, k, platforms);
      const onIce = platforms.some(
        (p) =>
          isIceSurface(p) &&
          s.x >= p.x &&
          s.x <= p.x + p.width &&
          p.y >= s.y &&
          p.y <= s.y + s.radius + 8
      );
      const move = onIce
        ? step
        : Math.sign(step) * Math.min(k.left, Math.abs(step));
      const nx = Math.max(s.minX, Math.min(s.maxX, s.x + move));
      const moved = nx - s.x;
      s.x = nx;
      if (!onIce) k.left -= Math.abs(moved);
      return Math.abs(moved) >= Math.abs(move) - EPS && k.left > EPS;
    }
    // A wooden crate off ice: shoved 80 px (on ice it simply slides).
    const c = state.crates.find((x) => x.id === k.id);
    if (!c || c.hung) return false;
    if (c.slideVx !== undefined) {
      c.slideVx = k.vx;
      return false;
    }
    const move = Math.sign(step) * Math.min(k.left, Math.abs(step));
    const box = { x: c.x + move, y: c.y, w: c.size, h: c.size };
    if (blocked(box)) return false;
    c.x += move;
    k.left -= Math.abs(move);
    return k.left > EPS;
  });
};
