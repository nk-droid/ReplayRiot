import type { ChainState, ChainTarget } from './chain';
import type { PlatformDef, Point, SpikeStripDef, SwitchDef } from './levels';
import { MITE_HEIGHT, MITE_WIDTH, miteOnSwitch, type MiteState } from './mites';
import type { SentinelState, SimulationState } from './simulation';

/**
 * Enemies on the Gaol Chain (`plans/mechanics/chain_system.md` §4), the
 * Medium-enemy half: sentinels (and gear hounds drawn as sentinels) as chain
 * targets, stun-then-reel, dragging them off ledges, tethers and their escape
 * timers, and which enemies weigh a plate. `chain.ts` calls in here from a
 * few one-line hooks; `simulation.ts` calls `stepChainedSentinel`,
 * `leashChainedSentinel`, `stepEnemyTraps` and `enemyLoad`.
 *
 * Every rule is a pure function of the run's state with + − × ÷ only, so
 * echoes and the server replay it exactly.
 */

/** Chain weight classes (§3.1): Chain I pulls 1, Chain II/III pull 2. */
export const LIGHT = 1;
export const MEDIUM = 2;

/**
 * A tethered enemy works free this long after the tie: a mite chews (6 s),
 * a sentinel spins (5 s), a gear hound gnaws (4 s), a feral echo wrenches
 * (3 s, counted from when it first strains taut: `feralTether.ts`).
 */
export const ESCAPE_TICKS = {
  mite: 360,
  sentinel: 300,
  hound: 240,
  feral: 180,
} as const;

/** A sentinel's brass collar ring sits on its top spike, this far above it. */
export const SENTINEL_COLLAR_RISE = 2;
/** A hook bites a sentinel this far outside its body (the collar ring). */
export const SENTINEL_HOOK_PAD = 6;
/** A reeled sentinel stops this far (hand to collar) from the reeler. */
export const SENTINEL_STOP_LENGTH = 52;
/** A dragged sentinel still finds its floor this far below its body. */
const FLOOR_SLACK = 24;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;

/** A chain's holder end and length: the enemy's collar stays inside it. */
export type Leash = { x: number; y: number; length: number };

/** What a chain has done to a sentinel (`SentinelState.chained`). */
export type SentinelChainState = {
  /** A chain dragged it: from now on it needs a floor under it. */
  displaced: boolean;
  /** Holder ends of the chains holding it (and not reeling it). */
  leashes: Leash[];
  /** It walked into a leash's length this tick (drawn straining). */
  straining: boolean;
  /** Off its floor: falling at `vy` px/s (no chain holds it now). */
  falling: boolean;
  vy: number;
  /** Fell out of the world or onto spikes: out of play for the run. */
  gone: boolean;
};

type Box = { x: number; y: number; w: number; h: number };

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The same reach as the runner's spike check (the strip and 14 px above). */
const spikeTouches = (sp: SpikeStripDef, b: Box): boolean =>
  b.x + b.w > sp.x + 4 &&
  b.x < sp.x + sp.width - 4 &&
  b.y + b.h >= sp.y - 14 &&
  b.y <= sp.y + 6;

const chainedOf = (sen: SentinelState): SentinelChainState => {
  if (!sen.chained) {
    sen.chained = {
      displaced: false,
      leashes: [],
      straining: false,
      falling: false,
      vy: 0,
      gone: false,
    };
  }
  return sen.chained;
};

const findSentinel = (
  state: SimulationState,
  id: string
): SentinelState | undefined => state.sentinels.find((s) => s.id === id);

/** Falling or gone: nothing can hook it, and no chain holds it. */
export const sentinelOffLane = (sen: SentinelState): boolean =>
  Boolean(sen.chained?.gone || sen.chained?.falling);

const isHound = (state: SimulationState, id: string): boolean =>
  state.level.sentinels.find((d) => d.id === id)?.look === 'gear-hound';

const sentinelBox = (sen: SentinelState, x = sen.x): Box => ({
  x: x - sen.radius,
  y: sen.y - sen.radius,
  w: sen.radius * 2,
  h: sen.radius * 2,
});

/** Where a chain bites a sentinel: the collar ring on its top spike. */
export const sentinelCollar = (sen: SentinelState): Point => ({
  x: sen.x,
  y: sen.y - sen.radius - SENTINEL_COLLAR_RISE,
});

/** A sentinel's chain end, or null once it's falling or gone. */
export const sentinelChainPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const sen = findSentinel(state, id);
  return sen && !sentinelOffLane(sen) ? sentinelCollar(sen) : null;
};

/**
 * Medium (2) awake; asleep (stunned by an arrow, or dozing after a meal) it
 * is Light (1), so a single Chain I can reel it: stun-then-reel.
 */
