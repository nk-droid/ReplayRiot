import { enemyTowsBind } from './bind';
import type { ChainState } from './chain';
import type { LevelDef, PlatformDef, Point, SwitchDef } from './levels';
import {
  findWinch,
  WINCH_REEL_PX,
  WINCH_STRENGTH,
  type WinchDef,
} from './lifts';
import type { ActorState, ArrowKind, SimulationState } from './simulation';
import { rookRoomToStand, startRookSkate, stepRookSkate } from './skating';

/**
 * Iron rooks (stage 105, `plans/mechanics/enemies.md` §5 and §10): squat
 * iron guards with a tower-shield face, a flanged mace and a bolted ring on
 * their back. Heavy (4).
 *
 * - **Body.** Standing, a solid 48 × 80 iron block (`rook-<id>`): you can
 *   stand on it (it carries you), its sides stop you like a wall, touching
 *   it is harmless. Toppled, an 80 × 40 block over the tile its centre is in
 *   plus the tile toward the pull; nothing moves a lying rook.
 * - **Walk.** 60 px/s the way it faces; it turns round where it is at walls,
 *   crates, statues, stalled echoes, other rooks, a floor's edge, the
 *   world's edge and its band's ends. A `dormant` rook never walks.
 * - **Slam.** Anyone in the 60 px in front of its face makes it raise the
 *   mace for 45 ticks and slam: everyone still there dies. Anyone over it
 *   (60 px wide, up to 100 px above its top, its own top included) draws the
 *   same tell and an overhead swing. It rests 30 ticks after either.
 * - **Chains.** Its back ring is a Fixed point to `chain.ts`. It never walks
 *   a step that stretches a taut chain on its ring: one chain parks it (the
 *   chain goes red and snaps on the kit's over-tension clock; a winch's pawl
 *   holds it without strain). Strength from behind adds as plain numbers
 *   (`stepRookChains`, in the chain step): a reeling hand chain the kit's
 *   strength, a chain tied to a winch whose plate is held 4. At 4 or more,
 *   with nobody pulling from in front, the reels go into it and it tilts;
 *   15 ticks of that and it topples where it stands.
 * - **Down.** It lies 300 ticks and weighs two bodies on a plate under its
 *   block's centre. On the tick it would stand, a pull of 4 from behind
 *   topples it again at once (a held winch keeps it down for good);
 *   otherwise it stands at its old centre, facing its old way.
 * - **Arrows.** Into its back: stunned 60 ticks (the arrow drops back as a
 *   pickup). Into its shield, or a lying rook: they snap.
 *
 * Every rule is a pure function of the run's state (+ − × ÷ and Math.sqrt),
 * so echoes and the server replay it exactly.
 */

/** Its standing body (px). */
export const ROOK_W = 48;
export const ROOK_H = 80;
/** Its toppled block: two 40 px tiles, 40 px tall. */
export const ROOK_LYING_W = 80;
export const ROOK_LYING_H = 40;
/** Walk speed (px/s). */
export const ROOK_SPEED = 60;
/** Heavy: the strength from behind that topples it. */
export const ROOK_WEIGHT = 4;
/** Ticks of that strength before it falls. */
export const ROOK_TILT_TICKS = 15;
/** How long it lies (5 s). */
export const ROOK_DOWN_TICKS = 300;
/** The mace's tell (0.75 s), and the rest after a blow. */
export const ROOK_WINDUP_TICKS = 45;
export const ROOK_REST_TICKS = 30;
/** The slam's reach in front of its face, and the overhead swing's. */
export const ROOK_SLAM_REACH = 60;
export const ROOK_SWING_REACH = 100;
/** The overhead swing's half width (60 px across its centre). */
export const ROOK_SWING_HALF = 30;
/** An arrow in its back. */
export const ROOK_STUN_TICKS = 60;
/** A `wary` rook: stuns this soon after it wakes chain (half, then none). */
export const ROOK_WARY_TICKS = 120;
/** Plate bodies while it lies. */
export const ROOK_PLATE_BODIES = 2;
/** Its ring sits this far above its feet unless the level says otherwise. */
export const ROOK_RING_HEIGHT = 25;

