import { leashAllows, type SentinelChainState } from './enemyChain';
import type { LevelDef, PlatformDef, SentinelDef } from './levels';
import type {
  ActorState,
  CrateState,
  SentinelState,
  SimulationState,
} from './simulation';
import { houndSkates } from './skating';

/**
 * Gear hounds (stage 78, `plans/mechanics/enemies.md` §4 and §10): low
 * clockwork wolves that see along a forward cone, growl, then charge in a
 * straight line, smashing wood and dazing themselves on iron and stone.
 *
 * A hound is a sentinel (`LevelDef.sentinels`) with a `hound` entry, so the
 * chain (hook at the collar, Medium/Light weight, tethers, the 4 s gnaw),
 * Stun Arrows (2 s, diminishing returns), plate weight, falls, portals and
 * the leap onto passes above its lane (`stepHoundLeap`) all come from the
 * sentinel code. This module is its own move instead of the sentinel's
 * chase: `stepHound`, called from the sentinel loop in `simulation.ts`.
 *
 * - Patrol at its speed (140) inside its band, turning at the band's ends,
 *   at walls, crates and stone it walks into, and at a floor's edge. Out of
 *   its band (after a charge) it walks back.
 * - Sight: a forward cone 240 px long, ±20°, centre to centre. Only stone
 *   (walls, floors, ceilings) blocks it; crates, glass and stalled echoes
 *   don't. It sees you and clean echoes, never corrupted ones (a stalled
 *   echo is stone to it, not a target).
 * - Seeing someone, it growls 30 ticks, then charges 300 px/s for 60 ticks
 *   the way it faces (past its band), then recovers 60 ticks.
 * - A charge smashes wooden crates (and anything stacked on them) and runs
 *   on. Iron or stone crates, statues, stalled echoes and walls stop it
 *   flush: it is dazed 90 ticks (asleep to everything else: harmless, Light
 *   on a chain, a body on a plate). Off a floor's edge it falls.
 * - On a chain: a charge that reaches the chain's length stops dead there
 *   (it strains), and it gnaws free only while it strains (`chain.ts`).
 * - It ignores corrupted echoes completely: no sight, no leap, no bite.
 *
 * Every rule is a pure function of the run's state, so echoes and the
 * server replay it exactly.
 */

/** Patrol speed (px/s) and body radius of a gear hound. */
export const HOUND_SPEED = 140;
export const HOUND_RADIUS = 22;
/** Its sight cone: 240 px, ±20° (tan 20°). */
export const HOUND_SIGHT = 240;
export const HOUND_SIGHT_SLOPE = 0.36397023426620234;
/** Growl before a charge (the tell), the charge, and the recovery after. */
export const HOUND_GROWL_TICKS = 30;
export const HOUND_CHARGE_SPEED = 300;
export const HOUND_CHARGE_TICKS = 60;
export const HOUND_RECOVER_TICKS = 60;
/** A charge into iron, stone, a stalled echo or a wall dazes it 1.5 s. */
export const HOUND_DAZE_TICKS = 90;
/** Its leap onto passes above its lane (`stepHoundLeap`). */
export const HOUND_LEAP = { up: 120, across: 200 } as const;

const DT = 1 / 60;
const ACTOR_W = 28;
const ACTOR_H = 38;

/** A gear hound's own settings (`SentinelDef.hound`). */
export type HoundDef = {
  /** The way it faces at the start (default −1, west, like a sentinel). */
  dir?: 1 | -1;
  /**
   * daily-055: a braced hound. A Stun or Heavy Arrow that meets it before
   * flying this far (px) glances off its plating and snaps (`houndGlances`):
   * only a long shot stuns or throws it. Unset: any arrow does.
   */
  minFlight?: number;
};

/** daily-055: a braced hound shrugs off an arrow that flew only `travelled` px. */
export const houndGlances = (
  level: LevelDef,
  id: string,
  travelled: number
): boolean => {
  const min = level.sentinels.find((d) => d.id === id)?.hound?.minFlight;
  return min !== undefined && travelled < min;
};

export type HoundMode = 'patrol' | 'growl' | 'charge' | 'recover';

