import type { SentinelChainState } from './enemyChain';
import type { IceKnock } from './ice';
import type { LevelDef, PlatformDef } from './levels';
import type { RookState } from './rooks';
import type { SentinelState, SimulationState } from './simulation';

/**
 * daily-076 · Frozen Menagerie: enemies on ice skate until something stops
 * them (`LevelDef.skatingEnemies`; chambers without it are untouched).
 *
 * - **Hounds.** A gear hound's charge doesn't run down while its floor is
 *   ice: it keeps 300 px/s until it hits something (iron or stone dazes it,
 *   wood smashes, an edge drops it, `hounds.ts`). On stone the 60-tick
 *   clock runs again.
 * - **Heavy Arrows.** One that meets a hound or sentinel standing on ice
 *   stuns it as a Stun Arrow does (2 s, the same diminishing returns) and
 *   throws it along the ice (`ice.ts` knockback) past the ends of its band,
 *   until a wall, a crate or a statue stops it flush. Thrown off a floor's
 *   edge it falls.
 * - **Rooks.** A rook toppled on ice skates toward the pull at 240 px/s
 *   (its block, and its centre with it) until it meets stone or iron, a
 *   crate, a body (you, an echo, a statue), another rook, a floor that
 *   isn't ice or a floor's edge. When its time is up it stands only where
 *   there's room for its 80 px body: pinned under stone, it lies on.
 *
 * Pure state, stepped once a tick with + − × ÷ only (this module imports
 * types alone, so `rooks.ts`, `hounds.ts`, `ice.ts` and `heavyArrow.ts`
 * may call it without a module cycle).
 */

const DT = 1 / 60;
const EPS = 0.01;
// Local copies (importing them would be a module cycle).
const ACTOR_W = 28;
const ACTOR_H = 38;
const ROOK_W = 48;
const ROOK_H = 80;
const LYING_W = 80;
const LYING_H = 40;
const SENTINEL_ARROW_STUN_TICKS = 120;
const STUN_CHAIN_WINDOW = 120;

/** A toppled rook's skate speed toward the pull (px/s). */
export const ROOK_SKATE_SPEED = 240;

export const levelSkates = (level: LevelDef): boolean =>
  Boolean(level.skatingEnemies);

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Stone a skater meets side-on (not ledges, glass for some, mite backs). */
const isWall = (p: PlatformDef): boolean =>
  p.style !== 'ledge' && !p.solidFor && !p.id.startsWith('mite-');

/** Whether the floor under a sentinel's centre is ice. */
const sentinelOnIce = (
  platforms: readonly PlatformDef[],
  sen: SentinelState
): boolean =>
  platforms.some(
    (p) =>
      p.surface === 'ice' &&
      sen.x >= p.x &&
      sen.x <= p.x + p.width &&
      p.y >= sen.y &&
      p.y <= sen.y + sen.radius + 8
  );

/** A floor right under a sentinel's middle (as `hounds.ts` finds it). */
const sentinelFloor = (
  platforms: readonly PlatformDef[],
  sen: SentinelState
): boolean => {
  const bottom = sen.y + sen.radius;
  return platforms.some(
    (p) =>
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      sen.x >= p.x &&
      sen.x <= p.x + p.width &&
      p.y >= bottom - 2 &&
      p.y <= bottom + 24
  );
};

// ---------------------------------------------------------------------------
// Hounds
// ---------------------------------------------------------------------------

/** A skating chamber's hound on ice: its charge clock doesn't run. */
export const houndSkates = (
  state: SimulationState,
  sen: SentinelState,
  platforms: readonly PlatformDef[]
): boolean => levelSkates(state.level) && sentinelOnIce(platforms, sen);

/**
 * A Heavy Arrow meets a sentinel or hound on ice in a skating chamber: it is
 * stunned as by a Stun Arrow (2 s; one within 2 s of its last wake lasts
 * half, a third is shrugged off). Returns whether the throw skates it.
 */