const TILE = 40;
const ACTOR_W = 28;
const ACTOR_H = 38;
const HAND_Y = 19;
const MIN_LENGTH = 24;

/** An iron rook placed in a chamber (`LevelDef.rooks`). */
export type RookDef = {
  id: string;
  /** Centre x of its 48 px body. */
  x: number;
  /** The floor it stands on (its feet). */
  y: number;
  /** The way it faces (and walks) at the start. */
  dir: 1 | -1;
  /** px/s (default 60). */
  speed?: number;
  /** Its back ring's y (default y − 25, chest height). */
  ringY?: number;
  /** Never walks (stage 109); slam, swing, topple and weight unchanged. */
  dormant?: boolean;
  /** Optional patrol band for its centre (it turns at the ends). */
  minX?: number;
  maxX?: number;
  /** Ticks it lies after a topple (default 300). */
  downTicks?: number;
  /** Plate bodies while it lies (default 2). */
  plateWeight?: number;
  /**
   * daily-023: back-stuns wear thin, as a sentinel's do. One landing while
   * it is stunned or within 2 s of its last wake lasts 30 ticks; a third
   * in that chain is shrugged off (`rook-wary`). Unset: every one 60.
   */
  wary?: boolean;
  /**
   * daily-023: it shoves a wooden crate ahead of it (and off a floor's
   * edge) instead of turning at it (`enemies.md` §5). A crate that can't
   * move (a wall, a crate, a body beyond it) still turns it.
   */
  pushesCrates?: boolean;
  /**
   * daily-077: it always stands when its time is up, pulled or not (no
   * re-topple at once), and no pull tips it for this many ticks after, so
   * chains held through its fall can't keep it down. Unset: the stage 105
   * rule (still pulled as it would stand, it's down again at once).
   */
  riseGuardTicks?: number;
};

export type RookMode = 'walk' | 'windup' | 'rest' | 'down';

/** A rook's running state (`SimulationState.rooks`). */
export type RookState = {
  id: string;
  /** Centre x of its standing body (where it stands up again). */
  x: number;
  /** Its floor. */
  y: number;
  facing: 1 | -1;
  mode: RookMode;
  /** What the current tell is for. */
  attack: 'front' | 'over' | '';
  /** Ticks left in a tell, a rest or a fall. */
  ticks: number;
  /** Consecutive ticks pulled over (it falls at 15). */
  tilt: number;
  /** Ticks left stunned by an arrow in its back. */
  stunTicks: number;
  /** The tick it last woke from a stun, and stuns in a row (`wary`). */
  wokeAt: number;
  stunChain: number;
  /** This tick's strength from behind and from in front (the chain step). */
  pull: number;
  pullFront: number;
  /** A taut chain held it back this tick. */
  parked: boolean;
  /** The lying block's left edge (null standing). */
  blockX: number | null;
  /** Times it has fallen (the client's dust). */
  falls: number;
  /** The tick of its last blow (the client's flash). */
  struckTick: number;
  /** daily-077: the tick it last stood up (only with `riseGuardTicks`). */
  roseAt?: number;
  /** daily-076: toppled on ice, its skate speed (px/s; `skating.ts`). */
  slideVx?: number;
};

const findDef = (level: LevelDef, id: string): RookDef | undefined =>
  (level.rooks ?? []).find((r) => r.id === id);

/** Every rook's starting state (null when the chamber has none). */
export const createRookStates = (level: LevelDef): RookState[] | null => {
  if (!level.rooks?.length) return null;
  return level.rooks.map((d) => ({
    id: d.id,
    x: d.x,
    y: d.y,
    facing: d.dir,
    mode: 'walk',
    attack: '',
    ticks: 0,
    tilt: 0,
    stunTicks: 0,
    wokeAt: -ROOK_WARY_TICKS - 1,
    stunChain: 0,
    pull: 0,
    pullFront: 0,
    parked: false,
    blockX: null,
    falls: 0,
    struckTick: -1,
  }));
};

export const findRook = (
  state: SimulationState,
  id: string
): RookState | undefined => state.rooks?.find((r) => r.id === id);

