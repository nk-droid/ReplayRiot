import type { HoundPower } from './bosses';
import {
  CHAIN_TIE_RANGE,
  chainHand,
  chainHolderPoint,
  shackleChains,
  shackleTethers,
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import {
  crusherBox,
  crusherSlamming,
  crusherTicksToSlam,
  type CrusherDef,
} from './machines';
import type { Loadout } from './api';
import {
  damageWindowMultiplier,
  sealHitBonus,
  tetherBonusMultiplier,
} from './satchel';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Stage 41 · Shacklejaw, the Gaoler's Hound (the Gearwork Foundry's
 * mini-boss). Its power is `hound` (`bosses.ts`); this module holds its
 * rules, one phase per segment:
 * - **Hunt** (growl, then charge): it plants and growls 40 ticks at its
 *   target (P1–P2 the nearest body, P3 only you), then charges straight
 *   that way at 6 px/tick for up to 480 px. It bites whatever it touches
 *   (you die, an echo is shot) and runs on. A crate (smashed if wooden), a
 *   wall, a pillar or a slamming crusher stops it: dazed 60 ticks. A charge
 *   that runs out ends in a 60-tick recover.
 * - **Collar ring** (`ShacklePoint` 'collar', a chain target): exposed
 *   while it growls, lies dazed, recovers or rises. A hook that strikes its
 *   body then bites the ring; tie the chain to a ring and it is tethered.
 * - **Tether**: its collar never goes farther from a tie than the chain's
 *   length. Charging away at the end of the chain it **strains**: the chain
 *   goes red and snaps after the kit's over-tension ticks (60), and the
 *   charge runs on. Tied from both sides with no room to move it is
 *   **pinned**: it can't move or turn, and nothing strains (it rears).
 * - **Escape timer**: tethered and not straining, it gnaws one tied chain
 *   through in `gnawTicks` (180; P3 90), the one on its facing side first.
 * - **Guarded knots**: a tied leash with nobody (you or an echo) at its
 *   knot (hand within 24 px) it bites through in `unguardedTicks` (20).
 *   So whoever ties it stays by the ring, and can't also be the one who
 *   shoots: the rings sit on brackets above its lane, it runs under the
 *   guard and strains facing away from it. A held (untied) chain it tears
 *   away as soon as it pulls past the chain's length.
 * - **Lunge**: straining at the end of a chain, it bites 40 px ahead.
 * - **Collar latch** (the weak point): open while it strains or is pinned
 *   (P3: only pinned). A level Stun Arrow from in front, at latch height,
 *   staggers it 120 ticks (seals), then a 240-tick white rim. Anything else
 *   snaps on its iron.
 * - **Crushers**: unstaggered, it leaps clear on the last tick of a
 *   crusher's glow and is never hurt by one; a crusher that slams on it
 *   while it is staggered is a takedown (P2: 2 seals). Its phases beat the
 *   chamber's drop-hammers (`crushers`), from the phase start or, for the
 *   exit run, from its defeat.
 * Every rule is a pure function of the phase tick and the run's state, so
 * the server replays a clear exactly. Spec: plans/campaign/bosses/
 * shacklejaw.md and stages/stage_041.md.
 */

/** Its one shackle point: the collar ring. */
export const SHACKLEJAW_COLLAR = 'collar';
/** Two leashes leave it this little room (px of collar travel): pinned. */
const PIN_SLACK = 4;
/** How far a bow arrow flies in a tick (it can be this far past the hasp). */
const ARROW_STEP_PX = 10;

/** A drop-hammer this phase drives: it slams at `first`, then every `every`. */
export type ShacklejawCrusherBeat = {
  crusherId: string;
  first: number;
  every: number;
  /** Count from its defeat (the exit run) instead of the phase start. */
  afterDefeat?: boolean;
};

/** One phase of the fight (one segment of the chamber). */
export type ShacklejawPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seals this phase breaks; the last one is its Phase Break. */
  seals: number;
  /** Seals one latch hit breaks. */
  latchSeals: number;
  /** P2: a crusher that slams on it while it is staggered breaks these. */
  takedown?: { crusherId: string; seals: number };
  /** Where it starts: body centre x and feet y. */
  start: Point;
  /** Which way it starts facing (default: the placement's). */
  facing?: 1 | -1;
  /** Who it hunts: the nearest body (you or an echo), or only you. */
  hunt: 'nearest' | 'runner';
  /** P1–P2: asleep until this tick, then its first growl. */
  wakeTick?: number;
  /** P3: under the grate until `from`, rising (intangible) until `to`. */
  emerge?: { from: number; to: number };
  /** Its escape timer this phase (else the power's). */
  gnawTicks?: number;
  /** How long a leash nobody guards lasts this phase (else the power's). */
  unguardedTicks?: number;
  /** Its latch opens while it strains or is pinned, or only while pinned. */
  latch: 'strain' | 'pinned';
  /** The drop-hammers it beats this phase. */
  crushers?: ShacklejawCrusherBeat[];
  /** The last phase: its defeat turns this circuit on (the kennel gate). */
  defeatSwitch?: string;
  /**
   * Platforms, crates and rings that exist only in this phase. Pieces in
   * no phase's layer exist in all.
   */
  layer: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