/** A gear hound's running state (`SentinelState.hound`). */
export type HoundRun = {
  mode: HoundMode;
  /** Ticks left in a growl, charge or recovery. */
  ticks: number;
  facing: 1 | -1;
  /** The last tick its move ran: a gap means it slept, leapt or fell. */
  lastTick: number;
  /** Its current sleep is a daze from a hard hit (not an arrow or meal). */
  dazed: boolean;
  /** What it growled at: 'p' (you) or 'g<i>' (an echo), '' none. */
  target: string;
  /** Its charge hit the chain's length (drawn red). */
  leashed: boolean;
};

/**
 * A gear hound for a chamber's `sentinels`: `y` is the floor it stands on
 * (its centre is 22 px above). Patrol 140 px/s, leap 120 up / 200 across.
 */
export const gearHound = (def: {
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  dir?: 1 | -1;
  speed?: number;
}): SentinelDef => ({
  id: def.id,
  look: 'gear-hound',
  x: def.x,
  y: def.y - HOUND_RADIUS,
  minX: def.minX,
  maxX: def.maxX,
  speed: def.speed ?? HOUND_SPEED,
  radius: HOUND_RADIUS,
  leap: { ...HOUND_LEAP },
  hound: def.dir ? { dir: def.dir } : {},
});

/** Gives every hound its running state (`createInitialSimulation`). */
export const initHounds = (
  defs: readonly SentinelDef[],
  sentinels: SentinelState[]
): void => {
  defs.forEach((d, i) => {
    const sen = sentinels[i];
    if (!d.hound || !sen) return;
    const facing = d.hound.dir ?? -1;
    sen.vx = facing * sen.speed;
    sen.hound = {
      mode: 'patrol',
      ticks: 0,
      facing,
      lastTick: -2,
      dazed: false,
      target: '',
      leashed: false,
    };
  });
};

/** The way a hound (or a sentinel, by its motion) faces. */
export const houndFacing = (sen: SentinelState): 1 | -1 =>
  sen.hound ? sen.hound.facing : sen.vx > 0 ? 1 : -1;

/** Its move ran last tick (no sleep, leap or fall in between). */
const houndAwake = (state: SimulationState, sen: SentinelState): boolean =>
  sen.hound !== undefined && sen.hound.lastTick === state.tick - 1;

/**
 * Whether a hound may start or keep a leap check this tick: only while it
 * patrols (never mid-growl, charge or recovery). Sentinels always may.
 */
export const houndLeapReady = (
  state: SimulationState,
  sen: SentinelState
): boolean =>
  !sen.hound || sen.hound.mode === 'patrol' || !houndAwake(state, sen);

/** Hounds never see, leap at or bite a corrupted echo. */
export const houndIgnores = (sen: SentinelState, a: ActorState): boolean =>
  sen.hound !== undefined && a.isGhost && a.strain !== 'none';

/** Ahead of a hound (sentinels see both ways). */
export const houndAhead = (sen: SentinelState, a: ActorState): boolean =>
  !sen.hound || (a.x + ACTOR_W / 2 - sen.x) * sen.hound.facing > 0;

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const platBox = (p: PlatformDef): Box => ({
  x: p.x,
  y: p.y,
  w: p.width,
  h: p.height,
});

/** Stone a hound walks or charges into (ledges, mite backs aside). */
const isWall = (p: PlatformDef): boolean =>
  p.style !== 'ledge' && !p.solidFor && !p.id.startsWith('mite-');

/** Stone that blocks its sight: walls, not glass or a stalled echo. */
const blocksSight = (p: PlatformDef): boolean =>
  isWall(p) && p.style !== 'glass' && !p.id.startsWith('stall-');

/** Does the segment a→b pass through the box's inside? (slab test) */
const segmentHits = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  b: Box
): boolean => {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const axes: Array<[number, number, number, number]> = [
    [dx, ax, b.x, b.x + b.w],
    [dy, ay, b.y, b.y + b.h],
  ];
  for (const [d, a, lo, hi] of axes) {
    if (d === 0) {
      if (a <= lo || a >= hi) return false;
      continue;
    }
    let ta = (lo - a) / d;
    let tb = (hi - a) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 >= t1) return false;
  }
  return true;
};

