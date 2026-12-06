import { INPUT_JUMP, type InputBitmask } from './api';
import {
  CHAIN_HOOK_SPEED,
  CHAIN_TIE_RANGE,
  breakChain,
  chainHand,
  chainTargetPoint,
  moveTarget,
  pullTargetTo,
  startRetract,
  targetWeight,
  type ChainContext,
  type ChainOwnerState,
  type ChainState,
  type ChainTarget,
  type ChainTargetKind,
  type ChainTie,
  type ChainWorldState,
} from './chain';
import type { LevelDef, Point } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * Bind: Chain III's Binding Clasp (`plans/mechanics/chain_system.md` §8,
 * stage 112, `BIND_API.md`).
 *
 * Hook A, then tap CHAIN again (level, or 45° up with Jump held): a second
 * hook flies from the hand, and where it bites B the chain becomes a
 * world-owned link between A and B. The link's length is the chain paid out
 * at that moment: the A side's length plus the second hook's flight (up to
 * the tier length). Stand between A and B and it is taut; stand beyond A
 * and it has twice your distance from A in slack. The maker's chain is spent
 * until any actor taps CHAIN at either end (it unties and zips home), the
 * link snaps, or an end is lost.
 *
 * A bind is an ordinary tied `ChainState` whose knot rides end B (`tie` is
 * B's point, synced every tick) and whose `bind.b` names B; `target` is A.
 * So every rule that knows tied chains (leashes, escape timers, sockets,
 * cannons, cuts, counterweight holds) sees a bind as a tie at B. This
 * module adds the second hook, the bite that makes the link, and the link's
 * own two-ended solve (`solveBinds`), which replaces `enforceLengths` for
 * binds:
 * - the end that moved away this tick drives; the other follows;
 * - a follower no heavier than the drive is towed; otherwise the driver is
 *   stopped at the link's length, with no bounce (belts and ice slides
 *   never strain a bind);
 * - a kinematic driver (a Fixed thing that moved: an older echo, a lift
 *   ring, a boss, a crate riding a mover deck) that can't tow its follower
 *   strains the link (red, then it snaps).
 *
 * Pure functions of the run's state with + − × ÷ and Math.sqrt only, so
 * echoes and the server replay them exactly.
 */

/** End B of a bind (A is the chain's `target`). */
export type BindLink = {
  b: ChainTarget;
  /** The second hook's flight, hand → B (the link is A's length + this). */
  flight: number;
};

/** Ends a bind's second hook can't use (a wheel only redirects a chain). */
const UNBINDABLE: ReadonlySet<ChainTargetKind> = new Set(['pulley']);
/** Tie points: a bind to one is a tie there, made at range. */
const TIE_KINDS: ReadonlySet<ChainTargetKind> = new Set([
  'ring',
  'post',
  'socket',
]);

const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const dist = (a: Point, b: Point): number => len(b.x - a.x, b.y - a.y);
const sameTarget = (a: ChainTarget, b: ChainTarget): boolean =>
  a.kind === b.kind && a.id === b.id;

/** Whether a chamber hands out the Binding Clasp. */
export const levelUsesBind = (level: LevelDef): boolean =>
  Boolean(level.chain?.bind);

/** Whether a chain is a bind (world-owned link between two hooked things). */
export const isBind = (c: ChainState): boolean =>
  c.phase === 'tied' && Boolean(c.bind);

/** Both ends of a bind now (A, then B), or null if one is gone. */
export const bindEnds = (
  state: SimulationState,
  c: ChainState
): { a: Point; b: Point } | null => {
  if (!c.bind || !c.target) return null;
  const a = chainTargetPoint(state, c.target);
  const b = chainTargetPoint(state, c.bind.b);
  return a && b ? { a, b } : null;
};

/**
 * Whether a tied chain or a bind holds this crate (either end): a brake
 * plate (`SwitchDef.blocksOnly: 'bound'`) feels only such a block.
 */
export const crateBound = (state: SimulationState, id: string): boolean =>
  (state.chain?.chains ?? []).some(
    (c) =>
      c.phase === 'tied' &&
      ((c.target?.kind === 'crate' && c.target.id === id) ||
        (c.bind?.b.kind === 'crate' && c.bind.b.id === id))
  );

/**
 * daily-072 (`ChainKitDef.enemyTow`): whether a bind whose A end is a
 * walking enemy of class `cls` tows its B end (no heavier than `cls`):
 * the enemy walks on, unleashed, and `solveBinds` drags B behind it.
 */
export const enemyTowsBind = (
  state: SimulationState,
  c: ChainState,
  cls: number
): boolean =>
  Boolean(state.level.chain?.enemyTow) &&
  c.phase === 'tied' &&
  c.bind !== undefined &&
  targetWeight(state, c.bind.b) <= cls;

