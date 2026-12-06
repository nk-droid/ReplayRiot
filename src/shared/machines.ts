import type { LevelDef, PlatformDef } from './levels';
import type { ActorState, CrateState, SimulationState } from './simulation';
import { moverTopLeft } from './fields';
import { cutChainsIn } from './chain';
import { switchMoverDecks } from './switchMovers';

/**
 * Foundry machines (`plans/mechanics/environment_objects.md` §2): conveyor
 * belts, crushers, and carts (movers that carry crates). Pure functions of
 * the run's state, stepped once per 60 Hz tick, so replays match exactly.
 *
 * - A **conveyor** is a strip of floor (its surface is `y`) that carries
 *   whoever stands on it and every crate resting on it at `speed` px/s
 *   (+ east). Walls stop what it carries.
 * - A **crusher** slams a lethal column (x … x + width, topY … bottomY) for
 *   `slamTicks` every `periodTicks` from `firstSlamTick`, after a
 *   `telegraphTicks` glow. It kills you, shatters echoes, flattens wooden
 *   crates and severs every chain through the column. An iron or stone
 *   crate, or a statue, in the column when a slam begins jams it: that slam
 *   doesn't happen.
 * - A mover with `carriesCrates` carries crates resting on its deck (and
 *   whoever stands on such a crate) the way every mover carries riders.
 */

/** Crushers slam for this long unless they set their own. */
export const CRUSHER_SLAM_TICKS = 30;
/** Their head glows this long before each slam (the tell). */
export const CRUSHER_TELEGRAPH_TICKS = 30;
export const CRUSHER_WIDTH = 40;

export type ConveyorDef = {
  id: string;
  /** Left edge. */
  x: number;
  /** Surface (the y feet and crate bottoms rest on). */
  y: number;
  width: number;
  /** px/s, + carries east. */
  speed: number;
  /** Runs at +speed while this circuit is on and -speed while it's off. */
  switchId?: string;
  /**
   * A weigh belt: it slides under a crate that a chain holds (tied or
   * held) instead of out-pulling the chain, so it never strains it.
   */
  slip?: boolean;
};

/** A belt's speed this tick (a switch-driven belt reverses while its circuit is off). */
export const conveyorSpeed = (
  cv: ConveyorDef,
  activeSwitches: Record<string, boolean>
): number =>
  cv.switchId && !activeSwitches[cv.switchId] ? -cv.speed : cv.speed;

export type CrusherDef = {
  id: string;
  /** Left edge of its column. */
  x: number;
  width?: number;
  /** The head's underside while it's up (top of the lethal column). */
  topY: number;
  /** Where it slams to (bottom of the lethal column). */
  bottomY: number;
  periodTicks: number;
  firstSlamTick: number;
  slamTicks?: number;
  telegraphTicks?: number;
  /**
   * A drop-hammer: instead of its cycle (`periodTicks` and `firstSlamTick`
   * are ignored) it strikes once (telegraph, then slam) each time this
   * lever or plate changes state; a change during a stroke queues one more.
   */
  triggerSwitchId?: string;
  /**
   * daily-085: while it slams (a jammed slam doesn't happen), its block
   * fills the column and snaps any arrow flying through it (`arrow-snap`).
   */
  snapsArrows?: boolean;
};

/** A triggered crusher's stroke: when its next slam starts (-1: none). */
export type CrusherStroke = { last: boolean; slamAt: number; queued: boolean };

const ACTOR_W = 28;
const ACTOR_H = 38;

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Whether a chamber has any of these machines (or a crate-carrying cart). */
export const levelHasMachines = (level: LevelDef): boolean =>
  Boolean(
    level.conveyors?.length ||
    level.crushers?.length ||
    level.movers?.some((m) => m.carriesCrates)
  );

/** A drop-hammer with no stroke under way is this far from its next slam. */
const IDLE_PHASE = -1e9;

