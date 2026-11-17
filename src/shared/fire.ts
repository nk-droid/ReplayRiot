import { shockEnemies } from './belfry';
import {
  ARC_NODE_RADIUS,
  chainLive,
  chainSegments,
  dropHeldChain,
} from './chain';
import { GLASS_REGROW_TICKS } from './glass';
import {
  crateRope,
  type LevelDef,
  type PlatformDef,
  type Point,
} from './levels';
import { MITE_HURT_HEIGHT, MITE_WIDTH } from './mites';
import type { ActorState, CrateState, SimulationState } from './simulation';
import { cutGoldFragmentRopeByLine } from './vault';

/**
 * Fire (`plans/mechanics/chain_system.md` §6, `environment_objects.md`;
 * stage 49 introduces it): braziers, hot chains, clock-bomb barrels and
 * breakable walls. Fire never hurts actors.
 *
 * - **Brazier** (`braziers`): a flame zone, lit always, or only while its
 *   `switchId` circuit is on (a bellows plate).
 * - **Hot chain:** a chain (attached or tied) with any segment in a lit
 *   flame for 60 ticks in a row turns hot, and stays hot while it's in the
 *   flame and for 240 ticks after. A held chain is dropped the moment it
 *   turns hot (holders let go); a tied one stays tied and hot. A hot chain
 *   burns through every rope its line crosses: drawbridge ropes, crate ropes
 *   and counterweight lashings. Chains over a pulley count both segments.
 * - **Clock-bomb barrel** (`bombs`): a 40 × 40 Light crate (pushed, hooked,
 *   reeled, weighs plates like a wooden one). Lit by passing through a lit
 *   flame (moving while it touches one: a barrel parked in a cold brazier
 *   doesn't catch when the bellows start), a live (charged) chain hooked to
 *   it, a live arc node touching it or a cannon bolt snapping on it: a
 *   180-tick fuse, then a blast of radius 80 from its centre. The barrel is
 *   gone.
 * - **Blast:** within 80 px (nearest point of each box) it breaks walls and
 *   glass, kills you, shoots echoes, destroys tick mites and stuns
 *   sentinels for 2 s.
 * - **Breakable wall** (`breakables`): solid stone until a blast reaches it;
 *   then gone for the run.
 *
 * Pure function of the run state; + − × ÷ and Math.sqrt only.
 */

/** Consecutive ticks in a lit flame before a chain turns hot. */
export const HOT_HEAT_TICKS = 60;
/** A hot chain stays hot this long after it leaves the flame. */
export const HOT_TICKS = 240;
/** A lit clock-bomb blows this long after it's lit (3 s). */
export const BOMB_FUSE_TICKS = 180;
export const BOMB_SIZE = 40;
/** A blast reaches this far from the barrel's centre. */
export const BLAST_RADIUS = 80;
/** Sentinels caught in a blast are stunned this long. */
export const BLAST_STUN_TICKS = 120;

// Local copies (importing them from simulation.ts would be a module cycle).
const ACTOR_W = 28;
const ACTOR_H = 38;
const DRAWBRIDGE_FALL_TICKS = 72;
const DRAWBRIDGE_THICKNESS = 22;

// ---------------------------------------------------------------------------
// Level fields
// ---------------------------------------------------------------------------

/** A brazier's flame zone (top-left x, y; w × h). */
export type BrazierDef = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Burns only while this circuit is on (a bellows plate). */
  switchId?: string;
};

/** A clock-bomb barrel resting with its top-left at (x, y) (40 × 40). */
export type BombDef = {
  id: string;
  x: number;
  y: number;
};

/** Cracked masonry (top-left x, y; w × h): solid until a blast reaches it. */
export type BreakableDef = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type FireState = {
  /** Consecutive ticks each chain (by id) has had a segment in a lit flame. */
  heat: Record<number, number>;
  /** Ticks each hot chain (by id) stays hot. */
  hot: Record<number, number>;
  /** Fuse ticks left on each lit bomb. */
  fuses: Record<string, number>;
  /** Bombs that have blown (gone from the crates). */
  blown: Record<string, boolean>;
  /** Where each barrel was last tick (a flame lights a barrel on the move). */
  last: Record<string, Point>;
  /** Breakable walls a blast destroyed. */
  broken: Record<string, boolean>;
};

export type FireContext = {
  failRun: (cause: 'blast', reason: string) => void;
  endClone: (ghost: ActorState, fate: 'shot') => void;
};