/** Binds with either end on this target (e.g. a boss's shackle point). */
export const bindsOn = (
  state: SimulationState,
  kind: ChainTargetKind,
  id: string
): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      isBind(c) &&
      ((c.target?.kind === kind && c.target.id === id) ||
        (c.bind!.b.kind === kind && c.bind!.b.id === id))
  );

const ownerSlot = (actor: ActorState): number =>
  actor.isGhost ? actor.ghostIndex + 1 : 0;

/** The second hook a holder has in flight, if any. */
const secondHook = (
  w: ChainWorldState,
  o: ChainOwnerState
): ChainState | undefined =>
  o.chainId > 0
    ? w.chains.find((c) => c.bindFor === o.chainId && c.phase === 'flying')
    : undefined;

/**
 * The chain an actor has paid out (its held chain's length), for the HUD
 * readout; null while it holds nothing.
 */
export const paidOut = (
  state: SimulationState,
  actor: ActorState
): number | null => {
  const w = state.chain;
  const o = w?.owners[ownerSlot(actor)];
  if (!w || !o || o.chainId <= 0) return null;
  const c = w.chains.find((x) => x.id === o.chainId);
  return c?.phase === 'attached' ? c.length : null;
};

/** How far a hook may fly: a second hook only what's left of the chain. */
export const hookReach = (w: ChainWorldState, c: ChainState): number => {
  if (!c.bindFor) return w.kit.maxLength;
  const a = w.chains.find((x) => x.id === c.bindFor);
  return Math.max(0, w.kit.maxLength - (a?.length ?? w.kit.maxLength));
};

/** A second hook flies past its own A (stand beyond A for slack). */
export const bindSkips = (
  w: ChainWorldState,
  hook: ChainState,
  t: ChainTarget
): boolean => {
  const a = w.chains.find((x) => x.id === hook.bindFor);
  return Boolean(a?.target && sameTarget(a.target, t));
};

/**
 * An actor's CHAIN input while it holds a chain, in a bind kit (call after
 * the press is classified): Jump pressed with the press only aims the
 * second hook (no jump), and presses while a second hook flies are spent.
 */
export const bindInput = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  input: InputBitmask,
  rising: boolean,
  falling: boolean
): void => {
  const w = state.chain;
  if (!w?.kit.bind) return;
  const held = w.chains.find((c) => c.id === o.chainId);
  if (held?.phase !== 'attached') {
    o.bindUp = false;
    return;
  }
  const jump = (input & INPUT_JUMP) !== 0;
  if (rising) {
    if (secondHook(w, o)) {
      o.pressSpent = true;
      return;
    }
    o.bindUp = jump && !o.swing;
    if (o.bindUp && !actor.prevJumpPressed) actor.prevJumpPressed = true;
  } else if (falling && jump) {
    o.bindUp = true;
  }
};

/**
 * A tap while holding a chain, in a bind kit (after the tie-off check):
 * fires the second hook from the hand. Returns false when the tap should
 * let go as before (no clasp, swinging or hanging, a wheel, or a second
 * hook already flying).
 */
export const fireBindHook = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  held: ChainState
): boolean => {
  const w = state.chain;
  if (!w?.kit.bind || o.swing || held.phase !== 'attached') return false;
  if (!held.target || UNBINDABLE.has(held.target.kind)) return false;
  if (secondHook(w, o)) return true;
  const up = Boolean(o.bindUp);
  o.bindUp = false;
  const h = chainHand(actor);
  const step = CHAIN_HOOK_SPEED / 60;
  const diag = step * Math.SQRT1_2;
  w.chains.push({
    id: w.nextId,
    owner: held.owner,
    phase: 'flying',
    x: h.x,
    y: h.y,
    vx: actor.facing * (up ? diag : step),
    vy: up ? -diag : 0,
    ticks: 0,
    blocking: false,
    target: null,
    tie: null,
    length: 0,
    tension: 'slack',
    overTicks: 0,
    charged: 0,
    chewTicks: 0,
    reeling: false,
    hauled: false,
    strained: false,
    arrived: false,
    heavyShown: false,
    hx: h.x,
    hy: h.y,
    tx: h.x,
    ty: h.y,
    bindFor: held.id,
  });
  w.nextId += 1;
  held.reeling = false;
  state.events.push(`bind-fired:${held.owner}:${up ? 45 : 0}`);
  return true;
};