export type ShacklejawMode =
  | 'hidden'
  | 'emerge'
  | 'sleep'
  | 'growl'
  | 'charge'
  | 'strain'
  | 'pinned'
  | 'dazed'
  | 'recover'
  | 'stagger';

export type ShacklejawState = {
  phase: number;
  /** Body centre x and feet y. */
  x: number;
  feet: number;
  facing: 1 | -1;
  mode: ShacklejawMode;
  /** The tick the mode began. */
  modeAt: number;
  /** Its growl's target: -1 you, else the echo; -2 nobody. */
  target: number;
  chargeDir: 1 | -1;
  /** px left in this charge. */
  chargeLeft: number;
  /** Escape timer: ticks gnawed since it last bit a chain through. */
  gnaw: number;
  /** Tied to a ring by its collar (this tick), and pinned by two. */
  tethered: boolean;
  pinned: boolean;
  /** The chain it strains against (0: none). */
  straining: number;
  sealsBroken: number;
  /** Of those, broken by latch hits. */
  latchSeals: number;
  /** The last stagger (-1 never) and who caused it (-1 you, else the echo). */
  staggerAt: number;
  staggerOwner: number;
  /** Crates its charges smashed. */
  smashed: string[];
  /** What its last charge ran into, and when (presentation). */
  lastStop: '' | 'crate' | 'wall' | 'leash';
  lastStopAt: number;
  /** Its last leap clear of a crusher (presentation). */
  lastHopAt: number;
  hopFromX: number;
  lastBiteAt: number;
  lastGnawAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

export type ShacklejawContext = {
  actorWidth: number;
  actorHeight: number;
  worldWidth: number;
  /** Where a smashed crate goes (out of the world). */
  worldHeight: number;
  solidPlatforms: PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

type Box = { x: number; y: number; w: number; h: number };

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's hound power, if Shacklejaw runs it. */
export const shacklejawPower = (level: LevelDef): HoundPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'hound' && level.shacklejaw?.length ? p : null;
};

export const shacklejawPhase = (
  level: LevelDef,
  phase: number
): ShacklejawPhaseDef | null => level.shacklejaw?.[phase] ?? null;

export const isFinalShacklejawPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.shacklejaw?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * crates and rings (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const shacklejawPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.shacklejaw;
  if (!phases || phases.length === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  const layered = new Set(phases.flatMap((p) => p.layer));
  const mine = new Set(phases[segment]?.layer ?? []);
  const keep = (item: { id: string }): boolean =>
    !layered.has(item.id) || mine.has(item.id);
  const quiver = phases[segment]?.quiver;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    crates: level.crates.filter(keep),
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createShacklejawState = (
  level: LevelDef,
  segment: number
): ShacklejawState | null => {
  const def = shacklejawPhase(level, segment);
  if (!shacklejawPower(level) || !def) return null;
  const facing = def.facing ?? (level.boss?.faceLeft === false ? 1 : -1);
  return {
    phase: segment,
    x: def.start.x,
    feet: def.start.y,
    facing,
    mode: def.emerge ? 'hidden' : 'sleep',
    modeAt: 0,
    target: -2,
    chargeDir: facing,
    chargeLeft: 0,
    gnaw: 0,
    tethered: false,
    pinned: false,
    straining: 0,
    sealsBroken: 0,
    latchSeals: 0,
    staggerAt: -1,
    staggerOwner: -2,
    smashed: [],
    lastStop: '',
    lastStopAt: -1,
    lastHopAt: -1,
    hopFromX: def.start.x,
    lastBiteAt: -1,
    lastGnawAt: -1,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Its body ──────────────────────────────────────────────────────────────

type Body = Pick<ShacklejawState, 'x' | 'feet' | 'facing'>;

/** Its hitbox: what it bites and where arrows reach it. */
export const shacklejawBox = (sj: Body, power: HoundPower): Box => ({
  x: sj.x - power.bodyW / 2,
  y: sj.feet - power.bodyH,
  w: power.bodyW,
  h: power.bodyH,
});

/** Its whole figure (to the vent tops): a hook strikes it anywhere here. */
export const shacklejawFigure = (sj: Body, power: HoundPower): Box => ({
  x: sj.x - power.bodyW / 2,
  y: sj.feet - power.figureH,
  w: power.bodyW,
  h: power.figureH,
});

/** The collar ring (its shackle point). */
export const shacklejawCollar = (sj: Body, power: HoundPower): Point => ({
  x: sj.x + sj.facing * power.collar.ahead,
  y: sj.feet - power.collar.up,
});

/** The brass latch at its throat (the weak point). */
export const shacklejawLatch = (sj: Body, power: HoundPower): Point => ({
  x: sj.x + sj.facing * power.latch.ahead,
  y: sj.feet - power.latch.up,
});

/** Under the grate or rising: nothing touches it, arrows pass. */
export const shacklejawIntangible = (sj: ShacklejawState): boolean =>
  sj.mode === 'hidden' || sj.mode === 'emerge';

/** Its collar ring takes a hook (it growls, lies dazed, recovers or rises). */
export const shacklejawCollarExposed = (sj: ShacklejawState): boolean =>
  sj.mode === 'growl' ||
  sj.mode === 'dazed' ||
  sj.mode === 'recover' ||
  sj.mode === 'emerge';

export const shacklejawStaggered = (
  sj: ShacklejawState,
  power: HoundPower,
  tick: number,
  loadout?: Loadout
): boolean =>
  sj.staggerAt >= 0 &&
  tick - sj.staggerAt <
    Math.round(power.staggerTicks * damageWindowMultiplier(loadout));

/** The white rim after a stagger: arrows snap off it. */
export const shacklejawRim = (
  sj: ShacklejawState,
  power: HoundPower,
  tick: number,
  loadout?: Loadout
): boolean => {
  if (sj.staggerAt < 0) return false;
  const since = tick - sj.staggerAt;
  const dur = Math.round(power.staggerTicks * damageWindowMultiplier(loadout));
  return since >= dur && since < dur + power.staggerCooldownTicks;
};

/** Its latch hasp hangs open (gold; a white rim still snaps arrows). */
export const shacklejawLatchOpen = (
  sj: ShacklejawState,
  def: ShacklejawPhaseDef
): boolean => {
  if (sj.broken || sj.defeated || sj.mode === 'stagger') return false;
  if (shacklejawIntangible(sj)) return false;
  return def.latch === 'pinned' ? sj.pinned : sj.pinned || sj.mode === 'strain';
};

/** Its escape timer this phase. */
export const shacklejawGnawTicks = (
  def: ShacklejawPhaseDef,
  power: HoundPower,
  loadout?: Loadout
): number =>
  Math.round(
    (def.gnawTicks ?? power.gnawTicks) * tetherBonusMultiplier(loadout)
  );

/** How long a tied leash with nobody at its knot lasts this phase. */
export const shacklejawUnguardedTicks = (
  def: ShacklejawPhaseDef,
  power: HoundPower,
  loadout?: Loadout
): number =>
  Math.round(
    (def.unguardedTicks ?? power.unguardedTicks) *
      tetherBonusMultiplier(loadout)
  );

/** Whether a live body (you or an echo) has its hand at this knot. */
export const shacklejawKnotGuarded = (
  state: SimulationState,
  knot: Point
): boolean =>
  [state.player, ...state.ghosts].some((a) => {
    if (!a.alive) return false;
    const h = chainHand(a);
    const dx = h.x - knot.x;
    const dy = h.y - knot.y;
    return dx * dx + dy * dy <= CHAIN_TIE_RANGE * CHAIN_TIE_RANGE;
  });

/** The growl's telegraph: 0 → 1 as the charge comes, or null. */
export const shacklejawGrowl = (
  sj: ShacklejawState,
  power: HoundPower,
  tick: number
): { progress: number; ticksLeft: number } | null => {
  if (sj.mode !== 'growl') return null;
  const left = Math.max(0, sj.modeAt + power.growlTicks - tick);
  return { progress: 1 - left / power.growlTicks, ticksLeft: left };
};

// ── Leashes ───────────────────────────────────────────────────────────────

/**
 * A tied chain on its collar, as the span of collar x it allows: the circle
 * of radius L round the tie (at x), cut at collar height.
 */
type Leash = { c: ChainState; x: number; lo: number; hi: number };

const leashesOf = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower
): Leash[] =>
  shackleTethers(state, SHACKLEJAW_COLLAR, sj.feet - power.collar.up);

/** The collar's room: the tightest bound each way, and whose it is. */
const roomOf = (
  ls: Leash[]
): { lo: number; hi: number; loBy: Leash | null; hiBy: Leash | null } => {
  let lo = -Infinity;
  let hi = Infinity;
  let loBy: Leash | null = null;
  let hiBy: Leash | null = null;
  for (const l of ls) {
    if (l.lo > lo) {
      lo = l.lo;
      loBy = l;
    }
    if (l.hi < hi) {
      hi = l.hi;
      hiBy = l;
    }
  }
  return { lo, hi, loBy, hiBy };
};

/** Tied from both sides with no room to move. */
const pinnedBy = (ls: Leash[], collarX: number): boolean => {
  if (!ls.some((l) => l.x < collarX - 1)) return false;
  if (!ls.some((l) => l.x > collarX + 1)) return false;
  const room = roomOf(ls);
  return room.hi - room.lo <= PIN_SLACK;
};

const refreshLeash = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower
): Leash[] => {
  const ls = leashesOf(state, sj, power);
  sj.tethered = ls.length > 0;
  sj.pinned = pinnedBy(ls, shacklejawCollar(sj, power).x);
  return ls;
};

/** Turns to face `dir`, keeping its collar within its leashes. */
const turn = (
  sj: ShacklejawState,
  power: HoundPower,
  dir: 1 | -1,
  ls: Leash[]
): void => {
  if (dir === sj.facing || sj.pinned) return;
  sj.facing = dir;
  if (ls.length === 0) return;
  const room = roomOf(ls);
  const cx = sj.x + dir * power.collar.ahead;
  if (room.lo > room.hi) return;
  const clamped = Math.max(room.lo, Math.min(room.hi, cx));
  sj.x += clamped - cx;
};

// ── Its turn ──────────────────────────────────────────────────────────────

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState, ctx: ShacklejawContext): Box => ({
  x: a.x,
  y: a.y,
  w: ctx.actorWidth,
  h: ctx.actorHeight,
});

const setMode = (
  sj: ShacklejawState,
  mode: ShacklejawMode,
  tick: number
): void => {
  sj.mode = mode;
  sj.modeAt = tick;
  if (mode !== 'strain') sj.straining = 0;
};

/** Who it hunts: the nearest live body (P1–P2), or only you (P3). */
const pickTarget = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  power: HoundPower,
  ctx: ShacklejawContext
): { idx: number; cx: number } | null => {
  const hx = sj.x;
  const hy = sj.feet - power.bodyH / 2;
  let best: { idx: number; cx: number; d2: number } | null = null;
  const consider = (a: ActorState, idx: number): void => {
    if (!a.alive) return;
    const cx = a.x + ctx.actorWidth / 2;
    const cy = a.y + ctx.actorHeight / 2;
    const d2 = (cx - hx) * (cx - hx) + (cy - hy) * (cy - hy);
    if (!best || d2 < best.d2) best = { idx, cx, d2 };
  };
  consider(state.player, -1);
  if (def.hunt === 'nearest') {
    state.ghosts.forEach((g) => consider(g, g.ghostIndex));
  }
  const found = best as { idx: number; cx: number; d2: number } | null;
  return found ? { idx: found.idx, cx: found.cx } : null;
};

const startGrowl = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  power: HoundPower,
  ctx: ShacklejawContext,
  ls: Leash[]
): void => {
  setMode(sj, 'growl', state.tick);
  const target = pickTarget(state, sj, def, power, ctx);
  sj.target = target ? target.idx : -2;
  if (target && Math.abs(target.cx - sj.x) > 0.5) {
    turn(sj, power, target.cx < sj.x ? -1 : 1, ls);
  }
  sj.chargeDir = sj.facing;
  state.events.push(`shacklejaw-growl:${sj.target}`);
};