/** Whether a rook lies toppled. */
export const rookLying = (state: SimulationState, id: string): boolean =>
  findRook(state, id)?.mode === 'down';

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

/** Its standing body at centre `x`. */
const standingBox = (r: RookState, x = r.x): Box => ({
  x: x - ROOK_W / 2,
  y: r.y - ROOK_H,
  w: ROOK_W,
  h: ROOK_H,
});

/** The lying footprint, or null while it stands. */
export const rookBlock = (r: RookState): Box | null =>
  r.mode === 'down' && r.blockX !== null
    ? { x: r.blockX, y: r.y - ROOK_LYING_H, w: ROOK_LYING_W, h: ROOK_LYING_H }
    : null;

/** Its solid body now: standing or lying. */
export const rookBox = (r: RookState): Box => rookBlock(r) ?? standingBox(r);

/** Where its block lands if it falls now: its tile and the one behind it. */
export const rookFallX = (x: number, facing: 1 | -1): number => {
  const tile = Math.floor(x / TILE) * TILE;
  return facing > 0 ? tile - TILE : tile;
};

/** Every rook's body as solid metal (`dynamicPlatforms`). */
export const rookPlatforms = (state: SimulationState): PlatformDef[] =>
  (state.rooks ?? []).map((r) => {
    const b = rookBox(r);
    return {
      id: `rook-${r.id}`,
      x: b.x,
      y: b.y,
      width: b.w,
      height: b.h,
      style: 'stone',
      material: 'metal',
    };
  });

const ringYOf = (state: SimulationState, r: RookState): number =>
  findDef(state.level, r.id)?.ringY ?? r.y - ROOK_RING_HEIGHT;

/**
 * Its ring: standing, on its back face at chest height; lying, at the
 * block's end toward the pull, 20 px above the floor.
 */
export const rookRingAt = (state: SimulationState, r: RookState): Point => {
  const b = rookBlock(r);
  if (b) {
    return { x: r.facing > 0 ? b.x : b.x + b.w, y: r.y - ROOK_LYING_H / 2 };
  }
  return { x: r.x - (r.facing * ROOK_W) / 2, y: ringYOf(state, r) };
};

export const rookRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const r = findRook(state, id);
  return r ? rookRingAt(state, r) : null;
};

/** Every ring a hook can bite (`chain.ts` `stepHooks`). */
export const rookRings = (
  state: SimulationState
): Array<{ id: string; x: number; y: number }> =>
  (state.rooks ?? []).map((r) => ({ id: r.id, ...rookRingAt(state, r) }));

// ---------------------------------------------------------------------------
// The chain's turn (called from chain.ts `stepChains`, before the reels)
// ---------------------------------------------------------------------------

const dist = (a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
};

/** The chains on a rook's ring (attached or tied). */
const chainsOn = (state: SimulationState, id: string): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.target?.kind === 'rook' &&
      c.target.id === id
  );

const ownerOf = (
  state: SimulationState,
  owner: number
): ActorState | undefined =>
  owner === -1 ? state.player : state.ghosts[owner];

/** Where a chain's holder end is: its knot, or its owner's hand. */
const holderPoint = (state: SimulationState, c: ChainState): Point | null => {
  if (c.tie) return { x: c.tie.x, y: c.tie.y };
  const a = ownerOf(state, c.owner);
  return a ? { x: a.x + ACTOR_W / 2, y: a.y + HAND_Y } : null;
};

const winchOf = (
  state: SimulationState,
  c: ChainState
): WinchDef | undefined =>
  c.phase === 'tied' && c.tie?.kind === 'winch'
    ? findWinch(state.level, c.tie.id)
    : undefined;

/**
 * Each rook's pull this tick: taut chains whose holder is behind it add
 * their strength (a reeling hand chain the kit's, a chain tied to a winch
 * whose plate is held 4; the winch takes up slack first). Enough strength
 * uses the reels up (nobody is hauled); too little says "too heavy" once
 * per reel and `chain.ts` hauls unbraced reelers to the Fixed ring.
 */