/** The whole chain comes home: the second hook found nothing to bind. */
const missBind = (
  state: SimulationState,
  w: ChainWorldState,
  a: ChainState | undefined,
  hook: ChainState
): void => {
  if (hook.phase !== 'retract') startRetract(w, hook, false);
  hook.blocking = false;
  if (a && (a.phase === 'attached' || a.phase === 'flying')) {
    const at = a.target ? chainTargetPoint(state, a.target) : null;
    if (at) {
      a.x = at.x;
      a.y = at.y;
    }
    startRetract(w, a, true);
  }
  state.events.push(`bind-missed:${hook.owner}`);
};

/** A ring, post or socket end is B; an enemy (a bat too), node or weight end is A. */
const endRank = (t: ChainTarget): number =>
  TIE_KINDS.has(t.kind)
    ? -1
    : t.kind === 'node'
      ? 3
      : t.kind === 'mite' ||
          t.kind === 'sentinel' ||
          t.kind === 'echo' ||
          t.kind === 'bat'
        ? 2
        : t.kind === 'weight'
          ? 1
          : 0;

/** The knot a bind keeps at its B end. */
const knotFor = (b: ChainTarget, at: Point): ChainTie => {
  if (b.kind === 'ring' || b.kind === 'post' || b.kind === 'socket') {
    return { kind: b.kind, id: b.id, x: at.x, y: at.y };
  }
  return { kind: 'bind', id: `${b.kind}:${b.id}`, x: at.x, y: at.y };
};

/**
 * After the hooks fly: a second hook that bit B turns its chain into a
 * bind; one that missed (or bit A again) sends the whole chain home.
 */
export const stepBindHooks = (state: SimulationState): void => {
  const w = state.chain;
  if (!w?.kit.bind) return;
  for (const hook of [...w.chains]) {
    if (!hook.bindFor) continue;
    if (hook.phase === 'flying') continue;
    const a = w.chains.find((c) => c.id === hook.bindFor);
    if (hook.phase === 'retract') {
      // It clanked, ran out of reach or its thrower fell: all of it goes.
      missBind(state, w, a, hook);
      hook.bindFor = 0;
      continue;
    }
    const B0 = hook.target;
    const A0 = a?.phase === 'attached' ? a.target : null;
    if (!a || !A0 || !B0 || sameTarget(A0, B0) || UNBINDABLE.has(B0.kind)) {
      missBind(state, w, a, hook);
      hook.bindFor = 0;
      continue;
    }
    const flight = len(hook.x - hook.hx, hook.y - hook.hy);
    const L = Math.min(w.kit.maxLength, a.length + flight);
    w.chains = w.chains.filter((c) => c !== hook);
    const swap = endRank(B0) > endRank(A0);
    const A = swap ? B0 : A0;
    const B = swap ? A0 : B0;
    const pa = chainTargetPoint(state, A);
    const pb = chainTargetPoint(state, B);
    if (!pa || !pb) {
      missBind(state, w, a, hook);
      continue;
    }
    a.target = A;
    a.bind = { b: B, flight };
    a.tie = knotFor(B, pb);
    a.phase = 'tied';
    a.length = L;
    a.reeling = false;
    a.x = pa.x;
    a.y = pa.y;
    a.hx = pb.x;
    a.hy = pb.y;
    a.tx = pa.x;
    a.ty = pa.y;
    const o = w.owners[a.owner + 1];
    if (o && o.chainId === a.id) {
      o.status = 'tied';
      o.swing = null;
      o.bindUp = false;
    }
    state.events.push(
      `chain-bound:${a.owner}:${A.kind}:${A.id}:${B.kind}:${B.id}:${Math.round(L)}`
    );
  }
};

/**
 * Keeps each bind's knot on its B end (call before anything reads tied
 * chains this tick, and again after the solve). A lost B breaks the bind.
 */
export const syncBinds = (state: SimulationState): void => {
  const w = state.chain;
  if (!w) return;
  for (const c of [...w.chains]) {
    if (c.phase !== 'tied' || !c.bind || !c.tie) continue;
    const pb = chainTargetPoint(state, c.bind.b);
    if (!pb) {
      breakChain(state, c, 'lost');
      continue;
    }
    c.tie.x = pb.x;
    c.tie.y = pb.y;
    const pa = c.target ? chainTargetPoint(state, c.target) : null;
    if (pa) {
      c.x = pa.x;
      c.y = pa.y;
    }
  }
};

/** A bind end within untie reach of a hand (the A end; B is its knot). */
export const bindEndNear = (
  state: SimulationState,
  hand: Point
): ChainState | undefined =>
  state.chain?.chains.find((c) => {
    if (c.phase !== 'tied' || !c.bind || !c.target) return false;
    const pa = chainTargetPoint(state, c.target);
    return pa !== null && dist(hand, pa) <= CHAIN_TIE_RANGE;
  });