export const skateHeavyHit = (
  state: SimulationState,
  sen: SentinelState
): boolean => {
  if (!levelSkates(state.level)) return false;
  if (!sentinelOnIce(state.level.platforms, sen)) return false;
  sen.stunChain =
    state.tick - sen.wokeAt <= STUN_CHAIN_WINDOW ? sen.stunChain + 1 : 0;
  if (sen.stunChain >= 2) {
    state.events.push(`sentinel-wary:${sen.id}`);
    return true;
  }
  sen.stunTicks =
    sen.stunChain === 1
      ? Math.max(sen.stunTicks, SENTINEL_ARROW_STUN_TICKS / 2)
      : SENTINEL_ARROW_STUN_TICKS;
  sen.vx = 0;
  sen.growlTicks = 0;
  sen.alerted = false;
  sen.distractedByGhost = false;
  if (sen.hound) {
    sen.hound.mode = 'patrol';
    sen.hound.ticks = 0;
    sen.hound.leashed = false;
  }
  state.events.push(`sentinel-stunned:${sen.id}`);
  return true;
};

/** Thrown off a floor's edge, it falls (the dragged-sentinel fall). */
const dropOffEdge = (state: SimulationState, sen: SentinelState): void => {
  const ch: SentinelChainState = sen.chained ?? {
    displaced: false,
    leashes: [],
    straining: false,
    falling: false,
    vy: 0,
    gone: false,
  };
  ch.displaced = true;
  sen.chained = ch;
  state.events.push(`hound-off-edge:${sen.id}`);
};

/**
 * One tick of a Heavy Arrow's throw on a sentinel in a skating chamber
 * (`ice.ts` `stepKnocks`): on ice it keeps its speed, off ice it runs out
 * after 80 px, it isn't held to its band, and a wall, crate or statue stops
 * it flush. Returns whether the throw goes on.
 */
export const skateKnock = (
  state: SimulationState,
  sen: SentinelState,
  k: IceKnock,
  platforms: readonly PlatformDef[]
): boolean => {
  const onIce = sentinelOnIce(platforms, sen);
  const step = k.vx * DT;
  const move = onIce
    ? step
    : Math.sign(step) * Math.min(k.left, Math.abs(step));
  if (move === 0) return false;
  const r = sen.radius;
  const top = sen.y - r + 4;
  const h = 2 * r - 8;
  let nx = sen.x + move;
  let hit = false;
  const meet = (b: Box): void => {
    if (b.y >= top + h || b.y + b.h <= top) return;
    if (move > 0) {
      if (b.x >= sen.x + r - EPS && b.x < nx + r) {
        nx = b.x - r;
        hit = true;
      }
    } else {
      const face = b.x + b.w;
      if (face <= sen.x - r + EPS && face > nx - r) {
        nx = face + r;
        hit = true;
      }
    }
  };
  for (const p of platforms) {
    if (isWall(p)) meet({ x: p.x, y: p.y, w: p.width, h: p.height });
  }
  const deep = Math.max(540, state.level.height ?? 540);
  for (const c of state.crates) {
    if (c.y < deep) meet({ x: c.x, y: c.y, w: c.size, h: c.size });
  }
  for (const g of state.ghosts) {
    if (g.fate === 'petrified')
      meet({ x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H });
  }
  const moved = nx - sen.x;
  sen.x = nx;
  if (!onIce) k.left -= Math.abs(moved);
  if (hit) {
    state.events.push(`hound-skate-stop:${sen.id}`);
    return false;
  }
  if (!sentinelFloor(platforms, sen)) {
    dropOffEdge(state, sen);
    return false;
  }
  return k.left > EPS;
};

// ---------------------------------------------------------------------------
// Rooks
// ---------------------------------------------------------------------------

/** Whether every floor under [x0, x1] at height y is ice (and one is). */
const allIce = (
  platforms: readonly PlatformDef[],
  x0: number,
  x1: number,
  y: number
): boolean => {
  let ice = false;
  for (const p of platforms) {
    if (x1 <= p.x + EPS || x0 >= p.x + p.width - EPS) continue;
    if (Math.abs(p.y - y) > 0.5 || p.solidFor) continue;
    if (p.surface !== 'ice') return false;
    ice = true;
  }
  return ice;
};

/** The ice floor under the point (x, y), or undefined. */
const iceAt = (
  platforms: readonly PlatformDef[],
  x: number,
  y: number
): PlatformDef | undefined =>
  platforms.find(
    (p) =>
      p.surface === 'ice' &&
      !p.solidFor &&
      Math.abs(p.y - y) <= 0.5 &&
      x >= p.x &&
      x <= p.x + p.width
  );