/** Whether a chamber uses any fire rule (otherwise its state is null). */
export const levelUsesFire = (level: LevelDef): boolean =>
  Boolean(
    level.braziers?.length || level.bombs?.length || level.breakables?.length
  );

export const createFireState = (level: LevelDef): FireState | null => {
  if (!levelUsesFire(level)) return null;
  const last: Record<string, Point> = {};
  for (const b of level.bombs ?? []) last[b.id] = { x: b.x, y: b.y };
  return { heat: {}, hot: {}, fuses: {}, blown: {}, broken: {}, last };
};

/** The barrels as crates (appended after the chamber's own crates). */
export const bombCrates = (level: LevelDef): CrateState[] =>
  (level.bombs ?? []).map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    vy: 0,
    size: BOMB_SIZE,
  }));

/** Whether a crate id is a clock-bomb barrel. */
export const isBomb = (level: LevelDef, id: string): boolean =>
  (level.bombs ?? []).some((b) => b.id === id);

/** Standing breakable walls (solid stone). */
export const breakablePlatforms = (state: SimulationState): PlatformDef[] =>
  (state.level.breakables ?? [])
    .filter((b) => !state.fire?.broken[b.id])
    .map((b) => ({
      id: `breakable-${b.id}`,
      x: b.x,
      y: b.y,
      width: b.w,
      height: b.h,
      style: 'stone' as const,
    }));

export const brazierLit = (state: SimulationState, b: BrazierDef): boolean =>
  !b.switchId || Boolean(state.activeSwitches[b.switchId]);

/** Ticks left hot on a chain (0 if it's cold). */
export const chainHotTicks = (
  state: SimulationState,
  chainId: number
): number => state.fire?.hot[chainId] ?? 0;

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };

/** Whether segment a–b touches a box (Liang–Barsky). */
const segmentTouchesBox = (a: Point, b: Point, box: Box): boolean => {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const axes: Array<[number, number, number, number]> = [
    [a.x, dx, box.x, box.x + box.w],
    [a.y, dy, box.y, box.y + box.h],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (d === 0) {
      if (p < lo || p > hi) return false;
      continue;
    }
    let ta = (lo - p) / d;
    let tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return true;
};

/** Whether segments a–b and c–d cross (or touch). */
const segmentsCross = (a: Point, b: Point, c: Point, d: Point): boolean => {
  const cross = (o: Point, p: Point, q: Point): number =>
    (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0) || d1 === 0 || d2 === 0) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0) || d3 === 0 || d4 === 0) &&
    !(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0)
  );
};

/** The distance from a point to the nearest point of a box. */
const boxDistance = (p: Point, box: Box): number => {
  const cx = Math.max(box.x, Math.min(box.x + box.w, p.x));
  const cy = Math.max(box.y, Math.min(box.y + box.h, p.y));
  const dx = cx - p.x;
  const dy = cy - p.y;
  return Math.sqrt(dx * dx + dy * dy);
};

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const brazierBox = (b: BrazierDef): Box => ({
  x: b.x,
  y: b.y,
  w: b.w,
  h: b.h,
});

// ---------------------------------------------------------------------------
// The fire's turn
// ---------------------------------------------------------------------------

/** A hot chain burns through every rope its line crosses. */
const burnRopes = (
  state: SimulationState,
  segs: Array<[Point, Point]>
): void => {
  const { level } = state;
  const crosses = (p: Point, q: Point): boolean =>
    segs.some(([a, b]) => segmentsCross(a, b, p, q));
  for (const db of level.drawbridges ?? []) {
    const bridge = state.drawbridges[db.id];
    if (bridge?.phase !== 'up') continue;
    const top = {
      x: db.hingeX,
      y: db.y + DRAWBRIDGE_THICKNESS / 2 - db.length,
    };
    if (!crosses(top, db.anchor)) continue;
    bridge.phase = 'falling';
    bridge.ticks = DRAWBRIDGE_FALL_TICKS;
    state.events.push(`rope-cut:${db.id}`);
    state.events.push(`rope-burnt:drawbridge:${db.id}`);
  }
  for (const crate of state.crates) {
    if (!crate.hung) continue;
    const def = level.crates.find((c) => c.id === crate.id);
    const rope = def ? crateRope(def, crate) : null;
    if (!rope) continue;
    for (let k = 1; k < rope.length; k += 1) {
      if (crosses(rope[k - 1]!, rope[k]!)) {
        crate.hung = false;
        state.events.push(`crate-cut:${crate.id}`);
        state.events.push(`rope-burnt:crate:${crate.id}`);
        break;
      }
    }
  }
  const w = state.chain;
  for (const def of level.counterweights ?? []) {
    const st = w?.weights[def.id];
    if (!st?.lashed || !def.lash) continue;
    if (!crosses(def.lash.rope[0], def.lash.rope[1])) continue;
    st.lashed = false;
    state.events.push(`lash-cut:${def.id}`);
    state.events.push(`rope-burnt:lash:${def.id}`);
  }
  cutGoldFragmentRopeByLine(state, crosses);
};

