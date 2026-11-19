import {
  BAT_AMPLITUDE,
  BAT_CONTACT_RADIUS,
  batHittable,
  batPathPos,
  batRingsByBox,
  stunBat,
} from './bats';
import { frozenEchoBellPulse } from './frozenEchoes';
import { isGlass, shatterGlass } from './glass';
import type { BellDef, BellSize, LevelDef, Point } from './levels';
import { miteBox, stunMite } from './mites';
import type { SentinelState, SimulationState } from './simulation';

/**
 * Sanctum bells (`plans/mechanics/environment_objects.md`, stage 96). A bell
 * with a `size` hangs by its crown ring and rings when:
 * - a bow arrow hits its box (a Resonance arrow doubles the pulse),
 * - a chain hooked to its crown ring is reeled (one ring per reel),
 * - a chime bat flies past it (once per pass; that bat is the clapper and
 *   its own ring doesn't stun it),
 * - a body (you or an echo) jumps up into it.
 *
 * A ring sends a pulse from the bell's centre (160 px, 320 for Resonance):
 * Light and Medium enemies inside are stunned 1.5 s, glass panes it touches
 * break (and regrow by the glass rules), corrupted echoes inside are
 * purified, and a `failOnRing` bell fails the attempt.
 *
 * Strikes are queued as they happen and resolved together once a tick, after
 * every body, chain, arrow and bat has moved and before the corruption
 * exposure check. The same rules hold for the runner and echoes.
 *
 * A bell without `size` is the older chime (stage 150): arrows only, purify
 * only (`simulation.ts` `ringBell`); none of this applies to it.
 */

/** Body boxes by size (centred on the bell's x, y). */
export const BELL_SIZES: Record<BellSize, { w: number; h: number }> = {
  small: { w: 40, h: 48 },
  large: { w: 80, h: 96 },
};
/** A sanctum bell's pulse radius; a Resonance arrow doubles it. */
export const BELL_RADIUS = 160;
/** Enemies inside a pulse are stunned this long (1.5 s). */
export const BELL_STUN_TICKS = 90;
/** The legacy chime's arrow hit radius (stage 150). */
const LEGACY_HIT_RADIUS = 20;

export type BellOptions = { size?: BellSize; failOnRing?: boolean };

/** A sanctum bell centred on (x, y): small unless set, pulse 160 px. */
export const sanctumBell = (
  id: string,
  x: number,
  y: number,
  opts: BellOptions = {}
): BellDef => ({
  id,
  x,
  y,
  radius: BELL_RADIUS,
  size: opts.size ?? 'small',
  ...(opts.failOnRing ? { failOnRing: true } : {}),
});

/** Whether a bell is a sanctum bell (sized) rather than a legacy chime. */
export const isSanctumBell = (b: BellDef): boolean => b.size !== undefined;

export type Box = { x: number; y: number; w: number; h: number };

/** A sanctum bell's body box. */
export const bellBox = (b: BellDef): Box => {
  const s = BELL_SIZES[b.size ?? 'small'];
  return { x: b.x - s.w / 2, y: b.y - s.h / 2, w: s.w, h: s.h };
};

/** The crown ring a chain hooks (top centre of the body). */
export const bellCrown = (b: BellDef): Point => ({
  x: b.x,
  y: b.y - BELL_SIZES[b.size ?? 'small'].h / 2,
});

/** The sanctum bells of a level. */
export const sanctumBells = (level: LevelDef): BellDef[] =>
  (level.bells ?? []).filter(isSanctumBell);

/** The bell an arrow point at (x, y) hits, if any (both kinds). */
export const bellShotHit = (
  level: LevelDef,
  x: number,
  y: number
): BellDef | undefined =>
  (level.bells ?? []).find((b) => {
    if (!isSanctumBell(b)) {
      const dx = x - b.x;
      const dy = y - b.y;
      return dx * dx + dy * dy <= LEGACY_HIT_RADIUS * LEGACY_HIT_RADIUS;
    }
    const box = bellBox(b);
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  });

/** A queued strike: the bell, who struck it, and whether it was Resonance. */
export type BellStrike = {
  id: string;
  /** `runner`, `echo-<i>`, `arrow`, `resonance`, `chain` or `bat-<id>`. */
  striker: string;
};

export type BellRing = { tick: number; radius: number; striker: string };

export type BellsState = {
  /** Strikes queued this tick, resolved in `stepBells`. */
  pending: BellStrike[];
  /** Bodies inside each bell's box last tick (-1 you, else echo index). */
  inside: Record<string, number[]>;
  /** Off-path bats inside each bell's reach last tick. */
  batsInside: Record<string, string[]>;
  /** Each chain's last tick reeling taut on a bell (a reel rings once). */
  yanked: Record<string, number>;
  /** Each bell's last ring (the client swings and pulses from it). */
  rung: Record<string, BellRing>;
};

