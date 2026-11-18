import type { ChainState } from './chain';
import type { LevelDef, PlatformDef, Point } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * Winch posts and counterweight (cage) lifts (stage 98; `environment_objects.md`
 * §3, `chain_system.md` §5).
 *
 * A cage lift is a platform cage and a Heavy bell weight that run in fixed
 * vertical shafts, joined by their own chain over pulleys. Its whole state
 * is one number, its travel `t`: the cage's top is `topY + t` and the bell's
 * is `restY − t`. At rest (`t = 0`) the cage is up and the bell sits on its
 * stop. Both are standable stone platforms that carry their riders.
 *
 * The cage's brass ring (under its floor) is a chain target (`'lift'`). Each
 * tick, before the reels resolve (`stepCageLifts`), the strengths of the
 * taut chains reeling it add up (the shaft takes the direction): a hand reel
 * with the kit's strength, a chain tied to a winch whose plate is held with
 * strength 4. At the bell's weight
 * the cage comes down (the bell goes up) at the slowest pulling reel's speed;
 * otherwise the taut chains' summed strength holds it (a winch-tied chain
 * always counts 4: the capstan's pawl), or it runs back to rest at
 * `returnPxPerSec`. To `chain.ts` the ring is a Fixed point: a reel too weak
 * to move it hauls the reeler, and you can hang from it.
 *
 * A winch post is a floor post with its knot at hand height: tie a chain to
 * it, untie it (anyone), and while its plate is held it reels a lift chain
 * tied to it at 360 px/s with strength 4.
 *
 * Pure function of the run state; + − × ÷ and Math.sqrt only.
 */

/** A winch's pull while its plate is held (four men on the capstan). */
export const WINCH_STRENGTH = 4;
/** A winch reels 360 px/s. */
export const WINCH_REEL_PX = 6;
/** An unheld lift runs back to rest this fast (px/s). */
export const LIFT_RETURN_SPEED = 240;
/** The bell's weight unless the level says otherwise (Heavy). */
export const LIFT_DEFAULT_WEIGHT = 4;
/** A cage floor's thickness unless the level says otherwise. */
export const CAGE_HEIGHT = 20;
/** The ring hangs this far under the cage floor by default. */
export const CAGE_RING_DROP = 10;
/** A winch post's knot is at hand height (as a floor post's). */
const KNOT_HEIGHT = 19;
const MIN_LENGTH = 24;
const ACTOR_W = 28;
const ACTOR_H = 38;
const HAND_Y = 19;

// ---------------------------------------------------------------------------
// Level fields
// ---------------------------------------------------------------------------

/** A winch post on the floor at (x, y), worked by the plate `plateId`. */
export type WinchDef = {
  id: string;
  x: number;
  y: number;
  plateId: string;
};

/** A counterweight lift: a cage and a bell weight joined over pulleys. */
export type CageLiftDef = {
  id: string;
  cage: {
    x: number;
    w: number;
    /** Floor thickness (default 20). */
    h?: number;
    /** The cage's top surface at rest (up) and at its bottom stop. */
    topY: number;
    bottomY: number;
    /**
     * Its brass ring, from the cage's left edge (`dx`) and from its
     * underside, down (`dy`). Default: centred, 10 px under the floor.
     */
    ring?: { dx: number; dy: number };
  };
  bell: {
    x: number;
    w: number;
    h: number;
    /** The bell's top at rest (on its stop). It rises 1:1 as the cage sinks. */
    restY: number;
    /** Reel strength it takes to move (default 4, Heavy). */
    weight?: number;
  };
  /** Wheels the lift's own chain runs over, cage side first (drawn only). */
  pulleys?: Point[];
  /** How fast it runs back to rest when nothing holds it (px/s, default 240). */
  returnPxPerSec?: number;
};

export type CageLiftState = {
  /** How far the cage is pulled down from its top (the bell is raised as far). */
  travel: number;
  /** The winch pulling it this tick ('' if none). */
  winch: string;
};

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

const dist = (a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
};

export const findCageLift = (
  level: LevelDef,
  id: string
): CageLiftDef | undefined => (level.cageLifts ?? []).find((l) => l.id === id);