/** Chains in a lit flame heat up; hot ones are dropped, burn ropes, or stun enemies. */
const stepHotChains = (state: SimulationState, fire: FireState): void => {
  const w = state.chain;
  const chains = w?.chains ?? [];
  // Forget chains that are gone.
  const live = new Set(chains.map((c) => c.id));
  for (const key of Object.keys(fire.heat)) {
    if (!live.has(Number(key))) delete fire.heat[Number(key)];
  }
  for (const key of Object.keys(fire.hot)) {
    if (!live.has(Number(key))) delete fire.hot[Number(key)];
  }
  const flames = (state.level.braziers ?? [])
    .filter((b) => brazierLit(state, b))
    .map(brazierBox);
  const hotSegs: Array<[Point, Point]> = [];
  for (const c of [...chains]) {
    if (c.phase !== 'attached' && c.phase !== 'tied') {
      delete fire.heat[c.id];
      continue;
    }
    const segs = chainSegments(state, c);
    const inFlame =
      flames.length > 0 &&
      segs.some(([a, b]) => flames.some((f) => segmentTouchesBox(a, b, f)));
    const heat = inFlame ? (fire.heat[c.id] ?? 0) + 1 : 0;
    fire.heat[c.id] = heat;
    const was = fire.hot[c.id] ?? 0;
    if (inFlame && heat >= HOT_HEAT_TICKS) {
      fire.hot[c.id] = HOT_TICKS;
      if (was <= 0) {
        state.events.push(`chain-hot:${c.id}`);
        // Holders let go of a hot chain; a tied one stays.
        if (c.phase === 'attached') {
          dropHeldChain(state, c);
          continue;
        }
      }
    } else if (was > 0) {
      fire.hot[c.id] = was - 1;
      if (was - 1 <= 0) state.events.push(`chain-cooled:${c.id}`);
    }
    if ((fire.hot[c.id] ?? 0) > 0) {
      burnRopes(state, segs);
      hotSegs.push(...segs);
    }
  }
  if (hotSegs.length > 0) shockEnemies(state, hotSegs, true);
};

/** Whether anything lights this barrel this tick. */
const bombIgnites = (
  state: SimulationState,
  crate: CrateState,
  box: Box,
  moving: boolean
): boolean => {
  const { level } = state;
  for (const b of level.braziers ?? []) {
    if (!moving || !brazierLit(state, b)) continue;
    if (boxesOverlap(box, brazierBox(b))) return true;
  }
  for (const c of state.chain?.chains ?? []) {
    if (
      c.target?.kind === 'crate' &&
      c.target.id === crate.id &&
      chainLive(state, c)
    ) {
      return true;
    }
  }
  for (const n of level.arcNodes ?? []) {
    const live = !n.switchId || Boolean(state.activeSwitches[n.switchId]);
    if (live && boxDistance(n, box) < ARC_NODE_RADIUS) return true;
  }
  // A cannon bolt that snapped on the barrel this tick.
  for (const ev of state.events) {
    if (!ev.startsWith('bolt-snap:')) continue;
    const [, x, y] = ev.split(':');
    const p = { x: Number(x), y: Number(y) };
    if (boxDistance(p, box) <= 2) return true;
  }
  return false;
};

