import { tearHeldChain, type ChainState } from './chain';
import { turnCos, turnSin } from './fields';
import type { PlatformDef, Point } from './levels';
import type { ActorState, ShotState, SimulationState } from './simulation';

/**
 * Magnetism (`plans/mechanics/chain_system.md` §6, `engine_dependencies.md`
 * §5; first used by stage 51's Magnet Prior). A magnet pulses: it
 * **attracts** (iron leans toward it) or **repels** (iron flies from it).
 * Only iron feels it: arrows (iron heads), iron crates and the Gaol Chain.
 * Wood, stone and bodies don't. Whatever runs a magnet (a boss module)
 * describes its field each tick as a `MagnetField` and calls these rules:
 *
 * - **Crates** (`stepMagnetCrates`): a free iron crate whose centre is
 *   within `fieldPx` (in x) of the field is pulled toward it, gaining
 *   `accel` px/s a tick up to `max`, or flung away at `repel` px/s. Out of
 *   the field (or in neutral) a sliding crate slows by `friction` px/s a
 *   tick. A sliding crate stops at walls, other crates and the magnet's
 *   body (an impact, reported with its speed) and, under a hovering magnet,
 *   at its x. Moving at `lethal` px/s or more it kills whoever it hits; any
 *   slower, a body stops it. Riders on top ride along. **A tied crate
 *   holds**: a crate with a tied chain on it never moves.
 * - **Chains** (`tearUntiedChains`): while a pulse is on, every untied
 *   chain (a flying hook, or one held on its target) with either end in the
 *   field is torn away: it zips back to its holder (`chain.ts`). **Tied
 *   chains hold.**
 * - **Arrows** (`magnetSteer`): within `steerPx` of the pole, attract turns
 *   an arrow toward it by at most `steerDegPerTick` a tick (its speed
 *   unchanged); repel points it straight away.
 * - **Grounding rods** (`LevelDef.groundRods`, `groundRodsHeld`): a copper
 *   rod on a plate, held while a live body stands on the plate (crates and
 *   statues don't count). The boss decides what holding every rod does.
 *
 * Pure functions of the run's state with deterministic maths (turnSin and
 * Math.sqrt), stepped once per 60 Hz tick, so replays match the server.
 */

export type MagnetPolarity = 'neutral' | 'attract' | 'repel';

type Box = { x: number; y: number; w: number; h: number };

/** A copper grounding rod on its plate (`LevelDef.groundRods`). */
export type GroundRodDef = {
  id: string;
  /** The rod's foot: its centre x, and the plate's surface (floor y). */
  x: number;
  y: number;
  /** The plate under it, centred on the rod (default 32). */
  plateWidth?: number;
};

/** How a field pushes iron crates (px/s, and px/s per tick). */
export type MagnetCrateForce = {
  /** Attract: speed gained toward the magnet each tick, up to `max`. */
  accel: number;
  max: number;
  /** Repel: crates are flung away at this speed. */
  repel: number;
  /** Undriven, a sliding crate loses this much speed a tick. */
  friction: number;
  /** A crate this fast kills whoever it hits. */
  lethal: number;
};

/** A magnet's field this tick, as the module running it describes it. */
export type MagnetField = {
  /** Crates and chains feel it within `fieldPx` of this x. */
  x: number;
  polarity: MagnetPolarity;
  fieldPx: number;
  /** Arrows feel it within `steerPx` of its pole (the weak point). */
  pole: Point;
  steerPx: number;
  steerDegPerTick: number;
  crate: MagnetCrateForce;
  /** Its body: solid to crates (an impact). */
  body?: Box | null;
  /** A hovering magnet: attracted crates stop under it, at this x. */
  hover?: boolean;
  /**
   * Daily 48's half-field: it reaches only this side of `x` (−1 west, 1
   * east). Crates, chain ends and arrows on the other side are left alone.
   */
  side?: -1 | 1;
};

