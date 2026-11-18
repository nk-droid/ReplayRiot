import type { LevelDef, PlatformDef } from './levels';
import type { ShotState, SimulationState } from './simulation';

/**
 * Bloom platforms (`plans/mechanics/environment_objects.md` §3, stage 119).
 * A moonbloom breathes on its own clock: open, its petals are a flat solid
 * floor; for the last 30 ticks of its open time they tremble (a warning);
 * closed, the petals are gone and what's left is a 40 × 60 bud under where
 * they were. The bud stops arrows, bolts, turret sight and chain hooks, and
 * its tip is rounded: nothing stands on it, a body that drops onto it slides
 * off to the nearer side. An arrow on an open bloom snaps it shut: it stays
 * shut 2 s, then rejoins its own cycle. The arrow is caught and lost.
 *
 * Every rule is a pure function of the run's clock and state and treats you
 * and your echoes alike, so a recording replays exactly. See `BLOOM_API.md`
 * (scratchpad) for the contract.
 */

export type BloomDef = {
  id: string;
  /** The bloom's centre x. */
  x: number;
  /** The top of its open petals (the floor line you stand on). */
  y: number;
  /** Ticks per breath. */
  cycle: number;
  /** It opens at clock ≡ phase (mod cycle). Default 0. */
  phase?: number;
  /** Open this many ticks of each cycle (default cycle / 2); ≥ cycle: always open. */
  openTicks?: number;
  /** Petal width (default 120). */
  width?: number;
  /** Drawn hanging from a vine above (stages 121, 124). Same rules. */
  hanging?: boolean;
  /**
   * The clock is the segment's run clock. Every segment is a fresh run from
   * tick 0, so this is also the default.
   */
  phaseFrom?: 'segment';
};

export type BloomUnit = {
  /** Petals solid this tick. */
  open: boolean;
  /** Open, in its last 30 ticks before it closes on its own. */
  trembling: boolean;
  /** Ticks left shut after an arrow (0: following its cycle). */
  snapTicks: number;
  /** The tick it last opened or shut (-1: as it began). */
  changedAt: number;
};

export type BloomWorldState = Record<string, BloomUnit>;

export type BloomWait = {
  id: string;
  until: 'open' | 'closed' | 'trembling' | 'opens' | 'closes';
};

export const BLOOM_WIDTH = 120;
export const PETAL_THICKNESS = 12;
export const BUD_WIDTH = 40;
export const BUD_HEIGHT = 60;
export const BLOOM_TREMBLE_TICKS = 30;
export const BLOOM_SNAP_TICKS = 120;
/** How fast a body slides off a bud's tip (px a tick; a run is 3.9). */
export const BUD_SLIDE = 6;
/** How far into a bud's tip a body is still "on" it (px). */
const TIP_BAND = 16;
const ACTOR_W = 28;
const ACTOR_H = 38;

const PETAL_PREFIX = 'bloom-petals-';
const BUD_PREFIX = 'bloom-bud-';

type Box = { x: number; y: number; w: number; h: number };

export const bloomDefaults = (
  def: BloomDef
): { cycle: number; phase: number; openTicks: number; width: number } => {
  const cycle = Math.max(1, Math.floor(def.cycle));
  return {
    cycle,
    phase: Math.floor(def.phase ?? 0),
    openTicks: Math.floor(def.openTicks ?? cycle / 2),
    width: def.width ?? BLOOM_WIDTH,
  };
};

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Where a tick falls in the bloom's cycle (0: the tick it opens). */
export const bloomCycleClock = (def: BloomDef, tick: number): number => {
  const d = bloomDefaults(def);
  return mod(tick - d.phase, d.cycle);
};

/** Whether the bloom's own cycle has it open at a tick (snaps aside). */
export const bloomCycleOpen = (def: BloomDef, tick: number): boolean => {
  const d = bloomDefaults(def);
  return d.openTicks >= d.cycle || bloomCycleClock(def, tick) < d.openTicks;
};

