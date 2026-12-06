import type { PlatformDef, Point, SwitchDef } from './levels';
import type { SentinelState, SimulationState } from './simulation';
import { sentinelOffLane, sentinelOverPlate } from './enemyChain';
import {
  GLASS_BREAK_TICKS,
  GLASS_CRACK_TICKS,
  GLASS_REGROW_TICKS,
  isGlass,
  stepGlass,
} from './glass';
import { moverPathLength } from './switchMovers';
import { eclipseDark } from './eclipse';

/**
 * The vault's locks (stage 53, `plans/campaign/stages/stage_053.md`): three
 * small rules, pure functions of the run's state so replays match.
 *
 * - **Beacon requirements** (`SegmentDef.requires`): a Sundial Beacon lights
 *   only while the plates it names are held and (with `key`) the chrono-key
 *   has been taken. Echoes standing on those plates don't count: a beacon
 *   keeps the world, not your echoes (`clone_system.md` §6). Its segment
 *   can't end at the exit door, so walking past a dark beacon skips nothing.
 *   A plate that raises a lift counts while the lift is up (stage 141).
 * - **A hanging key** (`KeyDef.hangFrom`): the key hangs on a rope from that
 *   anchor until an arrow crosses the rope, then drops to the floor under
 *   it (out of the world if there is none).
 * - **A fed plate** (`SwitchDef.enemyWeight: 'fed'`): only a sentinel dozing
 *   after it ate an echo weighs it. A stunned one doesn't.
 * - **A fed sentinel on glass** (stage 54): a sentinel dozing after a meal
 *   weighs the glass pane under its centre like a body standing on it (an
 *   arrow-stunned one doesn't, so stuns never break a pane). When a pane
 *   breaks under any sentinel it falls, lands on the floor below (a timer
 *   button there counts it while it sleeps) and keeps to that floor.
 */

/** The hanging key's rope hangs from this far above its centre. */
export const KEY_ROPE_DROP = 14;
/** A dropped key rests with its centre this far above the floor. */
export const KEY_REST_HEIGHT = 20;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;
const ROPE_HALF = 5;
const ACTOR_W = 28;
const ACTOR_H = 38;

/** Echoes (and statues) standing on a plate: they don't outlast a beacon. */
const echoesOn = (state: SimulationState, sw: SwitchDef): number =>
  state.ghosts.filter((g) => {
    if (!g.alive && g.fate !== 'petrified') return false;
    const cx = g.x + ACTOR_W / 2;
    return (
      cx >= sw.x - 10 &&
      cx <= sw.x + sw.width + 10 &&
      Math.abs(g.y + ACTOR_H - sw.y) <= 18
    );
  }).length;

/**
 * Stage 141: a plate that drives an `onSwitch` lift counts as held while
 * that lift stands at the end of its path, whoever weighs the plate. The
 * raised lift is the world (only echoes can hold the vault's heavy plate).
 */
const liftRaised = (state: SimulationState, switchId: string): boolean =>
  (state.level.movers ?? []).some(
    (m) =>
      m.mode === 'onSwitch' &&
      m.switchId === switchId &&
      (state.moverTravel?.[m.id]?.travel ?? 0) >= moverPathLength(m.path ?? [])
  );

/**
 * Whether this segment's beacon may light now: each plate it names is held
 * without counting echoes on it (a beacon keeps the world, not your echoes),
 * and the key is taken if it asks for the key.
 */
export const beaconReady = (state: SimulationState): boolean => {
  const seg = state.level.segments?.[state.segment];
  // daily-088: a sundial can't be read in the dark (`eclipse.ts`).
  if (seg?.requiresLight && eclipseDark(state)) return false;
  const req = seg?.requires;
  if (!req) return true;
  for (const id of req.switchIds ?? []) {
    if (liftRaised(state, id)) continue;
    const sw = state.level.switches.find((s) => s.id === id);
    if (!sw || !state.activeSwitches[id]) return false;
    const load = (state.switchLoad[id] ?? 0) - echoesOn(state, sw);
    if (load < Math.max(1, Math.floor(sw.weight ?? 1))) return false;
  }
  return !req.key || state.keyCollected;
};

/** The exit door works except in a segment whose beacon has requirements. */
export const exitLive = (state: SimulationState): boolean =>
  !state.level.segments?.[state.segment]?.requires;