/** Whether a point's x is on the field's side (always, for a whole field). */
const onSide = (field: Pick<MagnetField, 'x' | 'side'>, x: number): boolean =>
  field.side === undefined || (x - field.x) * field.side > 0;

/** Each iron crate's slide (px/s, + east). */
export type MagnetCrates = Record<string, number>;

/** A crate that ran into the magnet's body this tick. */
export type MagnetImpact = { crateId: string; speed: number };

export type MagnetContext = {
  actorWidth: number;
  actorHeight: number;
  /** A sliding crate hit this body hard enough to kill it. */
  crush: (actor: ActorState, crateId: string) => void;
};

const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ── Crates ────────────────────────────────────────────────────────────────

/** Whether a crate is iron that a magnet can move (not bolted or hung). */
export const magneticCrate = (state: SimulationState, id: string): boolean => {
  const def = state.level.crates.find((c) => c.id === id);
  const crate = state.crates.find((c) => c.id === id);
  return (
    def?.material === 'iron' && !def.fixed && crate !== undefined && !crate.hung
  );
};

/** A tied chain holds this crate (it obeys no pulse). */
export const crateTiedDown = (state: SimulationState, id: string): boolean =>
  (state.chain?.chains ?? []).some(
    (c) =>
      c.phase === 'tied' && c.target?.kind === 'crate' && c.target.id === id
  );

/** Whether a crate's centre is inside the field (in x). */
export const crateInField = (
  field: Pick<MagnetField, 'x' | 'fieldPx' | 'side'>,
  crate: { x: number; size: number }
): boolean =>
  Math.abs(crate.x + crate.size / 2 - field.x) <= field.fieldPx &&
  onSide(field, crate.x + crate.size / 2);

/**
 * Pulls, flings and slides the field's iron crates one tick. Returns the
 * crates that hit the magnet's body (and how fast). `vx` is the caller's
 * record of each crate's slide; it keeps it from tick to tick.
 */