export const sentinelChainWeight = (
  state: SimulationState,
  id: string
): number => {
  const sen = findSentinel(state, id);
  if (!sen || sentinelOffLane(sen)) return Infinity;
  return sen.stunTicks > 0 ? LIGHT : MEDIUM;
};

export type EnemyHookable = {
  kind: 'sentinel';
  id: string;
  /** The hook bites on entering this circle… */
  center: Point;
  radius: number;
  /** …and holds here. */
  bite: Point;
};

/** Enemies a flying hook can bite (mites are handled in `chain.ts`). */
export const enemyHookables = (state: SimulationState): EnemyHookable[] =>
  state.sentinels
    .filter((s) => !sentinelOffLane(s))
    .map((s) => ({
      kind: 'sentinel',
      id: s.id,
      center: { x: s.x, y: s.y },
      radius: s.radius + SENTINEL_HOOK_PAD,
      bite: sentinelCollar(s),
    }));

/**
 * A reel (or a holder walking off) drags a sentinel along its lane: only
 * across, never lifted. Stone stops it; awake, it digs in at a spike strip's
 * edge (only a stunned one is dragged onto spikes). Its patrol band stretches
 * to wherever it was dragged, and from now on it needs a floor under it.
 */
export const dragSentinel = (
  state: SimulationState,
  id: string,
  dx: number,
  platforms: readonly PlatformDef[]
): void => {
  const sen = findSentinel(state, id);
  if (!sen || sentinelOffLane(sen) || Math.abs(dx) < 1e-9) return;
  const nx = sen.x + dx;
  const body = sentinelBox(sen, nx);
  const inner = { x: body.x, y: body.y + 4, w: body.w, h: body.h - 8 };
  const walled = platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      boxesOverlap(inner, { x: p.x, y: p.y, w: p.width, h: p.height })
  );
  if (walled) return;
  if (
    sen.stunTicks <= 0 &&
    state.level.spikes.some((sp) => spikeTouches(sp, body))
  ) {
    return;
  }
  sen.x = nx;
  if (nx < sen.minX) sen.minX = nx;
  if (nx > sen.maxX) sen.maxX = nx;
  chainedOf(sen).displaced = true;
  // A dragged gear hound turns to face whoever drags it (`hounds.ts`).
  if (sen.hound) sen.hound.facing = dx > 0 ? 1 : -1;
};

/** A floor right under a sentinel's middle (within `FLOOR_SLACK` px). */
const floorUnder = (
  sen: SentinelState,
  platforms: readonly PlatformDef[]
): boolean => {
  const bottom = sen.y + sen.radius;
  return platforms.some(
    (p) =>
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      sen.x >= p.x &&
      sen.x <= p.x + p.width &&
      p.y >= bottom - 2 &&
      p.y <= bottom + FLOOR_SLACK
  );
};

/** Takes a sentinel out of play (daily-052: also fried in live water). */
export const removeSentinel = (
  state: SimulationState,
  sen: SentinelState,
  worldH: number,
  cause: 'fall' | 'spikes' | 'water'
): void => {
  const ch = chainedOf(sen);
  ch.gone = true;
  ch.falling = false;
  ch.vy = 0;
  ch.leashes = [];
  sen.stunTicks = 0;
  sen.vx = 0;
  sen.leap = null;
  sen.growlTicks = 0;
  sen.alerted = false;
  // Parked far below the world: no arrow, hook or body can meet it.
  sen.y = worldH + 1000;
  state.events.push(
    cause === 'fall'
      ? `sentinel-lost:${sen.id}`
      : `sentinel-destroyed:${sen.id}:${cause}`
  );
};

/**
 * A sentinel's turn before its patrol, once a chain has touched it. Dragged
 * off its floor it falls (any chain on it lets go): out of the world it is
 * gone, onto spikes while stunned it's destroyed, onto a floor it lands and
 * carries on there. Returns true when this took its whole turn (falling or
 * gone): skip its sleep, patrol, bite and touch this tick.
 */