// ---------------------------------------------------------------------------
// The link
// ---------------------------------------------------------------------------

/** Whether a crate rides a mover deck (kinematic: it can't be held back). */
const crateOnDeck = (state: SimulationState, id: string): boolean => {
  const crate = state.crates.find((c) => c.id === id);
  if (!crate) return false;
  const bottom = crate.y + crate.size;
  return (state.level.movers ?? []).some((m) => {
    const p = state.movers[m.id];
    return (
      p !== undefined &&
      Math.abs(bottom - p.y) <= 2 &&
      crate.x + crate.size > p.x &&
      crate.x < p.x + m.width
    );
  });
};

/** A crate resting on something (not falling, not hanging on a rope). */
const restingCrate = (state: SimulationState, t: ChainTarget): boolean => {
  if (t.kind !== 'crate') return false;
  const crate = state.crates.find((c) => c.id === t.id);
  return crate !== undefined && !crate.hung && crate.vy === 0;
};

/**
 * Brings end `t` back to within `L` of `H`: a resting crate slides level
 * (never lifted off its floor); anything else as a tied chain pulls it.
 * A sliding ice block pulled back against its slide is braked dead by the
 * ice's own turn next tick (`ice.ts` reads the pull as a brake), so its
 * speed is left alone here: zeroing it would read as a tug the other way.
 */
const pullEnd = (
  state: SimulationState,
  t: ChainTarget,
  H: Point,
  L: number,
  ctx: ChainContext
): void => {
  const T = chainTargetPoint(state, t);
  if (!T || dist(H, T) <= L) return;
  if (restingCrate(state, t)) {
    const dy = T.y - H.y;
    if (Math.abs(dy) < L) {
      const rx = Math.sqrt(L * L - dy * dy);
      const goal = T.x >= H.x ? H.x + rx : H.x - rx;
      moveTarget(state, t, goal - T.x, 0, ctx.platforms);
      return;
    }
  }
  pullTargetTo(state, t, H, L, ctx);
};

/** How hard an end that moved away pulls: ∞ for a kinematic one. */
const driveOf = (state: SimulationState, t: ChainTarget): number => {
  const W = targetWeight(state, t);
  if (!Number.isFinite(W)) return Infinity;
  if (t.kind === 'crate' && crateOnDeck(state, t.id)) return Infinity;
  return W;
};

/**
 * Every bind holds its length (after reels, belts, slides, enemies and
 * counterweights moved this tick): the end that moved away drives, and
 * tows the other if it is strong enough, else it is stopped at the length;
 * a kinematic driver that can't tow strains the link.
 */
export const solveBinds = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain;
  if (!w) return;
  for (const c of w.chains) {
    if (c.phase !== 'tied' || !c.bind || !c.target) continue;
    const A0 = chainTargetPoint(state, c.target);
    const B0 = chainTargetPoint(state, c.bind.b);
    if (!A0 || !B0) continue;
    const d = dist(A0, B0);
    if (d <= c.length + 0.01) continue;
    // Who moved away this tick (along the link)?
    const nx = (A0.x - B0.x) / d;
    const ny = (A0.y - B0.y) / d;
    const mA = (A0.x - c.tx) * nx + (A0.y - c.ty) * ny;
    const mB = -((B0.x - c.hx) * nx + (B0.y - c.hy) * ny);
    const wA = targetWeight(state, c.target);
    const wB = targetWeight(state, c.bind.b);
    // Nobody moved (it formed over-long): the lighter end follows.
    const aDrives = mA > 0.01 || mB > 0.01 ? mA > mB + 1e-6 : wA > wB;
    const D = aDrives ? c.target : c.bind.b;
    const F = aDrives ? c.bind.b : c.target;
    const drive = driveOf(state, D);
    const wF = aDrives ? wB : wA;
    if (wF <= drive) {
      // Strong enough: the follower comes along.
      const PD = chainTargetPoint(state, D)!;
      pullEnd(state, F, PD, c.length, ctx);
    }
    const PF = chainTargetPoint(state, F);
    const PD = chainTargetPoint(state, D);
    if (!PF || !PD) continue;
    if (dist(PF, PD) > c.length + 0.01) {
      // Too heavy, Fixed or blocked: the driver stops at the length, and
      // a kinematic one (a deck, a lift, a boss) out-pulls the link.
      pullEnd(state, D, PF, c.length, ctx);
      if (drive === Infinity) c.strained = true;
    }
  }
  syncBinds(state);
};

/** A chalk hook-from mark on a floor whose top is `y` (drawn only). */
export type BindMarkDef = {
  x: number;
  y: number;
  /** A short note chalked beside it (e.g. the link it measures). */
  label?: string;
};