export const stepMagnetCrates = (
  state: SimulationState,
  field: MagnetField,
  vx: MagnetCrates,
  platforms: readonly PlatformDef[],
  ctx: MagnetContext
): MagnetImpact[] => {
  const impacts: MagnetImpact[] = [];
  const W = ctx.actorWidth;
  const H = ctx.actorHeight;
  for (const crate of state.crates) {
    if (!magneticCrate(state, crate.id)) {
      delete vx[crate.id];
      continue;
    }
    // A half-field moves only its own side's crates (the other half's call does the rest).
    if (!onSide(field, crate.x + crate.size / 2)) continue;
    const before = vx[crate.id] ?? 0;
    let v = before;
    const s = crate.size;
    const cx = crate.x + s / 2;
    const driven = field.polarity !== 'neutral' && crateInField(field, crate);
    if (crateTiedDown(state, crate.id)) {
      v = 0;
    } else if (driven && field.polarity === 'attract') {
      const gap = field.x - cx;
      if (field.hover && Math.abs(gap) < 0.5) {
        v = 0;
      } else {
        const dir = gap > 0 ? 1 : -1;
        v = Math.max(
          -field.crate.max,
          Math.min(field.crate.max, v + dir * field.crate.accel)
        );
      }
    } else if (driven && field.polarity === 'repel') {
      v = (cx >= field.x ? 1 : -1) * field.crate.repel;
    } else if (v !== 0) {
      const slower = Math.max(0, Math.abs(v) - field.crate.friction);
      v = slower === 0 ? 0 : v > 0 ? slower : -slower;
    }
    vx[crate.id] = v;
    if (v === 0) continue;

    const dir = v > 0 ? 1 : -1;
    const toCentre = Math.abs(field.x - cx);
    const hovering = field.hover && driven && field.polarity === 'attract';
    // Under a hovering magnet an attracted crate stops at its x.
    const move = hovering
      ? Math.min(Math.abs(v) / 60, toCentre)
      : Math.abs(v) / 60;
    // The gap to a box ahead of it (Infinity: not in its way).
    const ahead = (b: Box): number => {
      if (crate.y + s - 4 <= b.y || crate.y + 4 >= b.y + b.h) return Infinity;
      const gap = dir > 0 ? b.x - (crate.x + s) : crate.x - (b.x + b.w);
      return gap < -0.01 ? Infinity : Math.max(0, gap);
    };
    let stop = Infinity;
    let stopBy: string = 'wall';
    const block = (gap: number, by: 'wall' | 'body'): void => {
      if (gap < stop) {
        stop = gap;
        stopBy = by;
      }
    };
    for (const p of platforms) {
      if (p.style === 'ledge' || p.solidFor) continue;
      block(ahead({ x: p.x, y: p.y, w: p.width, h: p.height }), 'wall');
    }
    for (const c of state.crates) {
      if (c !== crate)
        block(ahead({ x: c.x, y: c.y, w: c.size, h: c.size }), 'wall');
    }
    if (field.body) block(ahead(field.body), 'body');
    const worldW = Math.max(960, state.level.width ?? 960);
    block(dir > 0 ? worldW - 25 - (crate.x + s) : crate.x - 25, 'wall');
    // Bodies in its way: crushed if it's fast, else they stop it.
    const fast = Math.abs(v) >= field.crate.lethal;
    const actors = [state.player, ...state.ghosts];
    const riders = actors.filter(
      (a) =>
        a.alive &&
        a.onGround &&
        Math.abs(a.y + H - crate.y) <= 1 &&
        a.x + W > crate.x + 2 &&
        a.x < crate.x + s - 2
    );
    for (const a of actors) {
      if (riders.includes(a)) continue;
      const statue = !a.alive && a.fate === 'petrified';
      if (!a.alive && !statue) continue;
      const box = { x: a.x, y: a.y, w: W, h: H };
      const reach = Math.min(move, stop);
      const sweep = {
        x: dir > 0 ? crate.x : crate.x - reach,
        y: crate.y + 4,
        w: s + reach,
        h: s - 8,
      };
      if (!overlaps(sweep, box)) continue;
      if (fast && a.alive) ctx.crush(a, crate.id);
      else block(ahead(box), 'wall');
    }
    const step = Math.min(move, stop);
    if (step > 0) {
      crate.x += dir * step;
      for (const a of riders) if (a.alive) a.x += dir * step;
    }
    if (stop < move) {
      // It ran into something and stops dead.
      // Only a crate that was already sliding hits hard (one resting
      // against the body just leans on it).
      if (stopBy === 'body' && before !== 0) {
        impacts.push({ crateId: crate.id, speed: Math.abs(v) });
      }
      vx[crate.id] = 0;
    } else if (hovering && step >= toCentre - 1e-9) {
      vx[crate.id] = 0;
    }
  }
  return impacts;
};

// ── Chains ────────────────────────────────────────────────────────────────

/** Whether a point is in the field (in x). */
const inField = (field: MagnetField, p: Point | null): boolean =>
  p !== null && Math.abs(p.x - field.x) <= field.fieldPx && onSide(field, p.x);

/**
 * A pulse tears every untied chain with an end in the field: a flying hook
 * is knocked back and a held one ripped off its target. Each zips home to
 * its holder. Tied chains hold. Returns the torn chains.
 */
export const tearUntiedChains = (
  state: SimulationState,
  field: MagnetField,
  hand: (c: ChainState) => Point | null,
  end: (c: ChainState) => Point | null
): ChainState[] => {
  if (field.polarity === 'neutral' || !state.chain) return [];
  const torn: ChainState[] = [];
  for (const c of [...state.chain.chains]) {
    if (c.phase !== 'flying' && c.phase !== 'attached') continue;
    const tip = c.phase === 'flying' ? { x: c.x, y: c.y } : end(c);
    if (!inField(field, hand(c)) && !inField(field, tip)) continue;
    tearHeldChain(state, c);
    torn.push(c);
  }
  return torn;
};