/** Whether a hound sees an actor in its forward cone (stone blocks). */
export const houndSees = (
  sen: SentinelState,
  a: ActorState,
  facing: 1 | -1,
  platforms: readonly PlatformDef[]
): boolean => {
  const ax = a.x + ACTOR_W / 2;
  const ay = a.y + ACTOR_H / 2;
  const fwd = (ax - sen.x) * facing;
  if (fwd <= 0) return false;
  const dy = ay - sen.y;
  if (fwd * fwd + dy * dy > HOUND_SIGHT * HOUND_SIGHT) return false;
  if (Math.abs(dy) > fwd * HOUND_SIGHT_SLOPE) return false;
  return !platforms.some(
    (p) => blocksSight(p) && segmentHits(sen.x, sen.y, ax, ay, platBox(p))
  );
};

/** You and clean live echoes: what a hound hunts. */
export const houndPrey = (state: SimulationState): ActorState[] => [
  ...(state.player.alive ? [state.player] : []),
  ...state.ghosts.filter((g) => g.alive && g.strain === 'none'),
];

/** Who a hound sees right now (nearest first), or null. */
const spotted = (
  state: SimulationState,
  sen: SentinelState,
  facing: 1 | -1,
  platforms: readonly PlatformDef[]
): ActorState | null => {
  let best: ActorState | null = null;
  let bestD = Infinity;
  for (const a of houndPrey(state)) {
    if (!houndSees(sen, a, facing, platforms)) continue;
    const d = Math.abs(a.x + ACTOR_W / 2 - sen.x);
    if (d < bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
};

const actorKey = (a: ActorState): string =>
  a.isGhost ? `g${a.ghostIndex}` : 'p';

/** The part of its body that leads, swept from x0 to x1. */
const sweptFront = (sen: SentinelState, x0: number, x1: number): Box => {
  const r = sen.radius;
  const lead = x1 > x0 ? 1 : -1;
  const a = x0 + lead * r;
  const b = x1 + lead * r;
  return {
    x: Math.min(a, b),
    y: sen.y - r + 4,
    w: Math.max(0.001, Math.abs(b - a)),
    h: 2 * r - 8,
  };
};

const crateBox = (c: CrateState): Box => ({
  x: c.x,
  y: c.y,
  w: c.size,
  h: c.size,
});

const crateMaterial = (
  state: SimulationState,
  id: string
): 'wood' | 'iron' | 'stone' =>
  state.level.crates.find((d) => d.id === id)?.material ?? 'wood';

/** The world's height (one screen unless the chamber scrolls). */
const worldHeight = (state: SimulationState): number =>
  Math.max(540, state.level.height ?? 540);

/** A crate still in play (not smashed, crushed or blown away). */
const crateLive = (state: SimulationState, c: CrateState): boolean =>
  c.y < worldHeight(state);

type Blocker = { edge: number; what: string };

/**
 * The first hard thing a body sweeping `front` meets, as the x its centre
 * stops at: walls (and stalled echoes), iron or stone crates, statues.
 * With `wood` true, wooden crates block too (a patrol bumps them).
 */
const firstBlocker = (
  state: SimulationState,
  sen: SentinelState,
  front: Box,
  dir: 1 | -1,
  platforms: readonly PlatformDef[],
  wood: boolean
): Blocker | null => {
  const r = sen.radius;
  let best: Blocker | null = null;
  const consider = (b: Box, what: string): void => {
    if (!overlaps(front, b)) return;
    const edge = dir > 0 ? b.x - r : b.x + b.w + r;
    if (!best || (dir > 0 ? edge < best.edge : edge > best.edge)) {
      best = { edge, what };
    }
  };
  for (const p of platforms) {
    if (!isWall(p)) continue;
    consider(platBox(p), p.id.startsWith('stall-') ? 'stall' : 'wall');
  }
  for (const c of state.crates) {
    if (!crateLive(state, c)) continue;
    const mat = crateMaterial(state, c.id);
    if (mat === 'wood' && !wood) continue;
    consider(crateBox(c), mat);
  }
  for (const g of state.ghosts) {
    if (g.fate !== 'petrified') continue;
    consider({ x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H }, 'statue');
  }
  return best;
};

/** A floor right under its middle (within 24 px), as for a dragged sentinel. */
const floorUnder = (
  sen: SentinelState,
  x: number,
  platforms: readonly PlatformDef[]
): boolean => {
  const bottom = sen.y + sen.radius;
  return platforms.some(
    (p) =>
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      x >= p.x &&
      x <= p.x + p.width &&
      p.y >= bottom - 2 &&
      p.y <= bottom + 24
  );
};

/** Smashes the wooden crates the charge runs into, and any stacked on them. */
const smashWood = (
  state: SimulationState,
  sen: SentinelState,
  front: Box
): void => {
  const hit = state.crates.filter(
    (c) =>
      crateLive(state, c) &&
      crateMaterial(state, c.id) === 'wood' &&
      overlaps(front, crateBox(c))
  );
  for (let i = 0; i < hit.length; i += 1) {
    const below = hit[i]!;
    for (const c of state.crates) {
      if (hit.includes(c) || !crateLive(state, c)) continue;
      if (crateMaterial(state, c.id) !== 'wood') continue;
      const resting =
        Math.abs(c.y + c.size - below.y) <= 2 &&
        c.x < below.x + below.size &&
        c.x + c.size > below.x;
      if (resting) hit.push(c);
    }
  }
  for (const c of hit) {
    state.events.push(
      `crate-smashed:${c.id}:${sen.id}:${Math.round(c.x + c.size / 2)}:${Math.round(c.y + c.size / 2)}`
    );
    // Out of the world, as a crusher flattens one (its sprite goes with it).
    c.y = worldHeight(state) + 400;
    c.vy = 0;
    c.hung = true;
  }
};

/** Starts a fall off a floor's edge (the dragged-sentinel fall). */
const startFall = (sen: SentinelState): void => {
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
};

const daze = (
  state: SimulationState,
  sen: SentinelState,
  what: string
): void => {
  const h = sen.hound!;
  sen.stunTicks = HOUND_DAZE_TICKS;
  sen.vx = 0;
  sen.alerted = false;
  h.dazed = true;
  h.mode = 'patrol';
  h.ticks = 0;
  state.events.push(`hound-dazed:${sen.id}:${what}`);
};

const charge = (
  state: SimulationState,
  sen: SentinelState,
  platforms: readonly PlatformDef[]
): void => {
  const h = sen.hound!;
  const dir = h.facing;
  const x0 = sen.x;
  const nx = x0 + dir * HOUND_CHARGE_SPEED * DT;
  sen.vx = dir * HOUND_CHARGE_SPEED;
  // The chain's length stops it dead: it strains there.
  if (!leashAllows(sen, x0, nx)) {
    if (sen.chained) sen.chained.straining = true;
    if (!h.leashed) state.events.push(`hound-leashed:${sen.id}`);
    h.leashed = true;
  } else {
    const front = sweptFront(sen, x0, nx);
    const hard = firstBlocker(state, sen, front, dir, platforms, false);
    // Wood in its way first (only what it reaches before anything hard).
    const woodFront = hard ? sweptFront(sen, x0, hard.edge) : front;
    if (!hard || (hard.edge - x0) * dir > 0) smashWood(state, sen, woodFront);
    if (hard) {
      sen.x = (hard.edge - x0) * dir > 0 ? hard.edge : x0;
      daze(state, sen, hard.what);
      return;
    }
    sen.x = nx;
    if (!sen.perchId && !floorUnder(sen, sen.x, platforms)) {
      startFall(sen);
      state.events.push(`hound-off-edge:${sen.id}`);
    }
  }
  // daily-076: on ice the charge doesn't run down (`skating.ts`).
  if (houndSkates(state, sen, platforms) && !h.leashed) return;
  h.ticks -= 1;
  if (h.ticks <= 0) {
    h.mode = 'recover';
    h.ticks = HOUND_RECOVER_TICKS;
    h.leashed = false;
  }
};

const patrol = (
  sen: SentinelState,
  platforms: readonly PlatformDef[],
  state: SimulationState
): void => {
  const h = sen.hound!;
  // Back toward its band after a charge carried it out.
  if (sen.x < sen.minX) h.facing = 1;
  else if (sen.x > sen.maxX) h.facing = -1;
  const inBand = sen.x >= sen.minX && sen.x <= sen.maxX;
  let nx = sen.x + h.facing * sen.speed * DT;
  let turn = false;
  if (inBand && h.facing < 0 && nx <= sen.minX) {
    nx = sen.minX;
    turn = true;
  } else if (inBand && h.facing > 0 && nx >= sen.maxX) {
    nx = sen.maxX;
    turn = true;
  }
  const front = sweptFront(sen, sen.x, nx);
  const bump = firstBlocker(state, sen, front, h.facing, platforms, true);
  if (bump || (!sen.perchId && !floorUnder(sen, nx, platforms))) {
    // A wall, a crate or a floor's edge: it turns round where it is.
    h.facing = h.facing > 0 ? -1 : 1;
    sen.vx = h.facing * sen.speed;
    return;
  }
  sen.x = nx;
  if (turn) h.facing = h.facing > 0 ? -1 : 1;
  sen.vx = h.facing * sen.speed;
};

/**
 * A gear hound's move for the tick, in place of the sentinel's chase. The
 * sentinel loop runs it while the hound is awake, on its lane or a perch,
 * and not mid-leap; it leashes and bites afterwards as usual.
 */
export const stepHound = (
  state: SimulationState,
  sen: SentinelState,
  platforms: readonly PlatformDef[]
): void => {
  const h = sen.hound;
  if (!h) return;
  // Knocked past a floor's edge (a Heavy Arrow), it falls off (stage 137).
  if (!sen.perchId && !floorUnder(sen, sen.x, platforms)) {
    startFall(sen);
    state.events.push(`hound-off-edge:${sen.id}`);
    return;
  }
  if (!houndAwake(state, sen)) {
    // It slept, leapt or fell since its last move: start afresh, looking.
    h.mode = 'patrol';
    h.ticks = 0;
    h.leashed = false;
  }
  h.lastTick = state.tick;
  h.dazed = false;
  if (h.mode === 'patrol') {
    const prey = spotted(state, sen, h.facing, platforms);
    if (prey) {
      h.mode = 'growl';
      h.ticks = HOUND_GROWL_TICKS;
      h.target = actorKey(prey);
      state.events.push(`hound-growl:${sen.id}`);
    }
  }
  sen.alerted = h.mode !== 'patrol';
  if (h.mode === 'growl') {
    sen.vx = 0;
    h.ticks -= 1;
    if (h.ticks <= 0) {
      h.mode = 'charge';
      h.ticks = HOUND_CHARGE_TICKS;
      state.events.push(`hound-charge:${sen.id}:${h.facing}`);
    }
    return;
  }
  if (h.mode === 'charge') {
    charge(state, sen, platforms);
    return;
  }
  if (h.mode === 'recover') {
    sen.vx = 0;
    h.ticks -= 1;
    if (h.ticks <= 0) {
      h.mode = 'patrol';
      h.target = '';
    }
    return;
  }
  h.target = '';
  patrol(sen, platforms, state);
};

/**
 * Bolted (`fixed`) crates as stone blocks, for a feral's eye: it hops an
 * iron desk as it hops a step (stage 79). Physics already treats them as
 * solid; only the feral's planning needs them as platforms.
 */
export const withBoltedCrates = (
  state: SimulationState,
  platforms: PlatformDef[]
): PlatformDef[] => {
  const bolted = state.level.crates.filter((d) => d.fixed);
  if (bolted.length === 0) return platforms;
  const out = [...platforms];
  for (const d of bolted) {
    const c = state.crates.find((k) => k.id === d.id);
    if (!c || !crateLive(state, c)) continue;
    out.push({
      id: `crate-${c.id}`,
      x: c.x,
      y: c.y,
      width: c.size,
      height: c.size,
      style: 'stone',
    });
  }
  return out;
};

/** What a scripted `waitForHound` waits for (`presets.ts`). */
export type HoundWait = {
  id: string;
  /** Its mode now; `dazed` is a hard-hit daze, `asleep` any sleep. */
  mode?: HoundMode | 'dazed' | 'asleep';
  /** At or past this x, facing `dir` when it is set (as `waitForSentinel`). */
  x?: number;
  dir?: -1 | 1;
};

/** Whether every condition a `waitForHound` names holds now. */
export const houndWaitDone = (
  state: SimulationState,
  w: HoundWait
): boolean => {
  const sen = state.sentinels.find((s) => s.id === w.id);
  const h = sen?.hound;
  if (!sen || !h) return false;
  const asleep = sen.stunTicks > 0;
  if (w.mode === 'asleep' && !asleep) return false;
  if (w.mode === 'dazed' && !(asleep && h.dazed)) return false;
  if (
    w.mode !== undefined &&
    w.mode !== 'asleep' &&
    w.mode !== 'dazed' &&
    (asleep || h.mode !== w.mode)
  ) {
    return false;
  }
  if (w.dir !== undefined && h.facing !== w.dir) return false;
  if (w.x !== undefined && ((w.dir ?? 1) > 0 ? sen.x < w.x : sen.x > w.x)) {
    return false;
  }
  return true;
};