const startCharge = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower
): void => {
  setMode(sj, 'charge', state.tick);
  sj.chargeDir = sj.facing;
  sj.chargeLeft = power.chargeMaxPx;
  state.events.push(`shacklejaw-charge:${sj.chargeDir}`);
};

/** What stands in its way: the face nearest ahead within this step. */
const obstacleAhead = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower,
  ctx: ShacklejawContext,
  front: number,
  next: number
): { face: number; crate: string; wood: boolean } | null => {
  const dir = sj.chargeDir;
  const top = sj.feet - power.bodyH;
  const ahead = (face: number): boolean =>
    dir < 0
      ? face <= front + 0.5 && face >= next
      : face >= front - 0.5 && face <= next;
  const nearer = (face: number, than: number): boolean =>
    dir < 0 ? face > than : face < than;
  let best: { face: number; crate: string; wood: boolean } | null = null;
  const offer = (face: number, crate = '', wood = false): void => {
    if (!ahead(face)) return;
    if (!best || nearer(face, best.face)) best = { face, crate, wood };
  };
  const inBand = (y: number, h: number): boolean =>
    y < sj.feet - 0.5 && y + h > top + 0.5;
  offer(dir < 0 ? 0 : ctx.worldWidth);
  for (const p of ctx.solidPlatforms) {
    if (p.style === 'ledge' || p.solidFor) continue;
    if (!inBand(p.y, p.height)) continue;
    offer(dir < 0 ? p.x + p.width : p.x);
  }
  for (const c of state.crates) {
    if (!inBand(c.y, c.size)) continue;
    const mat = state.level.crates.find((d) => d.id === c.id)?.material;
    offer(dir < 0 ? c.x + c.size : c.x, c.id, !mat || mat === 'wood');
  }
  for (const g of state.ghosts) {
    if (g.fate !== 'petrified' || !inBand(g.y, ctx.actorHeight)) continue;
    offer(dir < 0 ? g.x + ctx.actorWidth : g.x);
  }
  // A crusher's head on the floor is iron in its way.
  for (const def of state.level.crushers ?? []) {
    const stroke = state.crusherStrokes?.[def.id];
    if (!crusherSlamming(def, state.tick, stroke)) continue;
    if (state.jammedCrushers?.[def.id]) continue;
    const box = crusherBox(def);
    if (!inBand(box.y, box.h)) continue;
    offer(dir < 0 ? box.x + box.w : box.x);
  }
  return best;
};