/**
 * Called as a rook topples (`rooks.ts`): lying on ice in a skating chamber,
 * it skates off toward the pull (behind it).
 */
export const startRookSkate = (
  state: SimulationState,
  r: RookState,
  platforms: readonly PlatformDef[]
): void => {
  if (!levelSkates(state.level) || r.blockX === null) return;
  if (!allIce(platforms, r.blockX, r.blockX + LYING_W, r.y)) return;
  r.slideVx = -r.facing * ROOK_SKATE_SPEED;
  state.events.push(`rook-skate:${r.id}`);
};

/**
 * One tick of a toppled rook's skate: its block (and centre) move toward
 * the pull and stop dead at what they meet.
 */
export const stepRookSkate = (
  state: SimulationState,
  r: RookState,
  platforms: readonly PlatformDef[]
): void => {
  const v = r.slideVx ?? 0;
  if (v === 0 || r.blockX === null) return;
  const x0 = r.blockX;
  const b: Box = { x: x0, y: r.y - LYING_H, w: LYING_W, h: LYING_H };
  let to = x0 + v * DT;
  let stopped = false;
  const worldW = Math.max(960, state.level.width ?? 960);
  if (to < 0) {
    to = 0;
    stopped = true;
  } else if (to + LYING_W > worldW) {
    to = worldW - LYING_W;
    stopped = true;
  }
  const meet = (o: Box): void => {
    if (o.y >= b.y + b.h - 0.5 || o.y + o.h <= b.y + 0.5) return;
    if (v > 0) {
      if (o.x >= x0 + LYING_W - EPS && o.x < to + LYING_W) {
        to = o.x - LYING_W;
        stopped = true;
      }
    } else {
      const face = o.x + o.w;
      if (face <= x0 + EPS && face > to) {
        to = face;
        stopped = true;
      }
    }
  };
  const own = `rook-${r.id}`;
  for (const p of platforms) {
    if (!isWall(p) || p.id === own) continue;
    meet({ x: p.x, y: p.y, w: p.width, h: p.height });
  }
  const deep = Math.max(540, state.level.height ?? 540);
  for (const c of state.crates) {
    if (c.y < deep) meet({ x: c.x, y: c.y, w: c.size, h: c.size });
  }
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    meet({ x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H });
  }
  // It keeps to ice: it stops where a floor that isn't ice begins, and at a
  // floor's edge.
  for (const p of platforms) {
    if (Math.abs(p.y - r.y) > 0.5 || p.solidFor || p.surface === 'ice') {
      continue;
    }
    if (v < 0 && p.x + p.width > to + EPS && p.x + p.width <= x0 + EPS) {
      to = p.x + p.width;
      stopped = true;
    } else if (v > 0 && p.x < to + LYING_W - EPS && p.x >= x0 + LYING_W - EPS) {
      to = p.x - LYING_W;
      stopped = true;
    }
  }
  const lead = v < 0 ? to : to + LYING_W;
  if (!iceAt(platforms, lead, r.y)) {
    const under = iceAt(platforms, v < 0 ? x0 : x0 + LYING_W, r.y);
    if (under) to = v < 0 ? under.x : under.x + under.width - LYING_W;
    else to = x0;
    stopped = true;
  }
  // Riders aren't carried: the block slides out from under them.
  r.x += to - x0;
  r.blockX = to;
  if (stopped) {
    r.slideVx = 0;
    state.events.push(`rook-skate-stop:${r.id}:${Math.round(to)}`);
  }
};

/**
 * Whether a lying rook has room to stand at its centre (skating chambers):
 * no stone in its 48 × 80 body but its own block.
 */
export const rookRoomToStand = (
  state: SimulationState,
  r: RookState,
  platforms: readonly PlatformDef[]
): boolean => {
  if (!levelSkates(state.level)) return true;
  const body: Box = {
    x: r.x - ROOK_W / 2,
    y: r.y - ROOK_H,
    w: ROOK_W,
    h: ROOK_H,
  };
  const own = `rook-${r.id}`;
  return !platforms.some(
    (p) =>
      isWall(p) &&
      p.id !== own &&
      overlaps(body, { x: p.x, y: p.y, w: p.width, h: p.height })
  );
};