/**
 * Ticks into the crusher's cycle (negative before its first slam). A
 * drop-hammer (`triggerSwitchId`) counts from its current stroke's slam
 * (`SimulationState.crusherStrokes`) and idles between strokes.
 */
const crusherPhase = (
  def: CrusherDef,
  tick: number,
  stroke?: CrusherStroke
): number => {
  if (def.triggerSwitchId) {
    return stroke && stroke.slamAt >= 0 ? tick - stroke.slamAt : IDLE_PHASE;
  }
  if (tick < def.firstSlamTick) return tick - def.firstSlamTick;
  return (tick - def.firstSlamTick) % Math.max(1, def.periodTicks);
};

/** Whether a crusher is down (slamming) this tick, jams aside. */
export const crusherSlamming = (
  def: CrusherDef,
  tick: number,
  stroke?: CrusherStroke
): boolean => {
  const p = crusherPhase(def, tick, stroke);
  return p >= 0 && p < (def.slamTicks ?? CRUSHER_SLAM_TICKS);
};

/** Ticks until its next slam (0 while slamming). */
export const crusherTicksToSlam = (
  def: CrusherDef,
  tick: number,
  stroke?: CrusherStroke
): number => {
  const p = crusherPhase(def, tick, stroke);
  if (p < 0) return -p;
  if (p < (def.slamTicks ?? CRUSHER_SLAM_TICKS)) return 0;
  if (def.triggerSwitchId) return -IDLE_PHASE;
  return Math.max(1, def.periodTicks) - p;
};

/** Its glowing tell: the last `telegraphTicks` before a slam. */
export const crusherTelegraph = (
  def: CrusherDef,
  tick: number,
  stroke?: CrusherStroke
): boolean => {
  const left = crusherTicksToSlam(def, tick, stroke);
  return left > 0 && left <= (def.telegraphTicks ?? CRUSHER_TELEGRAPH_TICKS);
};

/** The lethal column. */
export const crusherBox = (def: CrusherDef): Box => ({
  x: def.x,
  y: def.topY,
  w: def.width ?? CRUSHER_WIDTH,
  h: def.bottomY - def.topY,
});

/** daily-085: whether a slamming `snapsArrows` crusher takes an arrow at (x, y). */
export const crusherSnapsShot = (
  state: SimulationState,
  x: number,
  y: number
): boolean =>
  (state.level.crushers ?? []).some((def) => {
    if (!def.snapsArrows || state.jammedCrushers?.[def.id]) return false;
    if (!crusherSlamming(def, state.tick, state.crusherStrokes?.[def.id])) {
      return false;
    }
    const b = crusherBox(def);
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  });

/** Whether a crate rests on a conveyor that's running. */
export const crateOnConveyor = (
  level: LevelDef,
  crate: { x: number; y: number; size: number }
): boolean =>
  (level.conveyors ?? []).some(
    (cv) =>
      cv.speed !== 0 &&
      Math.abs(crate.y + crate.size - cv.y) <= 1 &&
      crate.x + crate.size > cv.x &&
      crate.x < cv.x + cv.width
  );

/** Whether a crate rests on a crate-carrying mover's deck. */
export const crateOnCart = (
  state: SimulationState,
  crate: { x: number; y: number; size: number }
): boolean =>
  (state.level.movers ?? []).some((m) => {
    if (!m.carriesCrates) return false;
    const p = state.movers[m.id];
    return (
      p !== undefined &&
      Math.abs(crate.y + crate.size - p.y) <= 2 &&
      crate.x + crate.size > p.x &&
      crate.x < p.x + m.width
    );
  });

/** Moves a crate sideways, stopping at walls; returns how far it went. */
const slideCrate = (
  crate: CrateState,
  dx: number,
  platforms: readonly PlatformDef[]
): number => {
  const x0 = crate.x;
  crate.x += dx;
  const s = crate.size;
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor) continue;
    const overY = crate.y + s - 4 > p.y && crate.y + 4 < p.y + p.height;
    const overX = crate.x + s > p.x && crate.x < p.x + p.width;
    if (overY && overX) crate.x = dx > 0 ? p.x - s : p.x + p.width;
  }
  return crate.x - x0;
};