/** A barrel blows: everything within the radius takes the blast. */
const blast = (
  state: SimulationState,
  fire: FireState,
  crate: CrateState,
  ctx: FireContext
): void => {
  const { level } = state;
  const at = { x: crate.x + crate.size / 2, y: crate.y + crate.size / 2 };
  fire.blown[crate.id] = true;
  delete fire.fuses[crate.id];
  state.crates = state.crates.filter((c) => c !== crate);
  state.events.push(
    `bomb-blast:${crate.id}:${Math.round(at.x)}:${Math.round(at.y)}`
  );
  const inReach = (box: Box): boolean => boxDistance(at, box) <= BLAST_RADIUS;
  for (const wall of level.breakables ?? []) {
    if (fire.broken[wall.id] || !inReach(wall)) continue;
    fire.broken[wall.id] = true;
    state.events.push(`wall-broken:${wall.id}`);
  }
  for (const pane of level.platforms) {
    if (pane.style !== 'glass') continue;
    const g = state.glass[pane.id];
    if (!g || g.phase === 'broken') continue;
    if (!inReach({ x: pane.x, y: pane.y, w: pane.width, h: pane.height })) {
      continue;
    }
    g.phase = 'broken';
    g.ticks = GLASS_REGROW_TICKS;
    state.events.push(`glass-break:${pane.id}`);
  }
  const mites = state.mites.filter((m) =>
    inReach({
      x: m.x - MITE_WIDTH / 2,
      y: m.y - MITE_HURT_HEIGHT,
      w: MITE_WIDTH,
      h: MITE_HURT_HEIGHT,
    })
  );
  if (mites.length > 0) {
    state.mites = state.mites.filter((m) => !mites.includes(m));
    for (const m of mites) state.events.push(`mite-destroyed:${m.id}`);
  }
  for (const sen of state.sentinels) {
    const r = sen.radius;
    if (!inReach({ x: sen.x - r, y: sen.y - r, w: r * 2, h: r * 2 })) continue;
    sen.stunTicks = Math.max(sen.stunTicks, BLAST_STUN_TICKS);
    sen.vx = 0;
    state.events.push(`sentinel-stunned:${sen.id}`);
  }
  for (const bdef of level.bombs ?? []) {
    if (
      bdef.id === crate.id ||
      fire.blown[bdef.id] ||
      fire.fuses[bdef.id] !== undefined
    ) {
      continue;
    }
    const other = state.crates.find((c) => c.id === bdef.id);
    if (!other) continue;
    if (!inReach({ x: other.x, y: other.y, w: other.size, h: other.size })) {
      continue;
    }
    fire.fuses[bdef.id] = BOMB_FUSE_TICKS;
    state.events.push(`bomb-lit:${bdef.id}`);
  }
  const actorBox = (a: ActorState): Box => ({
    x: a.x,
    y: a.y,
    w: ACTOR_W,
    h: ACTOR_H,
  });
  for (const g of state.ghosts) {
    if (!g.alive || !inReach(actorBox(g))) continue;
    ctx.endClone(g, 'shot');
    if (!g.alive)
      state.events.push(`clone-shot:${g.ghostIndex}:blast-${crate.id}`);
  }
  if (state.player.alive && inReach(actorBox(state.player))) {
    ctx.failRun('blast', 'Caught in a clock-bomb blast!');
  }
};

/**
 * The fire's turn, once plates and levers are settled: chains heat (and
 * burn ropes), barrels light, fuses run down and blow.
 */
export const stepFire = (state: SimulationState, ctx: FireContext): void => {
  const fire = state.fire;
  if (!fire) return;
  if (state.chain) stepHotChains(state, fire);
  for (const def of state.level.bombs ?? []) {
    if (fire.blown[def.id]) continue;
    const crate = state.crates.find((c) => c.id === def.id);
    if (!crate) continue;
    const box = { x: crate.x, y: crate.y, w: crate.size, h: crate.size };
    const was = fire.last[def.id];
    const moving =
      was !== undefined &&
      (Math.abs(crate.x - was.x) > 0.01 || Math.abs(crate.y - was.y) > 0.01);
    fire.last[def.id] = { x: crate.x, y: crate.y };
    const fuse = fire.fuses[def.id];
    if (fuse === undefined) {
      if (bombIgnites(state, crate, box, moving)) {
        fire.fuses[def.id] = BOMB_FUSE_TICKS;
        state.events.push(`bomb-lit:${def.id}`);
      }
      continue;
    }
    if (fuse > 1) {
      fire.fuses[def.id] = fuse - 1;
      continue;
    }
    blast(state, fire, crate, ctx);
    if (state.status !== 'running') return;
  }
};

/** Fuse ticks left on a lit bomb (null if unlit or blown). */
export const bombFuse = (state: SimulationState, id: string): number | null =>
  state.fire?.fuses[id] ?? null;

/** Whether a breakable wall has been blown down. */
export const wallBroken = (state: SimulationState, id: string): boolean =>
  Boolean(state.fire?.broken[id]);