export const stepRookChains = (state: SimulationState): void => {
  const w = state.chain;
  if (!w || !state.rooks) return;
  const S = w.kit.strength;
  for (const r of state.rooks) {
    r.pull = 0;
    r.pullFront = 0;
    const R = rookRingAt(state, r);
    const reels: ChainState[] = [];
    for (const c of chainsOn(state, r.id)) {
      const H = holderPoint(state, c);
      if (!H) continue;
      const winch = winchOf(state, c);
      const treaded = Boolean(winch && state.activeSwitches[winch.plateId]);
      const d = dist(H, R);
      // The capstan takes up slack first.
      if (treaded && d < c.length - 0.5) {
        c.length = Math.max(d, MIN_LENGTH, c.length - WINCH_REEL_PX);
      }
      if (d <= 0 || d < c.length - 0.5) continue;
      let k = 0;
      if (winch) {
        if (treaded) k = WINCH_STRENGTH;
      } else if (c.phase === 'attached' && c.reeling) {
        const a = ownerOf(state, c.owner);
        if (!a?.alive || w.owners[c.owner + 1]?.swing) continue;
        k = S;
        reels.push(c);
      }
      if (k === 0) continue;
      if ((H.x - r.x) * r.facing < 0) r.pull += k;
      else r.pullFront += k;
    }
    if (r.pull >= ROOK_WEIGHT - 1e-9 && r.pullFront === 0) {
      // The reels went into the rook: nobody is hauled this tick.
      for (const c of reels) c.reeling = false;
      continue;
    }
    for (const c of reels) {
      if (c.heavyShown) continue;
      c.heavyShown = true;
      state.events.push(`chain-heavy:${c.owner}:rook:${r.id}`);
    }
  }
};

/** Pulled over: strength 4 from behind and nobody pulling the other way. */
const pulledOver = (r: RookState): boolean =>
  r.pull >= ROOK_WEIGHT - 1e-9 && r.pullFront === 0;

// ---------------------------------------------------------------------------
// The rook's own turn (called from simulation.ts after the chain step)
// ---------------------------------------------------------------------------

export type RookContext = {
  /** Everything solid this tick. */
  platforms: readonly PlatformDef[];
  failRun: (reason: string) => void;
  endClone: (ghost: ActorState) => void;
};

/** The 60 px in front of its face, its full height. */
const frontZone = (r: RookState): Box => {
  const face = r.x + (r.facing * ROOK_W) / 2;
  return {
    x: r.facing > 0 ? face : face - ROOK_SLAM_REACH,
    y: r.y - ROOK_H,
    w: ROOK_SLAM_REACH,
    h: ROOK_H,
  };
};

/** Over its top: 60 px wide, up to 100 px above it. */
const overZone = (r: RookState): Box => ({
  x: r.x - ROOK_SWING_HALF,
  y: r.y - ROOK_H - ROOK_SWING_REACH,
  w: ROOK_SWING_HALF * 2,
  h: ROOK_SWING_REACH,
});

/** You and live echoes (a stalled echo is stone, not a target). */
const targets = (state: SimulationState): ActorState[] => [
  ...(state.player.alive ? [state.player] : []),
  ...state.ghosts.filter((g) => g.alive && g.strain !== 'stall'),
];

const anyoneIn = (state: SimulationState, zone: Box): boolean =>
  targets(state).some((a) => overlaps(actorBox(a), zone));

/** The blow lands: everyone in its zone dies. */
const strike = (
  state: SimulationState,
  r: RookState,
  ctx: RookContext
): void => {
  const zone = r.attack === 'over' ? overZone(r) : frontZone(r);
  state.events.push(`rook-${r.attack === 'over' ? 'swing' : 'slam'}:${r.id}`);
  r.struckTick = state.tick;
  for (const g of state.ghosts) {
    if (!g.alive || g.strain === 'stall') continue;
    if (!overlaps(actorBox(g), zone)) continue;
    ctx.endClone(g);
    if (!g.alive) state.events.push(`clone-shot:${g.ghostIndex}:rook-${r.id}`);
  }
  if (state.player.alive && overlaps(actorBox(state.player), zone)) {
    ctx.failRun(
      r.attack === 'over'
        ? "Swatted by the iron rook's mace!"
        : "Crushed by the iron rook's mace!"
    );
  }
};