export const createBellsState = (level: LevelDef): BellsState | null => {
  const bells = sanctumBells(level);
  if (bells.length === 0) return null;
  const inside: Record<string, number[]> = {};
  const batsInside: Record<string, string[]> = {};
  for (const b of bells) {
    inside[b.id] = [];
    batsInside[b.id] = [];
  }
  return { pending: [], inside, batsInside, yanked: {}, rung: {} };
};

/** Queues a ring of a sanctum bell (resolved in `stepBells` this tick). */
export const queueBellRing = (
  state: SimulationState,
  id: string,
  striker: string
): void => {
  state.bells?.pending.push({ id, striker });
};

/**
 * Chains reeling on a bell's crown ring (`chain.ts`): each reel rings it
 * once, on its first taut tick (a reel that carries on doesn't).
 */
export const bellChainYank = (
  state: SimulationState,
  bellId: string,
  chainIds: readonly number[]
): void => {
  const bs = state.bells;
  if (!bs) return;
  for (const id of chainIds) {
    const last = bs.yanked[id];
    bs.yanked[id] = state.tick;
    if (last !== state.tick - 1) queueBellRing(state, bellId, 'chain');
  }
};

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Whether a circle touches a box (any part of it). */
const circleTouchesBox = (
  cx: number,
  cy: number,
  r: number,
  box: Box
): boolean => {
  const nx = Math.max(box.x, Math.min(cx, box.x + box.w));
  const ny = Math.max(box.y, Math.min(cy, box.y + box.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
};

const inCircle = (
  cx: number,
  cy: number,
  r: number,
  x: number,
  y: number
): boolean => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;

export type BellHooks = {
  actorWidth: number;
  actorHeight: number;
  /** Purifies a corrupted echo (resume-late). */
  purify: (idx: number) => void;
  /** Stuns an awake sentinel or hound (normal diminishing returns). */
  stunSentinel: (sen: SentinelState, ticks: number) => void;
  /** Fails the attempt (`failOnRing`). */
  failRun: (reason: string) => void;
};

/** Bodies whose head jumps up into a bell this tick (one per entry). */
const bodyStrikes = (
  state: SimulationState,
  bells: readonly BellDef[],
  hooks: BellHooks
): void => {
  const bs = state.bells!;
  const actors = [state.player, ...state.ghosts];
  for (const bell of bells) {
    const box = bellBox(bell);
    const was = bs.inside[bell.id] ?? [];
    const now: number[] = [];
    actors.forEach((a, k) => {
      if (!a.alive) return;
      const key = k === 0 ? -1 : k - 1;
      const body = {
        x: a.x,
        y: a.y,
        w: hooks.actorWidth,
        h: hooks.actorHeight,
      };
      if (!overlaps(body, box)) return;
      now.push(key);
      if (!was.includes(key) && a.vy < 0) {
        queueBellRing(state, bell.id, key === -1 ? 'runner' : `echo-${key}`);
      }
    });
    bs.inside[bell.id] = now;
  }
};

/**
 * Bats that strike a bell this tick. A bat on its path rings a bell once a
 * pass, on the tick it comes nearest the bell's x, if it's within reach
 * across and its flight band reaches the bell; off its path (swooping,
 * climbing, or on the chain: dragged, held back, flying back, dazed) it
 * rings one when it enters the bell's box grown by its radius. A bat bound
 * to a bell rings it on each slack → taut turn of its link (`batYanks`).
 */
const batStrikes = (
  state: SimulationState,
  bells: readonly BellDef[]
): void => {
  const bs = state.bells!;
  const defs = state.level.bats ?? [];
  // Bats were stepped to the next tick's place (`stepBats(tick + 1)`).
  const t = state.tick + 1;
  for (const bell of bells) {
    const { w, h } = BELL_SIZES[bell.size ?? 'small'];
    const box = bellBox(bell);
    const grown = {
      x: box.x - BAT_CONTACT_RADIUS,
      y: box.y - BAT_CONTACT_RADIUS,
      w: box.w + 2 * BAT_CONTACT_RADIUS,
      h: box.h + 2 * BAT_CONTACT_RADIUS,
    };
    const was = bs.batsInside[bell.id] ?? [];
    const now: string[] = [];
    for (const b of state.bats) {
      const def = defs.find((d) => d.id === b.id);
      if (!def || b.destroyed) continue;
      if (b.mode === 'fly' && !b.offPath) {
        const d = Math.abs(b.x - bell.x);
        if (d > w / 2 + BAT_CONTACT_RADIUS) continue;
        if (Math.abs(def.y - bell.y) > h / 2 + BAT_AMPLITUDE) continue;
        const ox = b.portalOffset?.x ?? 0;
        const before = Math.abs(batPathPos(def, t - 1).x + ox - bell.x);
        const after = Math.abs(batPathPos(def, t + 1).x + ox - bell.x);
        if (d <= before && d < after) {
          queueBellRing(state, bell.id, `bat-${b.id}`);
        }
        continue;
      }
      // Off its path (swooping, or dragged, held back or flying back on a
      // chain, dazed too: `bats.ts`), it rings one when it enters the box.
      if (!batRingsByBox(b)) continue;
      const inside =
        b.x >= grown.x &&
        b.x <= grown.x + grown.w &&
        b.y >= grown.y &&
        b.y <= grown.y + grown.h;
      if (!inside) continue;
      now.push(b.id);
      if (!was.includes(b.id)) queueBellRing(state, bell.id, `bat-${b.id}`);
    }
    bs.batsInside[bell.id] = now;
  }
};

/**
 * A chime bat bound to a bell (`bind.ts`, stage 121): each slack → taut
 * turn of its link (`BatState.tautAt`, `bat-taut`) yanks the bell, and it
 * rings with the bat as its clapper (its own ring doesn't stun it).
 */
const batYanks = (state: SimulationState, bells: readonly BellDef[]): void => {
  // Bats were stepped to the next tick's place (`stepBats(tick + 1)`).
  const t = state.tick + 1;
  for (const b of state.bats) {
    if (b.tautAt !== t) continue;
    for (const c of state.chain?.chains ?? []) {
      if (c.phase !== 'tied' || !c.bind || !c.target) continue;
      const ends = [c.target, c.bind.b];
      if (!ends.some((e) => e.kind === 'bat' && e.id === b.id)) continue;
      const bell = ends.find((e) => e.kind === 'bell');
      if (bell && bells.some((x) => x.id === bell.id)) {
        queueBellRing(state, bell.id, `bat-${b.id}`);
      }
    }
  }
};

/** One bell's ring: the pulse's stuns, breaks, purifies (and failure). */
const ringSanctumBell = (
  state: SimulationState,
  bell: BellDef,
  strikes: readonly BellStrike[],
  hooks: BellHooks
): void => {
  const resonance = strikes.some((s) => s.striker === 'resonance');
  const r = bell.radius * (resonance ? 2 : 1);
  const striker = strikes[0]!.striker;
  const clappers = strikes
    .filter((s) => s.striker.startsWith('bat-'))
    .map((s) => s.striker.slice(4));
  state.bells!.rung[bell.id] = { tick: state.tick, radius: r, striker };
  state.events.push(`bell-ring:${bell.id}`);
  state.events.push(`bell-pulse:${bell.id}:${r}:${striker}`);
  const { x, y } = bell;
  // Light and Medium enemies inside are stunned 1.5 s (the clapper isn't).
  for (const b of state.bats) {
    if (b.destroyed || clappers.includes(b.id) || !batHittable(b)) continue;
    if (inCircle(x, y, r, b.x, b.y)) {
      stunBat(b, state.tick, state.events, BELL_STUN_TICKS);
    }
  }
  for (const m of state.mites) {
    if (m.mode === 'stunned') continue;
    const mb = miteBox(m);
    if (inCircle(x, y, r, mb.x + mb.w / 2, mb.y + mb.h / 2)) {
      stunMite(m, state.tick, state.events, BELL_STUN_TICKS);
    }
  }
  for (const sen of state.sentinels) {
    if (sen.stunTicks > 0) continue;
    if (inCircle(x, y, r, sen.x, sen.y)) {
      hooks.stunSentinel(sen, BELL_STUN_TICKS);
    }
  }
  // Glass it touches breaks (and regrows by the glass rules).
  for (const p of state.level.platforms) {
    if (!isGlass(p) || state.glass[p.id]?.phase === 'broken') continue;
    if (
      circleTouchesBox(x, y, r, { x: p.x, y: p.y, w: p.width, h: p.height })
    ) {
      shatterGlass(state, p.id);
    }
  }
  // Corrupted echoes inside are purified (they resume late).
  state.ghosts.forEach((g, i) => {
    if (!g.alive || (g.strain === 'none' && !g.hijack)) return;
    const cx = g.x + hooks.actorWidth / 2;
    const cy = g.y + hooks.actorHeight / 2;
    if (inCircle(x, y, r, cx, cy)) hooks.purify(i);
  });
  // Stage 148: so is a frozen echo (the Kneeling Keeper).
  if (state.frozenEchoes) frozenEchoBellPulse(state, x, y, r);
  if (bell.failOnRing) hooks.failRun('The Silent Bell has spoken.');
};

/**
 * The bells' turn: finds body and bat strikes, then rings every struck
 * bell once (queued arrow and chain strikes included). Runs after bats
 * move and before lamps and the corruption exposure check.
 */
export const stepBells = (state: SimulationState, hooks: BellHooks): void => {
  const bs = state.bells;
  if (!bs) return;
  const bells = sanctumBells(state.level);
  bodyStrikes(state, bells, hooks);
  batStrikes(state, bells);
  batYanks(state, bells);
  // A reel that stopped this tick can ring again on its next reel.
  for (const id of Object.keys(bs.yanked)) {
    if (bs.yanked[id]! < state.tick) delete bs.yanked[id];
  }
  const pending = bs.pending;
  bs.pending = [];
  for (const bell of bells) {
    const strikes = pending.filter((s) => s.id === bell.id);
    if (strikes.length === 0) continue;
    ringSanctumBell(state, bell, strikes, hooks);
    if (state.status !== 'running') return;
  }
};