/**
 * One tick of a charge (or of straining, or of lunging pinned): on until
 * something stops it, the end of a chain holds it (strain), or the charge
 * runs out.
 */
const stepCharge = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower,
  ctx: ShacklejawContext,
  ls: Leash[]
): void => {
  const t = state.tick;
  if (sj.pinned) {
    if (sj.mode !== 'pinned') {
      setMode(sj, 'pinned', t);
      state.events.push('shacklejaw-pinned');
    }
    return;
  }
  const dir = sj.chargeDir;
  const half = power.bodyW / 2;
  const step = Math.min(power.chargePxPerTick, sj.chargeLeft);
  const front = sj.x + dir * half;
  const want = sj.x + dir * step;
  // The end of its leash, as the farthest body x it may reach that way.
  const room = roomOf(ls);
  const bound = dir < 0 ? room.lo : room.hi;
  const by = dir < 0 ? room.loBy : room.hiBy;
  const leashX = by ? bound - dir * power.collar.ahead : NaN;
  const held = by !== null && (dir < 0 ? leashX >= want : leashX <= want);
  const reach = held ? leashX : want;
  const hit = obstacleAhead(state, sj, power, ctx, front, reach + dir * half);
  if (hit) {
    sj.x = hit.face - dir * half;
    sj.lastStopAt = t;
    if (hit.crate && hit.wood) {
      const crate = state.crates.find((c) => c.id === hit.crate);
      if (crate) {
        crate.y = ctx.worldHeight + 400;
        crate.vy = 0;
        crate.hung = true;
      }
      // A chain on the crate goes with its splinters.
      for (const c of [...(state.chain?.chains ?? [])]) {
        if (c.target?.kind !== 'crate' || c.target.id !== hit.crate) continue;
        if (c.phase === 'attached' || c.phase === 'tied') {
          snapChain(state, c, 'cut');
        }
      }
      sj.smashed.push(hit.crate);
      sj.lastStop = 'crate';
      state.events.push(`shacklejaw-smash:${hit.crate}`);
    } else {
      sj.lastStop = 'wall';
      state.events.push(`shacklejaw-impact:${Math.round(hit.face)}`);
    }
    setMode(sj, 'dazed', t);
    return;
  }
  if (held && by) {
    sj.x = leashX;
    if (sj.mode !== 'strain') {
      setMode(sj, 'strain', t);
      sj.lastStop = 'leash';
      sj.lastStopAt = t;
      state.events.push(`shacklejaw-strain:${by.c.id}`);
    }
    sj.straining = by.c.id;
    return;
  }
  if (sj.mode !== 'charge') setMode(sj, 'charge', t);
  sj.x = want;
  sj.chargeLeft -= step;
  if (sj.chargeLeft <= 0) {
    setMode(sj, 'recover', t);
    state.events.push('shacklejaw-recover');
  }
};