const worldWidth = (level: LevelDef): number =>
  Math.max(960, level.width ?? 960);
const worldHeight = (level: LevelDef): number =>
  Math.max(540, level.height ?? 540);

/** Whether a wall, crate, statue or another rook stands in `box`. */
const blocked = (
  state: SimulationState,
  r: RookState,
  box: Box,
  platforms: readonly PlatformDef[]
): boolean => {
  const own = `rook-${r.id}`;
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor || p.id === own) continue;
    if (p.id.startsWith('mite-')) continue;
    if (overlaps(box, { x: p.x, y: p.y, w: p.width, h: p.height })) return true;
  }
  const deep = worldHeight(state.level);
  for (const c of state.crates) {
    if (c.y >= deep) continue;
    if (overlaps(box, { x: c.x, y: c.y, w: c.size, h: c.size })) return true;
  }
  return state.ghosts.some(
    (g) => g.fate === 'petrified' && overlaps(box, actorBox(g))
  );
};

/** A floor under its leading foot (it never walks off an edge). */
const floorAhead = (
  r: RookState,
  x: number,
  platforms: readonly PlatformDef[]
): boolean => {
  const foot = x + r.facing * (ROOK_W / 2 - 4);
  return platforms.some(
    (p) =>
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      Math.abs(p.y - r.y) <= 2 &&
      foot >= p.x &&
      foot <= p.x + p.width
  );
};

const turn = (r: RookState): void => {
  r.facing = r.facing > 0 ? -1 : 1;
};

/**
 * daily-023 (`pushesCrates`): a resting wooden crate its face meets moves
 * one step ahead of it, unless stone, another crate or a body is in the
 * way. Past a floor's edge it falls on its own (the crate step).
 */
const shoveCrate = (
  state: SimulationState,
  r: RookState,
  sweep: Box,
  step: number,
  platforms: readonly PlatformDef[]
): void => {
  const deep = worldHeight(state.level);
  const box = (c: { x: number; y: number; size: number }): Box => ({
    x: c.x,
    y: c.y,
    w: c.size,
    h: c.size,
  });
  const crate = state.crates.find(
    (c) =>
      c.y < deep && !c.heavy && !c.hung && c.vy === 0 && overlaps(sweep, box(c))
  );
  if (!crate) return;
  const to: Box = { ...box(crate), x: crate.x + r.facing * step };
  // Its sides only: the floor it rests on doesn't stop it.
  const side: Box = { x: to.x, y: to.y + 4, w: to.w, h: to.h - 8 };
  for (const p of platforms) {
    if (p.style === 'ledge' || p.solidFor || p.id === crate.id) continue;
    if (p.id === `rook-${r.id}` || p.id.startsWith('mite-')) continue;
    if (overlaps(side, { x: p.x, y: p.y, w: p.width, h: p.height })) return;
  }
  for (const c of state.crates) {
    if (c !== crate && c.y < deep && overlaps(to, box(c))) return;
  }
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    if (overlaps(side, actorBox(a))) return;
  }
  crate.x = to.x;
};

/**
 * The chains a step to `nx` would stretch: taut ones whose length the new
 * ring point is past. A winch's pawl holds it without strain.
 */
const chainsHolding = (
  state: SimulationState,
  r: RookState,
  nx: number
): ChainState[] => {
  const R0 = rookRingAt(state, r);
  const R1 = { x: R0.x + (nx - r.x), y: R0.y };
  const out: ChainState[] = [];
  for (const c of chainsOn(state, r.id)) {
    // daily-072: a bind to a thing no heavier than it is a tow, not a hold.
    if (enemyTowsBind(state, c, ROOK_WEIGHT)) continue;
    const H = holderPoint(state, c);
    if (!H) continue;
    if (dist(H, R0) < c.length - 0.5) continue;
    if (dist(H, R1) > c.length + 1e-6) out.push(c);
  }
  return out;
};