/** Moves an actor sideways unless a wall is in the way. */
const slideActor = (
  a: ActorState,
  dx: number,
  platforms: readonly PlatformDef[]
): void => {
  const box = { x: a.x + dx, y: a.y + 4, w: ACTOR_W, h: ACTOR_H - 8 };
  const blocked = platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      (a.isGhost ? p.solidFor !== 'runner' : p.solidFor !== 'echoes') &&
      overlaps(box, { x: p.x, y: p.y, w: p.width, h: p.height })
  );
  if (!blocked) a.x += dx;
};

/** Whoever stands on top of a crate (it carries them when it moves). */
const ridersOf = (state: SimulationState, crate: CrateState): ActorState[] =>
  [state.player, ...state.ghosts].filter(
    (a) =>
      a.alive &&
      a.onGround &&
      Math.abs(a.y + ACTOR_H - crate.y) <= 1 &&
      a.x + ACTOR_W > crate.x + 2 &&
      a.x < crate.x + crate.size - 2
  );

/**
 * Before anyone moves this tick: carts carry the crates on their decks, and
 * belts carry whoever stands on them and the crates resting on them.
 */
export const stepMachines = (
  state: SimulationState,
  platforms: readonly PlatformDef[]
): void => {
  const { level } = state;
  for (const m of level.movers ?? []) {
    if (!m.carriesCrates) continue;
    const { from, to } =
      m.mode === 'onSwitch'
        ? switchMoverDecks(m, state.moverTravel?.[m.id])
        : {
            from: moverTopLeft(m, state.tick),
            to: moverTopLeft(m, state.tick + 1),
          };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) continue;
    for (const crate of state.crates) {
      if (crate.hung || Math.abs(crate.y + crate.size - from.y) > 1) continue;
      if (crate.x + crate.size <= from.x || crate.x >= from.x + m.width)
        continue;
      const riders = ridersOf(state, crate);
      const moved = slideCrate(crate, dx, platforms);
      crate.y += dy;
      for (const a of riders) {
        a.x += moved;
        a.y += dy;
      }
    }
  }
  for (const cv of level.conveyors ?? []) {
    const step = conveyorSpeed(cv, state.activeSwitches) / 60;
    if (step === 0) continue;
    for (const a of [state.player, ...state.ghosts]) {
      if (!a.alive || !a.onGround) continue;
      const cx = a.x + ACTOR_W / 2;
      if (Math.abs(a.y + ACTOR_H - cv.y) > 1) continue;
      if (cx < cv.x || cx > cv.x + cv.width) continue;
      slideActor(a, step, platforms);
    }
    for (const crate of state.crates) {
      if (crate.hung || Math.abs(crate.y + crate.size - cv.y) > 1) continue;
      if (crate.x + crate.size <= cv.x || crate.x >= cv.x + cv.width) continue;
      const riders = ridersOf(state, crate);
      const moved = slideCrate(crate, step, platforms);
      for (const a of riders) a.x += moved;
    }
  }
};

export type CrusherContext = {
  failRun: (cause: 'crusher', reason: string) => void;
  endClone: (ghost: ActorState, fate: 'shattered') => void;
  /** Where a flattened crate goes (out of the world). */
  worldHeight: number;
};

/**
 * Crushers slam: you die, echoes shatter, wooden crates are flattened and
 * every chain through the column is cut. Iron, stone or a statue in the
 * column as a slam begins jams that slam.
 */