/** A hanging item's rope (item end first), or null once cut or taken. */
const hangingRope = (
  anchor: Point | undefined,
  at: Point | null | undefined,
  fall: { vy: number; landed: boolean } | undefined,
  taken: boolean | undefined
): [Point, Point] | null => {
  if (!anchor || !at || fall || taken) return null;
  return [{ x: at.x, y: at.y - KEY_ROPE_DROP }, anchor];
};

const stepHangingFall = (
  fall: { vy: number; landed: boolean } | undefined,
  at: Point | null | undefined,
  taken: boolean | undefined,
  platforms: readonly PlatformDef[],
  worldHeight: number,
  onLand: () => void,
  onLost: () => void
): void => {
  if (!fall || fall.landed || !at || taken) return;
  fall.vy = Math.min(MAX_FALL, fall.vy + GRAVITY * DT);
  const y0 = at.y + KEY_REST_HEIGHT;
  const y1 = y0 + fall.vy * DT;
  let floor = Infinity;
  for (const p of platforms) {
    if (at.x < p.x || at.x > p.x + p.width) continue;
    if (p.y >= y0 - 0.001 && p.y <= y1 && p.y < floor) floor = p.y;
  }
  if (floor !== Infinity) {
    at.y = floor - KEY_REST_HEIGHT;
    fall.landed = true;
    onLand();
    return;
  }
  at.y = y1 - KEY_REST_HEIGHT;
  if (at.y > worldHeight + 40) onLost();
};

/** The hanging key's rope (key end first), or null once cut or taken. */
export const keyRope = (state: SimulationState): [Point, Point] | null =>
  hangingRope(
    state.level.key?.hangFrom,
    state.keyPosition,
    state.keyFall,
    state.keyCollected
  );

/** The hanging gold fragment's rope, or null once cut or taken. */
export const goldFragmentRope = (
  state: SimulationState
): [Point, Point] | null =>
  hangingRope(
    state.level.goldFragment?.hangFrom,
    state.goldFragmentPosition,
    state.goldFragmentFall,
    state.goldFragmentCollected
  );

const nearSegment = (x: number, y: number, a: Point, b: Point): boolean => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + dx * t - x;
  const py = a.y + dy * t - y;
  return px * px + py * py <= ROPE_HALF * ROPE_HALF;
};

/** An arrow at (x, y) parts the key's rope (it flies on). */
export const cutKeyRope = (
  state: SimulationState,
  x: number,
  y: number
): void => {
  const rope = keyRope(state);
  if (!rope || !nearSegment(x, y, rope[0], rope[1])) return;
  state.keyFall = { vy: 0, landed: false };
  state.events.push(`key-rope-cut:${state.level.key?.id ?? ''}`);
};

/** An arrow at (x, y) parts a hanging gold fragment's rope. */
export const cutGoldFragmentRope = (
  state: SimulationState,
  x: number,
  y: number
): void => {
  const rope = goldFragmentRope(state);
  if (!rope || !nearSegment(x, y, rope[0], rope[1])) return;
  state.goldFragmentFall = { vy: 0, landed: false };
  state.events.push('gold-fragment-rope-cut');
};

/** Burn a hanging gold fragment's rope when a hot chain crosses it. */
export const cutGoldFragmentRopeByLine = (
  state: SimulationState,
  crosses: (a: Point, b: Point) => boolean
): void => {
  const rope = goldFragmentRope(state);
  if (!rope || !crosses(rope[0], rope[1])) return;
  state.goldFragmentFall = { vy: 0, landed: false };
  state.events.push('gold-fragment-rope-cut');
};

/** A cut key falls straight down onto the first solid top under it. */
export const stepKeyFall = (
  state: SimulationState,
  platforms: readonly PlatformDef[],
  worldHeight: number
): void => {
  stepHangingFall(
    state.keyFall,
    state.keyPosition,
    state.keyCollected,
    platforms,
    worldHeight,
    () => state.events.push(`key-landed:${state.level.key?.id ?? ''}`),
    () => {
      state.keyPosition = null;
      state.events.push(`key-lost:${state.level.key?.id ?? ''}`);
    }
  );
};