/** One step of its patrol: turn at what stops it, strain at a taut chain. */
const walk = (
  state: SimulationState,
  r: RookState,
  def: RookDef,
  platforms: readonly PlatformDef[]
): void => {
  const step = (def.speed ?? ROOK_SPEED) / 60;
  const nx = r.x + r.facing * step;
  if (
    (def.minX !== undefined && r.facing < 0 && nx < def.minX) ||
    (def.maxX !== undefined && r.facing > 0 && nx > def.maxX)
  ) {
    turn(r);
    return;
  }
  const W = worldWidth(state.level);
  if (nx - ROOK_W / 2 < 0 || nx + ROOK_W / 2 > W) {
    turn(r);
    return;
  }
  // What its leading face sweeps (a little short of its top and feet).
  const face = r.x + (r.facing * ROOK_W) / 2;
  const sweep: Box = {
    x: r.facing > 0 ? face : face - step,
    y: r.y - ROOK_H + 4,
    w: step,
    h: ROOK_H - 8,
  };
  if (def.pushesCrates) shoveCrate(state, r, sweep, step, platforms);
  if (blocked(state, r, sweep, platforms) || !floorAhead(r, nx, platforms)) {
    turn(r);
    return;
  }
  const holding = chainsHolding(state, r, nx);
  if (holding.length > 0) {
    if (!r.parked) state.events.push(`rook-strain:${r.id}`);
    r.parked = true;
    // Out-pulled: red, and it snaps on the kit's over-tension clock.
    for (const c of holding)
      if (winchOf(state, c) === undefined) c.strained = true;
    return;
  }
  r.parked = false;
  const dx = nx - r.x;
  r.x = nx;
  // Riders on its top go along.
  const own = `rook-${r.id}`;
  for (const a of [state.player, ...state.ghosts]) {
    if (a.alive && a.onGround && a.groundId === own) a.x += dx;
  }
};

/** Pushes a body out of `box` to the side its centre is on. */
const pushOut = (a: ActorState, box: Box): void => {
  const centre = a.x + ACTOR_W / 2;
  a.x = centre < box.x + box.w / 2 ? box.x - ACTOR_W : box.x + box.w;
};

/** Whether a body's box sits inside `box` (not just resting on its top). */
const inside = (a: ActorState, box: Box): boolean =>
  a.x + ACTOR_W > box.x &&
  a.x < box.x + box.w &&
  a.y + ACTOR_H > box.y + 4 &&
  a.y < box.y + box.h - 4;

/** It falls where it stands: its tile and the tile behind it. */
const topple = (
  state: SimulationState,
  r: RookState,
  def: RookDef,
  platforms: readonly PlatformDef[]
): void => {
  r.blockX = rookFallX(r.x, r.facing);
  r.mode = 'down';
  r.ticks = def.downTicks ?? ROOK_DOWN_TICKS;
  r.tilt = 0;
  r.attack = '';
  r.stunTicks = 0;
  r.parked = false;
  r.falls += 1;
  state.events.push(`rook-topple:${r.id}:${r.blockX}`);
  const block = rookBlock(r)!;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    if (inside(a, block)) pushOut(a, block);
  }
  // daily-076: on ice it skates off toward the pull (`skating.ts`).
  startRookSkate(state, r, platforms);
};

/** Free of stone where a lifted rider would stand. */
const roomAbove = (
  box: Box,
  platforms: readonly PlatformDef[],
  own: string
): boolean =>
  !platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      !p.solidFor &&
      p.id !== own &&
      overlaps(box, { x: p.x, y: p.y, w: p.width, h: p.height })
  );

/** It stands up at its old centre, facing its old way. */
const rise = (
  state: SimulationState,
  r: RookState,
  platforms: readonly PlatformDef[]
): void => {
  const own = `rook-${r.id}`;
  r.mode = 'walk';
  r.blockX = null;
  r.ticks = 0;
  r.parked = false;
  state.events.push(`rook-rise:${r.id}`);
  const body = standingBox(r);
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    const over = a.x + ACTOR_W > body.x + 2 && a.x < body.x + body.w - 2;
    if (a.alive && a.onGround && a.groundId === own && over) {
      // Riders over its body are lifted onto its top (if there's room).
      const lifted = { x: a.x, y: body.y - ACTOR_H, w: ACTOR_W, h: ACTOR_H };
      if (roomAbove(lifted, platforms, own)) {
        a.y = lifted.y;
        a.vy = 0;
        continue;
      }
    }
    if (inside(a, body)) pushOut(a, body);
  }
};