/** Whether its cycle has it trembling (the last 30 open ticks) at a tick. */
export const bloomTrembles = (def: BloomDef, tick: number): boolean => {
  const d = bloomDefaults(def);
  if (d.openTicks >= d.cycle) return false;
  const c = bloomCycleClock(def, tick);
  return c < d.openTicks && c >= d.openTicks - BLOOM_TREMBLE_TICKS;
};

/**
 * Ticks from `tick` until its cycle is next open (or closed), 0 if it is
 * now; Infinity if it never will be.
 */
export const ticksUntilBloom = (
  def: BloomDef,
  tick: number,
  open: boolean
): number => {
  const d = bloomDefaults(def);
  if (d.openTicks >= d.cycle) return open ? 0 : Infinity;
  if (d.openTicks <= 0) return open ? Infinity : 0;
  const c = bloomCycleClock(def, tick);
  if (open) return c < d.openTicks ? 0 : d.cycle - c;
  return c >= d.openTicks ? 0 : d.openTicks - c;
};

/** The open petals: a 12 px slab, `width` wide, its top at `y`. */
export const bloomPetalBox = (def: BloomDef): Box => {
  const w = bloomDefaults(def).width;
  return { x: def.x - w / 2, y: def.y, w, h: PETAL_THICKNESS };
};

/** The head under the petals, and the bud it shuts into: 40 × 60. */
export const bloomBudBox = (def: BloomDef): Box => ({
  x: def.x - BUD_WIDTH / 2,
  y: def.y,
  w: BUD_WIDTH,
  h: BUD_HEIGHT,
});

export const isBloomPetal = (p: PlatformDef): boolean =>
  p.id.startsWith(PETAL_PREFIX);

export const isBloomBud = (p: PlatformDef): boolean =>
  p.id.startsWith(BUD_PREFIX);

export const createBloomState = (level: LevelDef): BloomWorldState | null => {
  const defs = level.blooms ?? [];
  if (defs.length === 0) return null;
  const units: BloomWorldState = {};
  for (const def of defs) {
    const open = bloomCycleOpen(def, 0);
    units[def.id] = {
      open,
      trembling: open && bloomTrembles(def, 0),
      snapTicks: 0,
      changedAt: -1,
    };
  }
  return units;
};

export const bloomOpen = (state: SimulationState, id: string): boolean =>
  Boolean(state.blooms?.[id]?.open);

/**
 * The bloom's turn, before the tick's platforms are gathered: a snapped
 * bloom counts its 2 s down; every other follows its cycle.
 */
export const stepBlooms = (state: SimulationState): void => {
  const units = state.blooms;
  if (!units) return;
  for (const def of state.level.blooms ?? []) {
    const u = units[def.id];
    if (!u) continue;
    let open: boolean;
    if (u.snapTicks > 0) {
      u.snapTicks -= 1;
      open = false;
    } else {
      open = bloomCycleOpen(def, state.tick);
    }
    const trembling = open && bloomTrembles(def, state.tick);
    if (open !== u.open) {
      u.open = open;
      u.changedAt = state.tick;
      state.events.push(`${open ? 'bloom-open' : 'bloom-close'}:${def.id}`);
    }
    if (trembling && !u.trembling) state.events.push(`bloom-tremble:${def.id}`);
    u.trembling = trembling;
  }
};

/** Open petals (solid slabs) and closed buds (round-topped walls). */
export const bloomPlatforms = (state: SimulationState): PlatformDef[] => {
  const units = state.blooms;
  if (!units) return [];
  const out: PlatformDef[] = [];
  for (const def of state.level.blooms ?? []) {
    const u = units[def.id];
    if (!u) continue;
    if (u.open) {
      const b = bloomPetalBox(def);
      out.push({
        id: `${PETAL_PREFIX}${def.id}`,
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        style: 'stone',
      });
    } else {
      const b = bloomBudBox(def);
      out.push({
        id: `${BUD_PREFIX}${def.id}`,
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        style: 'stone',
        rounded: true,
      });
    }
  }
  return out;
};