/** A cut gold fragment falls onto the first solid platform below it. */
export const stepGoldFragmentFall = (
  state: SimulationState,
  platforms: readonly PlatformDef[],
  worldHeight: number
): void => {
  stepHangingFall(
    state.goldFragmentFall,
    state.goldFragmentPosition,
    state.goldFragmentCollected,
    platforms,
    worldHeight,
    () => state.events.push('gold-fragment-landed'),
    () => {
      state.goldFragmentPosition = null;
      state.events.push('gold-fragment-lost');
    }
  );
};

/** Sentinels dozing over a `'fed'` plate after a meal, one body each. */
export const fedLoad = (state: SimulationState, sw: SwitchDef): number => {
  let load = 0;
  for (const sen of state.sentinels) {
    if (!sen.dozing || sen.stunTicks <= 0 || sentinelOffLane(sen)) continue;
    if (sentinelOverPlate(sen, sw)) load += 1;
  }
  return load;
};

/** A sentinel sits this close above the floor it rolls on (its bottom). */
const SENTINEL_FLOOR_GAP = 8;

/** The glass pane under a sentinel's centre, if any. */
const paneUnder = (
  state: SimulationState,
  sen: SentinelState
): PlatformDef | undefined =>
  state.level.platforms.find(
    (p) =>
      isGlass(p) &&
      sen.x > p.x &&
      sen.x < p.x + p.width &&
      Math.abs(sen.y + sen.radius - p.y) <= SENTINEL_FLOOR_GAP
  );

/**
 * `stepGlass`, plus fed sentinels: a pane under a dozing sentinel counts
 * that tick as weighed. A sentinel over a broken pane drops through it, and
 * one that dropped keeps to the floor it landed on.
 */
export const stepVaultGlass = (state: SimulationState): void => {
  const sentinels = state.sentinels;
  if (sentinels.length === 0) {
    stepGlass(state);
    return;
  }
  const before: Record<string, { phase: string; ticks: number }> = {};
  for (const [id, g] of Object.entries(state.glass)) {
    before[id] = { phase: g.phase, ticks: g.ticks };
  }
  stepGlass(state);
  for (const sen of sentinels) {
    if (!sen.dozing || sen.stunTicks <= 0 || sentinelOffLane(sen)) continue;
    const pane = paneUnder(state, sen);
    const g = pane ? state.glass[pane.id] : undefined;
    const was = pane ? before[pane.id] : undefined;
    if (!pane || !g || !was || was.phase === 'broken') continue;
    // Someone else weighed it this tick: already counted.
    if (g.phase === 'broken' || g.ticks === was.ticks + 1) continue;
    g.ticks = was.ticks + 1;
    g.phase = was.phase === 'cracked' ? 'cracked' : 'intact';
    if (g.ticks >= GLASS_BREAK_TICKS) {
      g.phase = 'broken';
      g.ticks = GLASS_REGROW_TICKS;
      state.events.push(`glass-break:${pane.id}`);
    } else if (g.ticks >= GLASS_CRACK_TICKS && g.phase === 'intact') {
      g.phase = 'cracked';
      state.events.push(`glass-crack:${pane.id}`);
    }
  }
  for (const sen of sentinels) {
    if (sen.chained?.gone || sen.chained?.falling) continue;
    const pane = paneUnder(state, sen);
    if (pane && state.glass[pane.id]?.phase === 'broken') {
      // No floor under it now: it falls next tick (`enemyChain.ts`).
      sen.chained ??= {
        displaced: false,
        leashes: [],
        straining: false,
        falling: false,
        vy: 0,
        gone: false,
      };
      sen.chained.displaced = true;
      sen.throughGlass = true;
      continue;
    }
    if (!sen.throughGlass || !sen.chained?.displaced) continue;
    // Landed: its patrol shrinks to the floor it landed on.
    const floor = state.level.platforms.find(
      (p) =>
        !isGlass(p) &&
        !p.solidFor &&
        sen.x >= p.x &&
        sen.x <= p.x + p.width &&
        Math.abs(sen.y + sen.radius - p.y) <= 1
    );
    if (floor) {
      sen.minX = Math.max(sen.minX, floor.x + sen.radius);
      sen.maxX = Math.min(sen.maxX, floor.x + floor.width - sen.radius);
    }
  }
};