/**
 * Each rook's turn, after the chain step: it lies or rises, tilts and
 * falls, sleeps off an arrow, raises and swings its mace, or walks.
 */
export const stepRooks = (state: SimulationState, ctx: RookContext): void => {
  for (const r of state.rooks ?? []) {
    const def = findDef(state.level, r.id);
    if (!def) continue;
    // daily-077: a guarded rook stands when its time is up and shrugs off
    // pulls for `riseGuardTicks` after.
    const guard = def.riseGuardTicks;
    const guarded =
      guard !== undefined &&
      (r.mode === 'down' || state.tick - (r.roseAt ?? -guard) < guard);
    const over = pulledOver(r) && !guarded;
    r.pull = 0;
    r.pullFront = 0;
    if (r.mode === 'down') {
      // daily-076: toppled on ice, it skates toward the pull (`skating.ts`).
      if (r.slideVx) stepRookSkate(state, r, ctx.platforms);
      r.ticks -= 1;
      if (r.ticks > 0) continue;
      // Still pulled from behind as it would stand: down again at once.
      if (over) {
        r.ticks = def.downTicks ?? ROOK_DOWN_TICKS;
        r.falls += 1;
        state.events.push(`rook-retopple:${r.id}`);
        continue;
      }
      // daily-076: pinned under stone it has no room to stand: it lies on.
      if (!rookRoomToStand(state, r, ctx.platforms)) {
        r.ticks = def.downTicks ?? ROOK_DOWN_TICKS;
        continue;
      }
      rise(state, r, ctx.platforms);
      if (guard !== undefined) r.roseAt = state.tick;
      continue;
    }
    if (over) {
      // Pulled over: it stops (a tell is dropped) and tips.
      r.tilt += 1;
      if (r.tilt === 1) state.events.push(`rook-tilt:${r.id}`);
      if (r.mode !== 'walk') {
        r.mode = 'walk';
        r.attack = '';
        r.ticks = 0;
      }
      if (r.tilt >= ROOK_TILT_TICKS) topple(state, r, def, ctx.platforms);
      continue;
    }
    r.tilt = 0;
    if (r.stunTicks > 0) {
      r.stunTicks -= 1;
      if (r.stunTicks === 0) {
        r.wokeAt = state.tick;
        state.events.push(`rook-woke:${r.id}`);
      }
      continue;
    }
    if (r.mode === 'windup') {
      r.ticks -= 1;
      if (r.ticks <= 0) {
        strike(state, r, ctx);
        r.mode = 'rest';
        r.ticks = ROOK_REST_TICKS;
        r.attack = '';
      }
      continue;
    }
    if (r.mode === 'rest') {
      r.ticks -= 1;
      if (r.ticks <= 0) r.mode = 'walk';
      continue;
    }
    const front = anyoneIn(state, frontZone(r));
    if (front || anyoneIn(state, overZone(r))) {
      r.mode = 'windup';
      r.attack = front ? 'front' : 'over';
      r.ticks = ROOK_WINDUP_TICKS;
      state.events.push(`rook-windup:${r.id}:${r.attack}`);
      continue;
    }
    if (def.dormant) continue;
    walk(state, r, def, ctx.platforms);
  }
};

// ---------------------------------------------------------------------------
// Plates and arrows
// ---------------------------------------------------------------------------

/**
 * A lying rook weighs two bodies on a plate whose span holds its block's
 * centre (its floor within 16 px of the plate). A standing one weighs none.
 */