const inside = (x: number, y: number, b: Box): boolean =>
  x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;

/**
 * A bow arrow (any kind) at (x, y): on an open bloom's petals or head it
 * snaps the bloom shut for 2 s; in a closed bud it stops. Either way the
 * arrow is caught and lost.
 */
export const bloomShotHit = (
  state: SimulationState,
  _shot: ShotState,
  x: number,
  y: number
): boolean => {
  const units = state.blooms;
  if (!units) return false;
  for (const def of state.level.blooms ?? []) {
    const u = units[def.id];
    if (!u) continue;
    const head = inside(x, y, bloomBudBox(def));
    const where = `${Math.round(x)}:${Math.round(y)}`;
    if (u.open) {
      if (!head && !inside(x, y, bloomPetalBox(def))) continue;
      u.open = false;
      u.trembling = false;
      u.snapTicks = BLOOM_SNAP_TICKS;
      u.changedAt = state.tick;
      state.events.push(`bloom-snap:${def.id}:${where}`);
      return true;
    }
    if (head) {
      state.events.push(`bloom-catch:${def.id}:${where}`);
      return true;
    }
  }
  return false;
};

/**
 * Nothing rests on a bud's rounded tip. A body or crate whose bottom is in
 * the top 16 px of a bud (it dropped onto it, or stood on the petals when
 * they shut) slides 6 px a tick toward the nearer side (a tie goes east)
 * while it sinks, faster than a run, so nobody balances there. Deeper in, a
 * body is put out the nearer side by the wall push of its own physics step,
 * and a crate here, at once.
 * Echoes and you alike; stalled echoes and statues are stone and stay put.
 */
export const settleBlooms = (state: SimulationState): void => {
  const units = state.blooms;
  if (!units) return;
  for (const def of state.level.blooms ?? []) {
    if (units[def.id]?.open !== false) continue;
    const b = bloomBudBox(def);
    const slide = (x: number, w: number): number =>
      x + w / 2 < def.x
        ? Math.max(b.x - w, x - BUD_SLIDE)
        : Math.min(b.x + b.w, x + BUD_SLIDE);
    for (const a of [state.player, ...state.ghosts]) {
      if (!a.alive || a.strain === 'stall' || a.vy < 0) continue;
      const bottom = a.y + ACTOR_H;
      if (a.x + ACTOR_W <= b.x || a.x >= b.x + b.w) continue;
      if (bottom <= b.y || bottom > b.y + TIP_BAND) continue;
      a.onGround = false;
      a.x = slide(a.x, ACTOR_W);
    }
    for (const crate of state.crates) {
      if (crate.hung) continue;
      const bottom = crate.y + crate.size;
      if (crate.x + crate.size <= b.x || crate.x >= b.x + b.w) continue;
      if (bottom <= b.y || crate.y >= b.y + b.h) continue;
      if (bottom <= b.y + TIP_BAND && crate.vy >= 0) {
        crate.x = slide(crate.x, crate.size);
      } else {
        crate.x =
          crate.x + crate.size / 2 < def.x ? b.x - crate.size : b.x + b.w;
      }
    }
  }
};

/** The `waitForBloom` waypoint (the state of the last simulated tick). */
export const bloomWaitDone = (
  state: SimulationState,
  wait: BloomWait
): boolean => {
  const u = state.blooms?.[wait.id];
  if (!u) return true;
  const changedNow = u.changedAt === state.tick - 1;
  switch (wait.until) {
    case 'open':
      return u.open;
    case 'closed':
      return !u.open;
    case 'trembling':
      return u.trembling;
    case 'opens':
      return u.open && changedNow;
    case 'closes':
      return !u.open && changedNow;
  }
};