export const findWinch = (level: LevelDef, id: string): WinchDef | undefined =>
  (level.winches ?? []).find((w) => w.id === id);

/** A winch post's knot (hand height above its foot). */
export const winchKnot = (w: WinchDef): Point => ({
  x: w.x,
  y: w.y - KNOT_HEIGHT,
});

/** How far the cage can be pulled down. */
export const cageLiftMaxTravel = (def: CageLiftDef): number =>
  Math.max(0, def.cage.bottomY - def.cage.topY);

export const cageLiftTravel = (state: SimulationState, id: string): number =>
  state.chain?.cageLifts?.[id]?.travel ?? 0;

export const cageLiftCageId = (def: CageLiftDef): string => `${def.id}-cage`;
export const cageLiftBellId = (def: CageLiftDef): string => `${def.id}-bell`;

const cageH = (def: CageLiftDef): number => def.cage.h ?? CAGE_HEIGHT;

/** The cage's top surface at travel `t`. */
const cageTopAt = (def: CageLiftDef, t: number): number => def.cage.topY + t;
/** The bell's top at travel `t`. */
const bellTopAt = (def: CageLiftDef, t: number): number => def.bell.restY - t;

const ringAt = (def: CageLiftDef, t: number): Point => ({
  x: def.cage.x + (def.cage.ring?.dx ?? def.cage.w / 2),
  y: cageTopAt(def, t) + cageH(def) + (def.cage.ring?.dy ?? CAGE_RING_DROP),
});

export const cageLiftCageTop = (
  state: SimulationState,
  def: CageLiftDef
): number => cageTopAt(def, cageLiftTravel(state, def.id));

export const cageLiftBellTop = (
  state: SimulationState,
  def: CageLiftDef
): number => bellTopAt(def, cageLiftTravel(state, def.id));

/** A lift's ring now (a chain's target point on it), or null. */
export const cageLiftRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const def = findCageLift(state.level, id);
  return def ? ringAt(def, cageLiftTravel(state, id)) : null;
};

/** Every lift ring now (hook points). */
export const cageLiftRings = (
  state: SimulationState
): Array<{ id: string; x: number; y: number }> =>
  (state.level.cageLifts ?? []).map((def) => ({
    id: def.id,
    ...ringAt(def, cageLiftTravel(state, def.id)),
  }));

/** Every winch knot (tie points). */
export const winchKnots = (
  level: LevelDef
): Array<{ id: string; x: number; y: number }> =>
  (level.winches ?? []).map((w) => ({ id: w.id, ...winchKnot(w) }));

/** Each cage and bell where it hangs now (solid stone, standable). */
export const cageLiftPlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (const def of state.level.cageLifts ?? []) {
    const t = cageLiftTravel(state, def.id);
    out.push({
      id: cageLiftCageId(def),
      x: def.cage.x,
      y: cageTopAt(def, t),
      width: def.cage.w,
      height: cageH(def),
      style: 'stone',
      material: 'metal',
    });
    out.push({
      id: cageLiftBellId(def),
      x: def.bell.x,
      y: bellTopAt(def, t),
      width: def.bell.w,
      height: def.bell.h,
      style: 'stone',
      material: 'metal',
    });
  }
  return out;
};

export const createCageLiftStates = (
  level: LevelDef
): Record<string, CageLiftState> => {
  const out: Record<string, CageLiftState> = {};
  for (const def of level.cageLifts ?? []) {
    out[def.id] = { travel: 0, winch: '' };
  }
  return out;
};

/** The chains on a lift's ring (attached or tied). */
const chainsOn = (state: SimulationState, id: string): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.target?.kind === 'lift' &&
      c.target.id === id
  );

/** Where a chain's holder end is: its knot, or its owner's hand. */
const holderPoint = (state: SimulationState, c: ChainState): Point | null => {
  if (c.tie) return { x: c.tie.x, y: c.tie.y };
  const a = c.owner === -1 ? state.player : state.ghosts[c.owner];
  return a ? { x: a.x + ACTOR_W / 2, y: a.y + HAND_Y } : null;
};