const phaseBreak = (state: SimulationState, sj: ShacklejawState): void => {
  const def = shacklejawPhase(state.level, sj.phase);
  if (!isFinalShacklejawPhase(state.level, sj.phase)) {
    sj.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${sj.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: the collar splits, it comes apart, the kennel gate opens.
  sj.defeated = true;
  sj.defeatedAt = state.tick;
  if (def?.defeatSwitch) state.activeSwitches[def.defeatSwitch] = true;
  state.events.push('shacklejaw-defeated');
};

const breakSeals = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  n: number
): void => {
  sj.sealsBroken = Math.min(def.seals, sj.sealsBroken + n);
  if (sj.sealsBroken >= def.seals) phaseBreak(state, sj);
};

/** Arrows that reached its body: the open latch takes a level one, or they snap. */
const stepArrows = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  power: HoundPower
): void => {
  if (shacklejawIntangible(sj)) return;
  const t = state.tick;
  const box = shacklejawBox(sj, power);
  const latch = shacklejawLatch(sj, power);
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    const inside =
      shot.x >= box.x &&
      shot.x <= box.x + box.w &&
      shot.y >= box.y &&
      shot.y <= box.y + box.h;
    if (!inside || sj.broken || sj.defeated) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    const snap = (reason: string): void => {
      state.events.push(`shacklejaw-snap:${reason}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
    };
    // The hasp is at its throat: only a level Stun Arrow from in front, at
    // latch height, gets in.
    if (shot.kind !== 'stun' || shot.vy !== 0 || shot.vx * sj.facing >= 0) {
      snap('iron');
      continue;
    }
    // (An arrow that passed into it while it rose is deep in its body.)
    if (
      Math.abs(shot.y - latch.y) > power.latch.radius ||
      Math.abs(shot.x - latch.x) > power.latch.radius + ARROW_STEP_PX
    ) {
      snap('iron');
      continue;
    }
    if (sj.mode === 'stagger') {
      snap('staggered');
      continue;
    }
    if (shacklejawRim(sj, power, t, state.loadout)) {
      snap('rim');
      continue;
    }
    if (!shacklejawLatchOpen(sj, def)) {
      snap('closed');
      continue;
    }
    // A stagger: it drops flat (the strain stops, so the chain holds).
    const cap = def.seals - (def.takedown?.seals ?? 0);
    const leftBefore = cap - sj.latchSeals;
    // A plain hit's seals, plus any loadout bonus that stops short of the
    // phase's last seal (the bonus never takes a seal away).
    const plain = Math.min(def.latchSeals, leftBefore);
    const bonus = def.takedown ? 0 : sealHitBonus(state.loadout);
    const add = Math.max(
      0,
      plain,
      Math.min(def.latchSeals + bonus, leftBefore - 1)
    );
    sj.latchSeals += add;
    sj.staggerAt = t;
    sj.staggerOwner = owner;
    setMode(sj, 'stagger', t);
    state.events.push(
      `shacklejaw-stagger:${owner}:${Math.min(def.seals, sj.sealsBroken + add)}`
    );
    breakSeals(state, sj, def, add);
  }
  state.shots = kept;
};

/**
 * A crusher about to slam on it: staggered, it is crushed (a takedown);
 * otherwise it leaps clear on the glow's last tick, if its leashes let it.
 */
const stepCrusherSense = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  power: HoundPower,
  ctx: ShacklejawContext,
  ls: Leash[]
): void => {
  const t = state.tick;
  const body = shacklejawBox(sj, power);
  const td = def.takedown;
  if (td && sj.mode === 'stagger') {
    const k = (state.level.crushers ?? []).find((c) => c.id === td.crusherId);
    const stroke = k ? state.crusherStrokes?.[k.id] : undefined;
    if (
      k &&
      crusherSlamming(k, t, stroke) &&
      !state.jammedCrushers?.[k.id] &&
      overlaps(body, crusherBox(k))
    ) {
      state.events.push(`shacklejaw-takedown:${k.id}`);
      breakSeals(state, sj, def, td.seals);
      return;
    }
  }
  if (!power.crusherAware || sj.mode === 'stagger') return;
  for (const k of state.level.crushers ?? []) {
    const stroke = state.crusherStrokes?.[k.id];
    if (crusherTicksToSlam(k, t, stroke) !== 1) continue;
    const col = crusherBox(k);
    if (!overlaps(body, col)) continue;
    const half = power.bodyW / 2;
    const room = roomOf(ls);
    const fits = (x: number): boolean => {
      if (x - half < 0 || x + half > ctx.worldWidth) return false;
      const cx = x + sj.facing * power.collar.ahead;
      return cx >= room.lo - 0.5 && cx <= room.hi + 0.5;
    };
    const east = col.x + col.w + half + 1;
    const west = col.x - half - 1;
    const order =
      Math.abs(east - sj.x) <= Math.abs(west - sj.x)
        ? [east, west]
        : [west, east];
    const to = order.find(fits);
    if (to === undefined) continue;
    sj.hopFromX = sj.x;
    sj.lastHopAt = t;
    sj.x = to;
    setMode(sj, 'recover', t);
    state.events.push(`shacklejaw-leap:${k.id}`);
  }
};

/**
 * Chains on its collar: a held one it pulled past its length is torn away;
 * a tied one nobody guards it bites through; its escape timer runs on its
 * leash.
 */
const stepChainsOnIt = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef,
  power: HoundPower
): void => {
  const t = state.tick;
  const collar = shacklejawCollar(sj, power);
  const unguarded = shacklejawUnguardedTicks(def, power, state.loadout);
  for (const c of shackleChains(state, SHACKLEJAW_COLLAR)) {
    if (c.phase === 'tied' && c.tie) {
      // Its knot: guarded, or bitten through in `unguarded` ticks.
      if (shacklejawKnotGuarded(state, c.tie)) {
        c.chewTicks = 0;
      } else {
        c.chewTicks += 1;
        if (c.chewTicks >= unguarded) {
          state.events.push(`shacklejaw-unguarded:${c.id}:${c.owner}`);
          snapChain(state, c, 'chew');
        }
      }
      continue;
    }
    if (c.phase !== 'attached') continue;
    const hand = chainHolderPoint(state, c);
    if (!hand) continue;
    const hx = hand.x - collar.x;
    const hy = hand.y - collar.y;
    if (Math.sqrt(hx * hx + hy * hy) > c.length + 0.5) {
      state.events.push(`shacklejaw-tore:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  const ls = leashesOf(state, sj, power);
  if (ls.length === 0) {
    sj.gnaw = 0;
    return;
  }
  const busy =
    sj.mode === 'strain' ||
    sj.mode === 'stagger' ||
    sj.mode === 'sleep' ||
    shacklejawIntangible(sj);
  if (busy) return;
  sj.gnaw += 1;
  if (sj.gnaw < shacklejawGnawTicks(def, power, state.loadout)) return;
  // The chain on the side it faces first, else the oldest.
  const ahead = ls.find((l) => (l.x - collar.x) * sj.facing > 0) ?? ls[0];
  sj.gnaw = 0;
  sj.lastGnawAt = t;
  if (!ahead) return;
  state.events.push(`shacklejaw-gnawed:${ahead.c.id}:${ahead.c.owner}`);
  snapChain(state, ahead.c, 'chew');
};

/**
 * It bites whoever touches it: rearing between two leashes, higher;
 * lunging at the end of one, farther ahead.
 */
const stepBites = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower,
  ctx: ShacklejawContext
): void => {
  if (shacklejawIntangible(sj) || sj.mode === 'stagger') return;
  const body = shacklejawBox(sj, power);
  const h = sj.mode === 'pinned' ? power.rearH : power.bodyH;
  // Straining, it lunges: its jaws reach ahead of its front.
  const reach = sj.mode === 'strain' ? power.lungePx : 0;
  const box = {
    x: sj.facing < 0 ? body.x - reach : body.x,
    y: sj.feet - h,
    w: body.w + reach,
    h,
  };
  for (const g of state.ghosts) {
    if (g.alive && overlaps(actorBox(g, ctx), box)) {
      ctx.endClone(g, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (g.alive) continue;
      sj.lastBiteAt = state.tick;
      state.events.push(`clone-shot:${g.ghostIndex}:shacklejaw`);
    }
  }
  if (state.player.alive && overlaps(actorBox(state.player, ctx), box)) {
    ctx.failRun(
      'shacklejaw',
      sj.mode === 'charge' ? 'Run down by Shacklejaw!' : 'Mauled by Shacklejaw!'
    );
    if (!state.player.alive) sj.lastBiteAt = state.tick;
  }
};

/** Its drop-hammers: each switch flips 31 ticks before its slam. */
const beatCrushers = (
  state: SimulationState,
  sj: ShacklejawState,
  def: ShacklejawPhaseDef
): void => {
  const flipAt = state.tick + 31;
  for (const beat of def.crushers ?? []) {
    if (beat.afterDefeat && !sj.defeated) continue;
    const base = beat.afterDefeat ? sj.defeatedAt : 0;
    const k: CrusherDef | undefined = (state.level.crushers ?? []).find(
      (c) => c.id === beat.crusherId
    );
    const sw = k?.triggerSwitchId;
    if (!sw) continue;
    const since = flipAt - base - beat.first;
    if (since < 0 || since % Math.max(1, beat.every) !== 0) continue;
    state.activeSwitches[sw] = !state.activeSwitches[sw];
  }
};

/** Publishes its collar ring for the chain (`SimulationState.shackles`). */
const publishCollar = (
  state: SimulationState,
  sj: ShacklejawState,
  power: HoundPower
): void => {
  if (sj.mode === 'hidden' || sj.broken || sj.defeated) {
    state.shackles = [];
    return;
  }
  const collar = shacklejawCollar(sj, power);
  const point: ShacklePoint = {
    id: SHACKLEJAW_COLLAR,
    x: collar.x,
    y: collar.y,
    hookable: shacklejawCollarExposed(sj),
    catchBox: shacklejawFigure(sj, power),
  };
  state.shackles = [point];
};

/**
 * Shacklejaw's turn, after every body, chain, crusher and arrow moved this
 * tick: its drop-hammers beat, it wakes, growls, charges, strains or lunges
 * pinned, chains on its collar are torn, bitten or gnawed, arrows reach its
 * latch, crushers take it down or it leaps clear, it bites what it touches,
 * and it publishes its collar ring for the chain.
 */
export const stepShacklejaw = (
  state: SimulationState,
  ctx: ShacklejawContext
): void => {
  const sj = state.shacklejaw;
  const power = shacklejawPower(state.level);
  if (!sj || !power || state.status !== 'running') return;
  const def = shacklejawPhase(state.level, sj.phase);
  if (!def) return;
  beatCrushers(state, sj, def);
  if (sj.broken || sj.defeated) {
    state.shackles = [];
    return;
  }
  const t = state.tick;
  let ls = refreshLeash(state, sj, power);

  // Its clock: rising, waking, growls, dazes, recovers and staggers run out.
  if (sj.mode === 'hidden' && def.emerge && t >= def.emerge.from) {
    setMode(sj, 'emerge', t);
    state.events.push('shacklejaw-emerge');
  }
  if (sj.mode === 'emerge' && def.emerge && t > def.emerge.to) {
    startGrowl(state, sj, def, power, ctx, ls);
  }
  if (sj.mode === 'sleep' && t >= (def.wakeTick ?? 0)) {
    startGrowl(state, sj, def, power, ctx, ls);
  }
  if (
    sj.mode === 'stagger' &&
    !shacklejawStaggered(sj, power, t, state.loadout)
  ) {
    setMode(sj, 'recover', t);
  }
  if (sj.mode === 'dazed' && t - sj.modeAt >= power.dazeTicks) {
    startGrowl(state, sj, def, power, ctx, ls);
  }
  if (sj.mode === 'recover' && t - sj.modeAt >= power.recoverTicks) {
    startGrowl(state, sj, def, power, ctx, ls);
  }
  if (sj.mode === 'growl' && t - sj.modeAt >= power.growlTicks) {
    startCharge(state, sj, power);
  }
  ls = refreshLeash(state, sj, power);

  // It moves: charging, straining at the end of a chain, or pinned.
  if (sj.mode === 'pinned' && !sj.pinned) setMode(sj, 'charge', t);
  if (sj.mode === 'charge' || sj.mode === 'strain' || sj.mode === 'pinned') {
    stepCharge(state, sj, power, ctx, ls);
  }

  stepChainsOnIt(state, sj, def, power);
  ls = refreshLeash(state, sj, power);
  stepArrows(state, sj, def, power);
  if (sj.broken || sj.defeated) {
    state.shackles = [];
    return;
  }
  stepCrusherSense(state, sj, def, power, ctx, ls);
  if (sj.broken || sj.defeated) {
    state.shackles = [];
    return;
  }
  refreshLeash(state, sj, power);

  // Straining: the chain it pulls on goes red (and snaps in 60 ticks).
  if (sj.mode === 'strain') {
    const c = shackleChains(state, SHACKLEJAW_COLLAR).find(
      (x) => x.id === sj.straining
    );
    if (c) strainChain(c);
  }
  stepBites(state, sj, power, ctx);
  publishCollar(state, sj, power);
};

/** The kennel gate opens once it is defeated (last phase). */
export const shacklejawExitOpen = (sj: ShacklejawState): boolean => sj.defeated;

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const shacklejawSealCount = (level: LevelDef): number =>
  (level.shacklejaw ?? []).reduce((n, p) => n + p.seals, 0);

/** The boss bar's pips (true = still standing). */
export const shacklejawSealsIntact = (state: SimulationState): boolean[] => {
  const sj = state.shacklejaw;
  if (!sj) return [];
  return (state.level.shacklejaw ?? []).flatMap((p, i) =>
    Array.from({ length: p.seals }, (_, k) => {
      if (i < sj.phase) return false;
      if (i > sj.phase) return true;
      if (sj.broken || sj.defeated) return false;
      return k >= sj.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const shacklejawBar = (
  state: SimulationState
): { state: string; status: string } => {
  const sj = state.shacklejaw;
  const power = shacklejawPower(state.level);
  const def = sj ? shacklejawPhase(state.level, sj.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!sj || !power || !def) return say('calm', '');
  const t = state.tick;
  if (sj.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Off the leash')
      : say('vulnerable', 'Off the leash · to the gate!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  const gnaw =
    sj.tethered && sj.mode !== 'strain'
      ? ` · gnawing ${secs(shacklejawGnawTicks(def, power, state.loadout) - sj.gnaw)}s`
      : '';
  if (sj.mode === 'stagger') return say('vulnerable', 'Staggered');
  if (shacklejawLatchOpen(sj, def)) {
    if (shacklejawRim(sj, power, t, state.loadout)) {
      return say('stop', 'Latch · white rim');
    }
    return sj.pinned
      ? say('vulnerable', `Pinned · latch open${gnaw}`)
      : say('vulnerable', 'Straining · latch open');
  }
  switch (sj.mode) {
    case 'hidden':
      return say(
        'calm',
        `Under the grate · ${secs((def.emerge?.from ?? t) - t)}s`
      );
    case 'emerge':
      return say('windup', 'Rising · collar open');
    case 'sleep':
      return say('calm', `Asleep · wakes in ${secs((def.wakeTick ?? t) - t)}s`);
    case 'growl': {
      const g = shacklejawGrowl(sj, power, t);
      return say('windup', `Growling · charge in ${secs(g?.ticksLeft ?? 0)}s`);
    }
    case 'charge':
      return say('windup', 'Charging!');
    case 'strain':
      return say('windup', 'Straining');
    case 'dazed':
      return say(
        'calm',
        `Dazed · collar open ${secs(sj.modeAt + power.dazeTicks - t)}s${gnaw}`
      );
    case 'recover':
      return say('calm', `Recovering${gnaw}`);
    default:
      return say('calm', gnaw ? gnaw.slice(3) : '');
  }
};