// ── Arrows ────────────────────────────────────────────────────────────────

const steerCache = new Map<number, { cos: number; sin: number }>();
const steerTurn = (deg: number): { cos: number; sin: number } => {
  let t = steerCache.get(deg);
  if (!t) {
    t = { cos: turnCos(deg / 360), sin: turnSin(deg / 360) };
    steerCache.set(deg, t);
  }
  return t;
};

/**
 * The field's pull on one arrow this tick: within `steerPx` of the pole,
 * attract turns it toward the pole by at most `steerDegPerTick`; repel
 * points it straight away. Returns what it did.
 */
export const magnetSteer = (
  field: MagnetField,
  shot: ShotState
): 'steered' | 'flung' | null => {
  if (field.polarity === 'neutral' || !onSide(field, shot.x)) return null;
  const dx = field.pole.x - shot.x;
  const dy = field.pole.y - shot.y;
  const d = len(dx, dy);
  if (d > field.steerPx || d < 1e-6) return null;
  const speed = len(shot.vx, shot.vy);
  if (speed < 1e-6) return null;
  const tx = dx / d;
  const ty = dy / d;
  if (field.polarity === 'repel') {
    shot.vx = -tx * speed;
    shot.vy = -ty * speed;
    return 'flung';
  }
  const ux = shot.vx / speed;
  const uy = shot.vy / speed;
  const turn = steerTurn(field.steerDegPerTick);
  if (ux * tx + uy * ty >= turn.cos) {
    shot.vx = tx * speed;
    shot.vy = ty * speed;
    return 'steered';
  }
  const sign = ux * ty - uy * tx >= 0 ? 1 : -1;
  const nx = ux * turn.cos - sign * uy * turn.sin;
  const ny = sign * ux * turn.sin + uy * turn.cos;
  const n = len(nx, ny);
  shot.vx = (nx / n) * speed;
  shot.vy = (ny / n) * speed;
  return 'steered';
};

/**
 * Whether an arrow's flight this tick (from where it was to where it is)
 * passed within `r` of a point. Call it before steering changes its speed.
 */
export const shotPassedWithin = (
  shot: ShotState,
  p: Point,
  r: number
): boolean => {
  const sx = shot.vx / 60;
  const sy = shot.vy / 60;
  const ax = shot.x - sx;
  const ay = shot.y - sy;
  const l2 = sx * sx + sy * sy;
  const k =
    l2 > 0
      ? Math.max(0, Math.min(1, ((p.x - ax) * sx + (p.y - ay) * sy) / l2))
      : 1;
  const qx = ax + k * sx - p.x;
  const qy = ay + k * sy - p.y;
  return qx * qx + qy * qy <= r * r;
};

// ── Grounding rods ────────────────────────────────────────────────────────

/** Default plate under a grounding rod. */
export const GROUND_PLATE_WIDTH = 32;

/** The live body standing on a rod's plate, or null. */
export const groundRodHolder = (
  state: SimulationState,
  rod: GroundRodDef,
  actorWidth: number,
  actorHeight: number
): ActorState | null => {
  const half = (rod.plateWidth ?? GROUND_PLATE_WIDTH) / 2;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive || !a.onGround) continue;
    const cx = a.x + actorWidth / 2;
    if (Math.abs(a.y + actorHeight - rod.y) > 2) continue;
    if (cx >= rod.x - half - 4 && cx <= rod.x + half + 4) return a;
  }
  return null;
};

/** Whether every one of these rods has a live body on its plate. */
export const groundRodsHeld = (
  state: SimulationState,
  ids: readonly string[],
  actorWidth: number,
  actorHeight: number
): boolean =>
  ids.length > 0 &&
  ids.every((id) => {
    const rod = (state.level.groundRods ?? []).find((r) => r.id === id);
    return (
      rod !== undefined &&
      groundRodHolder(state, rod, actorWidth, actorHeight) !== null
    );
  });