/** The winch a chain is tied to, if any. */
const winchOf = (
  state: SimulationState,
  c: ChainState
): WinchDef | undefined =>
  c.phase === 'tied' && c.tie?.kind === 'winch'
    ? findWinch(state.level, c.tie.id)
    : undefined;

/**
 * Whether a winch is turning: its plate is held and a chain tied to it
 * runs to a lift ring or an iron rook's ring (`rooks.ts`: it pulls a rook
 * over with strength 4, and keeps it down) (a bare spindle spins too; this
 * says it bites).
 */
export const winchTurning = (
  state: SimulationState,
  winchId: string
): boolean => {
  const w = findWinch(state.level, winchId);
  if (!w || !state.activeSwitches[w.plateId]) return false;
  return (state.chain?.chains ?? []).some(
    (c) =>
      c.phase === 'tied' &&
      c.tie?.kind === 'winch' &&
      c.tie.id === winchId &&
      (c.target?.kind === 'lift' || c.target?.kind === 'rook')
  );
};

// ---------------------------------------------------------------------------
// The lift's turn (called from chain.ts `stepChains`, before the reels)
// ---------------------------------------------------------------------------

/**
 * The least travel a lift can run back to (from `from`, toward `to`) before
 * a chain from `knot` of length `L` goes taut. Already stretched: `from`.
 */
const tautTravel = (
  def: CageLiftDef,
  knot: Point,
  L: number,
  from: number,
  to: number
): number => {
  const R0 = ringAt(def, 0);
  const dx = R0.x - knot.x;
  if (L * L < dx * dx) return from;
  const lo = knot.y - Math.sqrt(L * L - dx * dx) - R0.y;
  if (from < lo - 1e-6) return from;
  return Math.max(to, lo);
};

const overlapsX = (a: ActorState, x: number, w: number): boolean =>
  a.x + ACTOR_W > x + 2 && a.x < x + w - 2;

/**
 * Moves one part (cage or bell) from top `y0` to `y1`: riders and loose
 * crates on it come along; rising, it catches a body whose feet it sweeps
 * past; sinking, it pushes a body under it out sideways.
 */
const movePart = (
  state: SimulationState,
  id: string,
  x: number,
  w: number,
  h: number,
  y0: number,
  y1: number
): void => {
  const dy = y1 - y0;
  if (dy === 0) return;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    if (a.onGround && a.groundId === id) {
      a.y += dy;
      continue;
    }
    if (!a.alive || !overlapsX(a, x, w)) continue;
    const feet = a.y + ACTOR_H;
    if (dy < 0 && feet > y1 && feet <= y0 + 0.01) {
      a.y = y1 - ACTOR_H;
      a.vy = 0;
      a.onGround = true;
      a.groundId = id;
      continue;
    }
    // Sinking onto someone underneath: they're pushed out sideways.
    if (
      dy > 0 &&
      a.y < y1 + h &&
      feet > y1 + h - 0.01 &&
      a.y >= y0 + h - 0.01
    ) {
      a.x = a.x + ACTOR_W / 2 < x + w / 2 ? x - ACTOR_W : x + w;
    }
  }
  for (const c of state.crates) {
    if (c.hung || Math.abs(c.y + c.size - y0) > 1) continue;
    if (c.x + c.size > x && c.x < x + w) c.y += dy;
  }
};

/** Sets a lift's travel, moving its cage and bell and whatever rides them. */
const setTravel = (
  state: SimulationState,
  def: CageLiftDef,
  st: CageLiftState,
  next: number
): void => {
  const t0 = st.travel;
  if (next === t0) return;
  const T = cageLiftMaxTravel(def);
  movePart(
    state,
    cageLiftCageId(def),
    def.cage.x,
    def.cage.w,
    cageH(def),
    cageTopAt(def, t0),
    cageTopAt(def, next)
  );
  movePart(
    state,
    cageLiftBellId(def),
    def.bell.x,
    def.bell.w,
    def.bell.h,
    bellTopAt(def, t0),
    bellTopAt(def, next)
  );
  if (t0 <= 1e-6 && next > 1e-6) state.events.push(`lift-leave:${def.id}`);
  if (t0 < T - 1e-6 && next >= T - 1e-6) {
    state.events.push(`lift-bottom:${def.id}`);
  }
  if (t0 > 1e-6 && next <= 1e-6) state.events.push(`lift-rest:${def.id}`);
  st.travel = next;
};