export const stepChainedSentinel = (
  state: SimulationState,
  sen: SentinelState,
  platforms: readonly PlatformDef[],
  worldH: number
): boolean => {
  const ch = sen.chained;
  if (!ch) return false;
  ch.straining = false;
  if (ch.gone) return true;
  if (!ch.falling) {
    if (!ch.displaced || floorUnder(sen, platforms)) return false;
    ch.falling = true;
    ch.vy = 0;
    sen.vx = 0;
    sen.leap = null;
    sen.growlTicks = 0;
    state.events.push(`sentinel-fell:${sen.id}`);
  }
  const prevBottom = sen.y + sen.radius;
  ch.vy = Math.min(ch.vy + GRAVITY * DT, MAX_FALL);
  sen.y += ch.vy * DT;
  const bottom = sen.y + sen.radius;
  if (
    sen.stunTicks > 0 &&
    state.level.spikes.some((sp) => spikeTouches(sp, sentinelBox(sen)))
  ) {
    removeSentinel(state, sen, worldH, 'spikes');
    return true;
  }
  const land = platforms.find(
    (p) =>
      !p.solidFor &&
      !p.id.startsWith('mite-') &&
      sen.x >= p.x &&
      sen.x <= p.x + p.width &&
      prevBottom <= p.y + 0.5 &&
      bottom >= p.y
  );
  if (land) {
    sen.y = land.y - sen.radius;
    sen.laneY = sen.y;
    ch.falling = false;
    ch.vy = 0;
    state.events.push(`sentinel-landed:${sen.id}`);
  } else if (sen.y - sen.radius > worldH + 40) {
    removeSentinel(state, sen, worldH, 'fall');
  }
  return true;
};

/**
 * Leashes for every sentinel on a chain (`chain.ts` calls this each tick):
 * held or tied chains that aren't reeling it hold its collar within their
 * length of their holder end.
 */
export const stepSentinelChains = (
  state: SimulationState,
  holderOf: (c: ChainState) => Point | null
): void => {
  const chains = state.chain?.chains ?? [];
  for (const sen of state.sentinels) {
    const leashes: Leash[] = [];
    for (const c of chains) {
      if (c.phase !== 'attached' && c.phase !== 'tied') continue;
      if (c.target?.kind !== 'sentinel' || c.target.id !== sen.id) continue;
      if (c.phase === 'attached' && c.reeling) continue;
      const h = holderOf(c);
      if (h) leashes.push({ x: h.x, y: h.y, length: c.length });
    }
    if (leashes.length > 0 || sen.chained) chainedOf(sen).leashes = leashes;
  }
};

/**
 * After its patrol or chase: a sentinel on a chain keeps its AI but never
 * moves its collar farther from a holder than the chain's length. It strains
 * there (stays put, still facing out) until it works free.
 */
export const leashChainedSentinel = (sen: SentinelState, x0: number): void => {
  if (sen.x === x0 || leashAllows(sen, x0, sen.x)) return;
  sen.x = x0;
  sen.chained!.straining = true;
};

/**
 * Whether a step from x0 to nx keeps its collar within every chain on it
 * (one already past a paid-out tie may only come closer).
 */
export const leashAllows = (
  sen: SentinelState,
  x0: number,
  nx: number
): boolean => {
  const leashes = sen.chained?.leashes;
  if (!leashes?.length || nx === x0) return true;
  const cy = sen.y - sen.radius - SENTINEL_COLLAR_RISE;
  return leashes.every((l) => {
    const d1 = (nx - l.x) * (nx - l.x) + (cy - l.y) * (cy - l.y);
    if (d1 <= l.length * l.length) return true;
    return d1 <= (x0 - l.x) * (x0 - l.x) + (cy - l.y) * (cy - l.y);
  });
};

/** A leap may land only where its collar stays within every chain on it. */
export const leapWithinLeash = (
  sen: SentinelState,
  x: number,
  y: number
): boolean =>
  (sen.chained?.leashes ?? []).every((l) => {
    const cy = y - sen.radius - SENTINEL_COLLAR_RISE;
    const d2 = (x - l.x) * (x - l.x) + (cy - l.y) * (cy - l.y);
    return d2 <= l.length * l.length;
  });

/**
 * Whether a tied enemy's escape clock runs this tick. A gear hound with a
 * charge (`SentinelDef.hound`) gnaws only while it strains at the chain:
 * not dazed, stunned, growling or resting (stage 78).
 */
export const enemyGnawing = (
  state: SimulationState,
  t: ChainTarget
): boolean => {
  if (t.kind !== 'sentinel') return true;
  const sen = findSentinel(state, t.id);
  if (!sen?.hound) return true;
  return sen.stunTicks === 0 && Boolean(sen.chained?.straining);
};

/** Ticks a tied enemy takes to work free (Infinity: not an enemy). */
export const enemyEscapeTicks = (
  state: SimulationState,
  t: ChainTarget
): number => {
  if (t.kind === 'mite') return ESCAPE_TICKS.mite;
  if (t.kind === 'sentinel') {
    return isHound(state, t.id) ? ESCAPE_TICKS.hound : ESCAPE_TICKS.sentinel;
  }
  if (t.kind === 'echo' && state.ghosts[Number(t.id)]?.strain === 'feral') {
    return ESCAPE_TICKS.feral;
  }
  return Infinity;
};