export const rookLoad = (state: SimulationState, sw: SwitchDef): number => {
  if (!state.rooks || sw.enemyWeight === 'none' || sw.enemyWeight === 'fed') {
    return 0;
  }
  // daily-063: a 'tethered' plate takes only tied enemies; a lying rook isn't.
  if (sw.enemyWeight === 'tethered') return 0;
  let load = 0;
  for (const r of state.rooks) {
    const b = rookBlock(r);
    if (!b) continue;
    const cx = b.x + b.w / 2;
    if (cx <= sw.x || cx >= sw.x + sw.width) continue;
    if (Math.abs(r.y - sw.y) > 16) continue;
    load += findDef(state.level, r.id)?.plateWeight ?? ROOK_PLATE_BODIES;
  }
  return load;
};

/**
 * A bow arrow at (x, y): into a standing rook's back it stuns it 60 ticks
 * (the arrow drops back as a pickup); into its shield or a lying rook it
 * snaps. Returns whether a rook took it.
 */
export const rookShotHit = (
  state: SimulationState,
  shot: { kind: ArrowKind; vx: number },
  x: number,
  y: number,
  drop: (kind: ArrowKind, x: number, y: number) => void
): boolean => {
  for (const r of state.rooks ?? []) {
    const b = rookBox(r);
    // Arrows fly after it steps, past the solid it was at the tick's start:
    // its last step behind it counts as its back (else a back shot snaps).
    const step = (findDef(state.level, r.id)?.speed ?? ROOK_SPEED) / 60;
    const pad = r.mode === 'down' ? 0 : step + 1;
    const lo = b.x - (r.facing > 0 ? pad : 0);
    const hi = b.x + b.w + (r.facing < 0 ? pad : 0);
    if (x <= lo || x >= hi || y <= b.y || y >= b.y + b.h) continue;
    if (r.mode !== 'down' && shot.vx * r.facing > 0) {
      if (findDef(state.level, r.id)?.wary) {
        // daily-023: a stun in a row is half as long; a third is shrugged off.
        const near =
          r.stunTicks > 0 || state.tick - r.wokeAt <= ROOK_WARY_TICKS;
        r.stunChain = near ? r.stunChain + 1 : 0;
        if (r.stunChain >= 2) {
          state.events.push(`rook-wary:${r.id}`);
          drop(shot.kind, x, y);
          return true;
        }
      } else {
        r.stunChain = 0;
      }
      r.stunTicks =
        r.stunChain === 1
          ? Math.max(r.stunTicks, ROOK_STUN_TICKS / 2)
          : ROOK_STUN_TICKS;
      if (r.mode !== 'walk') {
        r.mode = 'walk';
        r.attack = '';
        r.ticks = 0;
      }
      state.events.push(`rook-stunned:${r.id}`);
      drop(shot.kind, x, y);
      return true;
    }
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  }
  return false;
};

// ---------------------------------------------------------------------------
// Scripted solutions (`presets.ts`)
// ---------------------------------------------------------------------------

/** What a scripted `waitForRook` waits for. */
export type RookWait = {
  id: string;
  /** Its mode now: `tilt` = pulled over, `stunned` = an arrow in its back. */
  mode?: RookMode | 'tilt' | 'stunned';
  /** Its centre at or past this x, facing `dir` when set. */
  x?: number;
  dir?: -1 | 1;
  /** A taut chain holds it back (true) or doesn't (false). */
  parked?: boolean;
};

/** Whether every condition a `waitForRook` names holds now. */
export const rookWaitDone = (state: SimulationState, w: RookWait): boolean => {
  const r = findRook(state, w.id);
  if (!r) return false;
  if (w.mode === 'stunned' && r.stunTicks <= 0) return false;
  if (w.mode === 'tilt' && r.tilt <= 0) return false;
  if (
    w.mode !== undefined &&
    w.mode !== 'stunned' &&
    w.mode !== 'tilt' &&
    (r.mode !== w.mode ||
      (r.mode !== 'down' && (r.stunTicks > 0 || r.tilt > 0)))
  ) {
    return false;
  }
  if (w.dir !== undefined && r.facing !== w.dir) return false;
  if (w.parked !== undefined && r.parked !== w.parked) return false;
  if (w.x !== undefined && ((w.dir ?? 1) > 0 ? r.x < w.x : r.x > w.x)) {
    return false;
  }
  return true;
};