export const stepCrushers = (
  state: SimulationState,
  ctx: CrusherContext
): void => {
  for (const def of state.level.crushers ?? []) {
    let p = crusherPhase(def, state.tick);
    if (def.triggerSwitchId) {
      // A drop-hammer: one stroke per change of its lever or plate.
      state.crusherStrokes ??= {};
      const now = Boolean(state.activeSwitches[def.triggerSwitchId]);
      const st = (state.crusherStrokes[def.id] ??= {
        last: now,
        slamAt: -1,
        queued: false,
      });
      const slam = def.slamTicks ?? CRUSHER_SLAM_TICKS;
      const tell = def.telegraphTicks ?? CRUSHER_TELEGRAPH_TICKS;
      if (now !== st.last) {
        st.last = now;
        if (st.slamAt < 0) st.slamAt = state.tick + tell;
        else st.queued = true;
      }
      if (st.slamAt >= 0 && state.tick >= st.slamAt + slam) {
        st.slamAt = st.queued ? state.tick + tell : -1;
        st.queued = false;
      }
      p = crusherPhase(def, state.tick, st);
    }
    if (p < 0 || p >= (def.slamTicks ?? CRUSHER_SLAM_TICKS)) continue;
    const box = crusherBox(def);
    const jammer = (): boolean =>
      state.crates.some((c) => {
        const mat = state.level.crates.find((d) => d.id === c.id)?.material;
        return (
          (mat === 'iron' || mat === 'stone') &&
          overlaps(box, { x: c.x, y: c.y, w: c.size, h: c.size })
        );
      }) ||
      state.ghosts.some(
        (g) =>
          // A stalled echo is stone too (stage 61).
          (g.fate === 'petrified' || (g.alive && g.strain === 'stall')) &&
          overlaps(box, { x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H })
      );
    if (p === 0) {
      state.jammedCrushers ??= {};
      state.jammedCrushers[def.id] = jammer();
      state.events.push(
        state.jammedCrushers[def.id]
          ? `crusher-jammed:${def.id}`
          : `crusher-slam:${def.id}`
      );
    }
    if (state.jammedCrushers?.[def.id]) continue;
    // Chains through it are cut.
    cutChainsIn(state, box);
    for (const c of state.crates) {
      const mat = state.level.crates.find((d) => d.id === c.id)?.material;
      if (mat === 'iron' || mat === 'stone') continue;
      if (!overlaps(box, { x: c.x, y: c.y, w: c.size, h: c.size })) continue;
      c.y = ctx.worldHeight + 400;
      c.vy = 0;
      c.hung = true;
      state.events.push(`crate-crushed:${c.id}:${def.id}`);
      // Secret strongbox: crushing it frees its hidden gold fragment.
      const gf = state.level.goldFragment;
      if (gf?.insideCrateId === c.id && !state.goldFragmentCrushed) {
        state.goldFragmentCrushed = true;
        state.goldFragmentPosition = {
          x: Math.max(
            def.x + 12,
            Math.min(
              def.x + (def.width ?? CRUSHER_WIDTH) - 12,
              c.x + c.size / 2
            )
          ),
          y: def.bottomY - 16,
        };
        state.events.push('gold-fragment-freed');
      }
      // A forge: the key (stage 37's Gaol Chain) appears where it's cast.
      const key = state.level.key;
      if (
        key?.forgedBy?.crateId === c.id &&
        key.forgedBy.crusherId === def.id &&
        !state.keyPosition
      ) {
        state.keyPosition = { x: key.x, y: key.y };
        state.events.push(`key-forged:${key.id}`);
      }
    }
    const body = (a: ActorState): Box => ({
      x: a.x + 3,
      y: a.y + 3,
      w: ACTOR_W - 6,
      h: ACTOR_H - 6,
    });
    for (const g of state.ghosts) {
      if (!g.alive || g.strain === 'stall' || !overlaps(box, body(g))) {
        continue;
      }
      ctx.endClone(g, 'shattered');
      if (!g.alive)
        state.events.push(`clone-crushed:${g.ghostIndex}:${def.id}`);
    }
    if (state.player.alive && overlaps(box, body(state.player))) {
      ctx.failRun('crusher', 'Flattened by the crusher!');
      // An Aegis took it: the other crushers still run this tick.
      if (state.status !== 'running') return;
    }
  }
};