/** The event a tethered enemy working free fires. */
export const enemyEscapeEvent = (
  state: SimulationState,
  t: ChainTarget
): string => {
  if (t.kind === 'mite') return `mite-chewed-free:${t.id}`;
  if (t.kind === 'echo') return `feral-gnawed-free:${t.id}`;
  return isHound(state, t.id)
    ? `hound-gnawed-free:${t.id}`
    : `sentinel-spun-free:${t.id}`;
};

const miteBodyBox = (m: MiteState): Box => ({
  x: m.x - MITE_WIDTH / 2,
  y: m.y - MITE_HEIGHT,
  w: MITE_WIDTH,
  h: MITE_HEIGHT,
});

/**
 * Light enemies pulled or dropped into spikes are destroyed, and anything
 * that falls out of the world is gone. A mite walking its own patrol over a
 * spike strip is unharmed (stage 27 rides one over a spiked channel): only
 * one in the air, falling or being reeled dies there.
 */
export const stepEnemyTraps = (
  state: SimulationState,
  worldH: number
): void => {
  if (state.mites.length === 0) return;
  const kept: MiteState[] = [];
  for (const m of state.mites) {
    const loose = m.mode === 'air' || m.reeled === true || m.vy > 0;
    if (
      loose &&
      state.level.spikes.some((sp) => spikeTouches(sp, miteBodyBox(m)))
    ) {
      state.events.push(`mite-destroyed:${m.id}:spikes`);
      continue;
    }
    if (m.y - MITE_HEIGHT > worldH + 40) {
      state.events.push(`mite-lost:${m.id}`);
      continue;
    }
    kept.push(m);
  }
  if (kept.length !== state.mites.length) state.mites = kept;
};

/** A tied chain (a tether) holds this enemy. */
export const enemyTethered = (
  state: SimulationState,
  kind: 'mite' | 'sentinel',
  id: string
): boolean =>
  (state.chain?.chains ?? []).some(
    (c) => c.phase === 'tied' && c.target?.kind === kind && c.target.id === id
  );

/** A sentinel's body over a plate (the old sleeping-sentinel reach). */
export const sentinelOverPlate = (sen: SentinelState, sw: SwitchDef): boolean =>
  !sen.leap &&
  sen.x >= sw.x - 8 &&
  sen.x <= sw.x + sw.width + 8 &&
  Math.abs(sen.y + sen.radius - sw.y) <= 16;

/**
 * Enemies weighing a plate, one body each:
 * - a sentinel or hound over it while asleep (dozing or stunned) or tethered;
 * - a tick mite on it: any mite, or with `enemyWeight: 'restrained'` only a
 *   stunned or tethered one (a patrolling mite just walks over it).
 * With `enemyWeight: 'none'` no enemy weighs it; with `'tethered'` (daily-063)
 * only one a tied chain holds.
 */
export const enemyLoad = (state: SimulationState, sw: SwitchDef): number => {
  const rule = sw.enemyWeight;
  if (rule === 'none') return 0;
  let load = 0;
  for (const sen of state.sentinels) {
    if (sentinelOffLane(sen) || !sentinelOverPlate(sen, sw)) continue;
    // daily-063: a 'tethered' plate takes only an enemy a tied chain holds.
    if (rule === 'tethered' && !enemyTethered(state, 'sentinel', sen.id)) {
      continue;
    }
    if (sen.stunTicks > 0 || enemyTethered(state, 'sentinel', sen.id)) {
      load += 1;
    }
  }
  for (const m of state.mites) {
    if (!miteOnSwitch(m, sw)) continue;
    if (
      rule === 'restrained' &&
      m.mode !== 'stunned' &&
      !enemyTethered(state, 'mite', m.id)
    ) {
      continue;
    }
    // daily-063: stunned or walking, a mite on a 'tethered' plate is no body.
    if (rule === 'tethered' && !enemyTethered(state, 'mite', m.id)) continue;
    load += 1;
  }
  return load;
};

/** What a scripted `waitForSentinel` waits for (`presets.ts`). */
export type SentinelWait = {
  asleep?: boolean;
  /** At or past this x, heading `dir` (default east) when `dir` is set. */
  x?: number;
  dir?: -1 | 1;
  /** Fallen off (or out of) the world. */
  gone?: boolean;
};

/** Whether every condition a `waitForSentinel` names holds now. */
export const sentinelWaitDone = (
  state: SimulationState,
  id: string,
  w: SentinelWait
): boolean => {
  const sen = findSentinel(state, id);
  if (!sen) return false;
  if (w.gone !== undefined && sentinelOffLane(sen) !== w.gone) return false;
  if (w.asleep !== undefined && sen.stunTicks > 0 !== w.asleep) return false;
  if (w.dir !== undefined && Math.sign(sen.vx) !== w.dir) return false;
  if (w.x !== undefined && ((w.dir ?? 1) > 0 ? sen.x < w.x : sen.x > w.x)) {
    return false;
  }
  return true;
};