/**
 * Each lift's turn: winches take up slack and pull, reels that can move it
 * do (and are used up), too-weak reels are told so (`chain.ts` hauls them),
 * and an unheld lift runs back to rest.
 */
export const stepCageLifts = (state: SimulationState): void => {
  const w = state.chain;
  if (!w?.cageLifts) return;
  const S = w.kit.strength;
  for (const def of state.level.cageLifts ?? []) {
    const st = w.cageLifts[def.id];
    if (!st) continue;
    const T = cageLiftMaxTravel(def);
    const weight = (def.bell.weight ?? LIFT_DEFAULT_WEIGHT) - 1e-9;
    const R = ringAt(def, st.travel);
    let pull = 0;
    let hold = 0;
    let step = Infinity;
    let turning = '';
    const reels: ChainState[] = [];
    const winched: Array<{ c: ChainState; knot: Point }> = [];
    for (const c of chainsOn(state, def.id)) {
      const H = holderPoint(state, c);
      if (!H) continue;
      const winch = winchOf(state, c);
      const treaded = Boolean(winch && state.activeSwitches[winch.plateId]);
      const d = dist(H, R);
      if (winch) {
        winched.push({ c, knot: H });
        // The capstan takes up slack first.
        if (treaded && d < c.length - 0.5) {
          c.length = Math.max(d, MIN_LENGTH, c.length - WINCH_REEL_PX);
        }
      }
      // Only a taut chain pulls the cage down its shaft (or holds it). The
      // shaft takes the direction, so strengths add as plain numbers.
      if (d <= 0 || d < c.length - 0.5) continue;
      const k = winch ? WINCH_STRENGTH : S;
      hold += k;
      if (winch) {
        if (!treaded) continue;
        pull += k;
        step = Math.min(step, WINCH_REEL_PX);
        turning = winch.id;
        continue;
      }
      if (c.phase !== 'attached' || !c.reeling) continue;
      const a = c.owner === -1 ? state.player : state.ghosts[c.owner];
      if (!a?.alive || w.owners[c.owner + 1]?.swing) continue;
      pull += k;
      step = Math.min(step, w.kit.reelPx);
      reels.push(c);
    }
    let next = st.travel;
    let pulled = false;
    if (step < Infinity && pull >= weight && st.travel < T - 1e-9) {
      pulled = true;
      next = Math.min(T, st.travel + step);
      // The reels went into the lift: nobody is hauled this tick.
      for (const c of reels) c.reeling = false;
    } else {
      // Too weak (at the bottom stop it's simply Fixed).
      if (step < Infinity && pull < weight) {
        for (const c of reels) {
          if (c.heavyShown) continue;
          c.heavyShown = true;
          state.events.push(`chain-heavy:${c.owner}:lift:${def.id}`);
        }
      }
      if (hold < weight && st.travel > 0) {
        const back = (def.returnPxPerSec ?? LIFT_RETURN_SPEED) / 60;
        next = Math.max(0, st.travel - back);
        // A slack winch chain stops it where it goes taut.
        for (const { c, knot } of winched) {
          next = Math.max(
            next,
            tautTravel(def, knot, c.length, st.travel, next)
          );
        }
      }
    }
    if (pulled && turning && st.winch !== turning) {
      state.events.push(`winch-turn:${turning}`);
    }
    st.winch = pulled ? turning : '';
    if (next === st.travel) continue;
    setTravel(state, def, st, next);
    const R1 = ringAt(def, next);
    // The winch and the reels take in (or pay out) exactly what the ring
    // moved, so nobody is dragged by the cage they pull down.
    for (const { c, knot } of winched) c.length = Math.max(1, dist(knot, R1));
    for (const c of reels) {
      const H = holderPoint(state, c);
      if (H) c.length = Math.max(MIN_LENGTH, dist(H, R1));
    }
  }
};
