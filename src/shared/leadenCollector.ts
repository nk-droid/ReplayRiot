import type { CollectorPower } from './bosses';
import {
  absorbChain,
  chainEnds,
  ringPoint,
  shackleChains,
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import type { LevelDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  ArrowKind,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';
import { setWaterTarget, waterBedY } from './water';

/**
 * Stage 95 · The Leaden Collector (the Neon Aqueduct's finale, Region 5).
 * Spec: plans/campaign/bosses/leaden-collector.md and stages/stage_095.md.
 *
 * - **He wades the channel floor**, ping-ponging his patrol (or standing),
 *   stopping only to cast.
 * - **Collect (item theft):** while he is in water, a circle of `radius`
 *   around his chest takes anything loose: an arrow entering it, a loose
 *   arrow lying in it, the chrono-key from whoever carries it, and any held
 *   (untied) chain whose hook or line enters it (its owner reforges in
 *   180). A body inside it for `pickpocketTicks` running loses an arrow.
 *   Tied chains are immune. Everything he takes is a deterministic move into
 *   his ledger (`loot`), and a stagger drops it all at his feet.
 * - **Anchor Cast:** at each scheduled tick, with both anchors home, he
 *   throws one at the nearest body standing on a bank (P3: one per side):
 *   a telegraph with a target ring, a flight, then the landing kills every
 *   body within `killRadius` (you fail, an echo is shot). It lies
 *   `lieTicks`, its crown ring a shackle point, then he reels it home
 *   unless a chain is tied on it. He casts again only with both home.
 * - **The haul:** every lying anchor tied (your chain, at a buoy ring that
 *   `floatsOn` a water) and every such buoy risen `risePx` since the tie:
 *   he is hauled out (P1–P2 kneeling on the west bank, P3 dangling). Out of
 *   water: no Collect, the helmet valve is exposed. A tie alone while the
 *   other anchor lies untied makes him resist: the chain strains red and
 *   snaps. The haul holds `tetherTicks` (longer while his damage window
 *   runs), while each buoy stays `holdPx` up and each tier keeps watch
 *   within `watchPx` of its buoy (out of watch for `unwatchedTicks`, that
 *   tie slips). Then the ties snap and he slides back.
 * - **Valve:** a Stun Arrow staggers him (90), drops his loot and opens his
 *   damage window (180); white rim 300. P2: hook the valve-wheel ring in the
 *   window and reel (strength 2) to yank it open. P3: a Resonance Arrow in
 *   the valve in the window.
 * Every rule reads the phase clock and positions, and treats you and your
 * echoes alike (ties: you first, then the older echo).
 */

const ACTOR_W = 28;
const ACTOR_H = 38;
/** A loose arrow from his ledger lies this long (`simulation.ts` PICKUP_TICKS). */
const LOOT_PICKUP_TICKS = 360;
/** A landing anchor reaches this high above the bank. */
const IMPACT_HEIGHT = 64;

type Box = { x: number; y: number; w: number; h: number };

/** What breaks a seal: the haul, the valve stagger, the yank, Resonance. */
export type CollectorSeal = 'haul' | 'stagger' | 'yank' | 'resonance';

/** A bank his anchors land on (where bodies are targets). */
export type CollectorBankDef = {
  x0: number;
  x1: number;
  /** Its top (feet). */
  y: number;
  /** West (-1) or east (1) of the channel: the double cast throws one each. */
  side: -1 | 1;
};

/** One phase of the fight (one segment of the chamber). */
export type CollectorPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** In order; the last is the Phase Break. */
  seals: CollectorSeal[];
  /** The channel floor he wades (his feet). */
  floorY: number;
  startX: number;
  /** Ping-pong between these (east first); without it he stands. */
  patrol?: [number, number];
  /** Cast ticks: each fires once, if both anchors are home. */
  casts: number[];
  /** P3: both anchors at once, one at each side's nearest body. */
  double?: boolean;
  /** Telegraph (default the power's). */
  telegraph?: number;
  /** Lying ticks before he reels a free anchor home (0: until a haul ends). */
  lieTicks: number;
  banks: CollectorBankDef[];
  /** Double cast with nobody on a side: the anchor lands here. */
  fallbackX?: { west: number; east: number };
  /** Where a haul puts him: kneeling on a bank, or dangling. */
  haul: { pose: 'kneel' | 'dangle'; x: number; feetY: number; facing: -1 | 1 };
  /** Waters drained to their beds when he's defeated (the flood). */
  drainOnDefeat?: string[];
  /** Pieces (platforms, plates, rings, water, sluices, the key) only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
};

export type CollectorMode =
  'wade' | 'windup' | 'throw' | 'hauled' | 'stagger' | 'return';

export type AnchorPhase = 'home' | 'aim' | 'flying' | 'lying' | 'reeling';

export type CollectorAnchor = {
  /** Its shackle id (the crown ring). */
  id: string;
  phase: AnchorPhase;
  /** Where it's aimed / lies (centre x, the bank's top). */
  x: number;
  y: number;
  /** Clock of the phase change. */
  at: number;
  /** Who it was thrown at (-1 you, i echo, -2 nobody). */
  target: number;
};

export type CollectorLoot = {
  arrows: ArrowKind[];
  key: boolean;
  chains: number;
};

export type CollectorState = {
  phase: number;
  clock: number;
  mode: CollectorMode;
  modeAt: number;
  /** His feet x while wading, and his patrol heading. */
  x: number;
  dir: -1 | 1;
  facing: -1 | 1;
  anchors: CollectorAnchor[];
  /** Index of the next cast in the phase's list. */
  nextCast: number;
  haulAt: number;
  haulEnds: number;
  /** Where the haul took him from (he slides back here). */
  homeX: number;
  /** Each buoy tie's ring height when it was tied, by chain id. */
  tieY: Record<number, number>;
  /** Ticks each tie's tier has been out of watch, by chain id. */
  unwatched: Record<number, number>;
  /** Ticks each body (slot 0 you, i + 1 echo i) has stood in his reach. */
  pocket: number[];
  loot: CollectorLoot;
  /** Clock of his last theft (the ledger glows). */
  tookAt: number;
  resisting: boolean;
  sealsBroken: number;
  hitAt: number;
  rimUntil: number;
  windowUntil: number;
  /** Consecutive reeling ticks on the valve-wheel ring (P2). */
  yank: number;
  /** Each chain's length on the wheel ring last tick (a reel shortens it). */
  wheelLens: Record<number, number>;
  wheel: Point;
  wheelOffered: boolean;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for his turn. */
export type CollectorContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/** The P2 valve-wheel ring (shackle id). */
export const COLLECTOR_WHEEL = 'collector-wheel';

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's collector power, if the Leaden Collector runs it. */
export const collectorPower = (level: LevelDef): CollectorPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'collector' && level.collector?.length ? p : null;
};

export const collectorPhase = (
  level: LevelDef,
  phase: number
): CollectorPhaseDef | null => level.collector?.[phase] ?? null;

export const isFinalCollectorPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.collector?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * plates, rings, posts, water, sluices and the key (plus what belongs to no
 * layer), and the phase's quiver. Other chambers come back unchanged.
 */
export const collectorPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.collector;
  if (!phases || phases.length === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  const layered = new Set(phases.flatMap((p) => p.layer ?? []));
  const mine = new Set(phases[segment]?.layer ?? []);
  const keep = (item: { id: string }): boolean =>
    !layered.has(item.id) || mine.has(item.id);
  const quiver = phases[segment]?.quiver;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    switches: level.switches.filter(keep),
    key: level.key && keep(level.key) ? level.key : null,
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.water ? { water: level.water.filter(keep) } : {}),
    ...(level.sluices ? { sluices: level.sluices.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createCollectorState = (
  level: LevelDef,
  segment: number
): CollectorState | null => {
  const def = collectorPhase(level, segment);
  const power = collectorPower(level);
  if (!def || !power) return null;
  const anchor = (i: number): CollectorAnchor => ({
    id: `collector-anchor-${i}`,
    phase: 'home',
    x: def.startX,
    y: def.floorY,
    at: 0,
    target: -2,
  });
  return {
    phase: segment,
    clock: 0,
    mode: 'wade',
    modeAt: 0,
    x: def.startX,
    dir: 1,
    facing: 1,
    anchors: [anchor(0), anchor(1)],
    nextCast: 0,
    haulAt: -1,
    haulEnds: -1,
    homeX: def.startX,
    tieY: {},
    unwatched: {},
    pocket: [],
    loot: { arrows: [], key: false, chains: 0 },
    tookAt: -1000,
    resisting: false,
    sealsBroken: 0,
    hitAt: -1000,
    rimUntil: -1,
    windowUntil: -1,
    yank: 0,
    wheelLens: {},
    wheel: { x: 0, y: 0 },
    wheelOffered: false,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const ownerActor = (
  state: SimulationState,
  owner: number
): ActorState | null =>
  owner === -1 ? state.player : (state.ghosts[owner] ?? null);

/** Every body: you (owner -1), then each echo (owner i). */
const bodies = (state: SimulationState): Array<[ActorState, number]> => [
  [state.player, -1],
  ...state.ghosts.map((g, i): [ActorState, number] => [g, i]),
];

/** Hauled (kneeling or dangling): out of his water. */
export const collectorHauled = (g: CollectorState): boolean =>
  g.mode === 'hauled' || g.mode === 'stagger';

/** In his water: Collect is live. */
export const collectorInWater = (g: CollectorState): boolean =>
  !g.broken &&
  !g.defeated &&
  (g.mode === 'wade' || g.mode === 'windup' || g.mode === 'throw');

const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * Math.max(0, Math.min(1, t));

/** His feet now (wading, dragged out, kneeling, dangling, sliding back). */
export const collectorFeet = (
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): Point => {
  if (collectorHauled(g)) {
    const t = (g.clock - g.haulAt) / Math.max(1, power.haul.dragTicks);
    return {
      x: lerp(g.homeX, def.haul.x, t),
      y: lerp(def.floorY, def.haul.feetY, t),
    };
  }
  if (g.mode === 'return') {
    const t = (g.clock - g.modeAt) / Math.max(1, power.haul.returnTicks);
    return {
      x: lerp(def.haul.x, g.homeX, t),
      y: lerp(def.haul.feetY, def.floorY, t),
    };
  }
  return { x: g.x, y: def.floorY };
};

/** The centre of his Collect circle (his chest, wading). */
export const collectorChest = (
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): Point => ({ x: g.x, y: def.floorY - power.aura.chestUp });

const inAura = (p: Point, chest: Point, power: CollectorPower): boolean => {
  const dx = p.x - chest.x;
  const dy = p.y - chest.y;
  return dx * dx + dy * dy <= power.aura.radius * power.aura.radius;
};

/** Whether the segment a–b comes within the Collect circle. */
const segmentInAura = (
  a: Point,
  b: Point,
  chest: Point,
  power: CollectorPower
): boolean => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  let f = len2 > 0 ? ((chest.x - a.x) * vx + (chest.y - a.y) * vy) / len2 : 0;
  f = Math.max(0, Math.min(1, f));
  return inAura({ x: a.x + vx * f, y: a.y + vy * f }, chest, power);
};

/** Whether the ray from (x, y) along (vx, vy) passes within r of c, ahead. */
const rayMeetsCircle = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  c: Point,
  r: number
): boolean => {
  const len2 = vx * vx + vy * vy;
  if (len2 <= 0) return false;
  const f = ((c.x - x) * vx + (c.y - y) * vy) / len2;
  if (f < 0) return false;
  const dx = x + vx * f - c.x;
  const dy = y + vy * f - c.y;
  return dx * dx + dy * dy <= r * r;
};

/** Settled out of the water (the drag is over). */
const settled = (g: CollectorState, power: CollectorPower): boolean =>
  collectorHauled(g) && g.clock - g.haulAt >= power.haul.dragTicks;

/** The helmet valve while he's hauled out and settled, else null. */
export const collectorValve = (
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): Point | null => {
  if (!settled(g, power) || g.broken || g.defeated) return null;
  const o = def.haul.pose === 'dangle' ? power.valve.dangle : power.valve.kneel;
  return {
    x: def.haul.x + def.haul.facing * o.ahead,
    y: def.haul.feetY - o.up,
  };
};

/** His body (arrows snap on it once he's out of the water). */
export const collectorBody = (
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): Box | null => {
  if (g.broken || g.defeated) return null;
  // Dragged out in a spray of water: arrows pass him until he settles.
  if (collectorHauled(g) && !settled(g, power)) return null;
  const feet = collectorFeet(g, def, power);
  const b = !collectorHauled(g)
    ? power.body
    : def.haul.pose === 'dangle'
      ? power.dangleBody
      : power.kneelBody;
  return { x: feet.x - b.w / 2, y: feet.y - b.h, w: b.w, h: b.h };
};

/** The next seal to break, or null once the phase is broken. */
export const collectorNextSeal = (
  g: CollectorState,
  def: CollectorPhaseDef
): CollectorSeal | null => def.seals[g.sealsBroken] ?? null;

export const collectorRimmed = (g: CollectorState): boolean =>
  g.clock < g.rimUntil;

export const collectorInWindow = (g: CollectorState): boolean =>
  g.clock < g.windowUntil;

/** Whether the valve takes a Stun now (gold): out, settled, no white rim. */
export const collectorExposed = (state: SimulationState): boolean => {
  const g = state.collector;
  const power = collectorPower(state.level);
  const def = g ? collectorPhase(state.level, g.phase) : null;
  if (!g || !power || !def || !collectorValve(g, def, power)) return false;
  if (collectorInWindow(g)) return collectorNextSeal(g, def) === 'resonance';
  return !collectorRimmed(g);
};

/** The buoy ring a tied chain's knot sits on, if its ring floats. */
const buoyOf = (
  state: SimulationState,
  c: ChainState
): { x: number; y: number } | null => {
  if (c.phase !== 'tied' || c.tie?.kind !== 'ring') return null;
  const id = c.tie.id;
  const r = (state.level.rings ?? []).find((q) => q.id === id);
  return r?.floatsOn ? ringPoint(state, r) : null;
};

/** The chains tied from an anchor to a buoy ring. */
const buoyTies = (state: SimulationState, a: CollectorAnchor): ChainState[] =>
  shackleChains(state, a.id).filter((c) => buoyOf(state, c) !== null);

/** How far a buoy tie's ring has risen since the knot was tied. */
const risen = (
  state: SimulationState,
  g: CollectorState,
  c: ChainState
): number => {
  const p = buoyOf(state, c);
  const y0 = g.tieY[c.id];
  return p && y0 !== undefined ? y0 - p.y : 0;
};

/** The anchor's crown ring, where a chain hooks it. */
export const anchorRing = (
  a: CollectorAnchor,
  power: CollectorPower
): Point => ({
  x: a.x,
  y: a.y - power.anchor.ringUp,
});

// ── Moves ─────────────────────────────────────────────────────────────────

const setMode = (g: CollectorState, mode: CollectorMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
};

/** On a bank (feet on its top) and on that side. */
const bankOf = (
  def: CollectorPhaseDef,
  a: ActorState,
  side: -1 | 0 | 1
): boolean => {
  if (!a.alive || !a.onGround) return false;
  const feet = a.y + ACTOR_H;
  const cx = a.x + ACTOR_W / 2;
  return def.banks.some(
    (b) =>
      (side === 0 || b.side === side) &&
      Math.abs(feet - b.y) <= 2 &&
      cx >= b.x0 &&
      cx <= b.x1
  );
};

/** The nearest body on a bank (you first on a tie, then the older echo). */
const nearestOnBank = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  side: -1 | 0 | 1
): { owner: number; x: number; y: number } | null => {
  let best: { owner: number; x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const [a, owner] of bodies(state)) {
    if (!bankOf(def, a, side)) continue;
    const cx = a.x + ACTOR_W / 2;
    const d = Math.abs(cx - g.x);
    if (d < bestD) {
      bestD = d;
      best = { owner, x: cx, y: a.y + ACTOR_H };
    }
  }
  return best;
};

/** The bank top under a fallback point (its side's first bank). */
const bankY = (def: CollectorPhaseDef, side: -1 | 1): number =>
  def.banks.find((b) => b.side === side)?.y ?? def.floorY;

const startCast = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef
): void => {
  const aims: Array<{ side: -1 | 1; owner: number; x: number; y: number }> = [];
  if (def.double) {
    for (const side of [-1, 1] as const) {
      const t = nearestOnBank(state, g, def, side);
      const fx = side < 0 ? def.fallbackX?.west : def.fallbackX?.east;
      if (t) aims.push({ side, ...t });
      else if (fx !== undefined) {
        aims.push({ side, owner: -2, x: fx, y: bankY(def, side) });
      }
    }
  } else {
    const t = nearestOnBank(state, g, def, 0);
    if (t) aims.push({ side: t.x < g.x ? -1 : 1, ...t });
  }
  if (aims.length === 0) return;
  for (const aim of aims) {
    const a = g.anchors[aim.side < 0 ? 0 : 1]!;
    a.phase = 'aim';
    a.x = aim.x;
    a.y = aim.y;
    a.at = g.clock;
    a.target = aim.owner;
    state.events.push(
      `collector-cast:${a.id}:${aim.owner}:${Math.round(aim.x)}`
    );
  }
  if (!def.double) g.facing = aims[0]!.x < g.x ? -1 : 1;
  setMode(g, 'windup');
  state.events.push(`collector-windup:${def.double ? 'double' : 'single'}`);
};

/** An anchor lands: everyone in its reach is crushed (you fail, echoes shot). */
const land = (
  state: SimulationState,
  a: CollectorAnchor,
  power: CollectorPower,
  ctx: CollectorContext
): void => {
  a.phase = 'lying';
  a.at = state.collector?.clock ?? 0;
  state.events.push(`collector-anchor-land:${a.id}:${Math.round(a.x)}`);
  const r = power.anchor.killRadius;
  const zone: Box = {
    x: a.x - r,
    y: a.y - IMPACT_HEIGHT,
    w: 2 * r,
    h: IMPACT_HEIGHT,
  };
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || !boxesOverlap(zone, actorBox(gh))) return;
    ctx.endClone(gh, 'shot');
    // An Aegis may take it: then the echo lives on.
    if (!gh.alive) state.events.push(`clone-shot:${i}:collector`);
  });
  if (state.player.alive && boxesOverlap(zone, actorBox(state.player))) {
    ctx.failRun('collector', 'Crushed under his anchor!');
  }
};

/** Every chain on an anchor lets go (it's reeled, or he breaks free). */
const freeAnchor = (state: SimulationState, a: CollectorAnchor): void => {
  for (const c of shackleChains(state, a.id)) {
    state.events.push(`collector-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

const reelHome = (
  state: SimulationState,
  g: CollectorState,
  a: CollectorAnchor
): void => {
  freeAnchor(state, a);
  a.phase = 'reeling';
  a.at = g.clock;
  state.events.push(`collector-reel:${a.id}`);
};

const phaseBreak = (state: SimulationState, g: CollectorState): void => {
  if (!isFinalCollectorPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('collector-defeated');
  // The flood drains.
  const def = collectorPhase(state.level, g.phase);
  for (const id of def?.drainOnDefeat ?? []) {
    const w = (state.level.water ?? []).find((x) => x.id === id);
    if (w)
      setWaterTarget(state, id, waterBedY(w), Math.max(0.5, w.height / 120));
  }
};

const breakSeal = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  kind: CollectorSeal,
  owner: number
): boolean => {
  if (collectorNextSeal(g, def) !== kind) return false;
  g.sealsBroken += 1;
  g.hitAt = g.clock;
  state.events.push(`collector-seal:${kind}:${owner}:${g.sealsBroken}`);
  if (g.sealsBroken >= def.seals.length) phaseBreak(state, g);
  return true;
};

/** Everything in his ledger drops at his feet as pickups (and the key). */
const dropLoot = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  const feet = collectorFeet(g, def, power);
  const { loot } = g;
  const n = loot.arrows.length;
  loot.arrows.forEach((kind, i) => {
    const id = state.nextArrowId;
    state.nextArrowId += 1;
    state.pickups.push({
      id,
      kind,
      x: feet.x + (i - (n - 1) / 2) * 14,
      y: feet.y - 30,
      vy: 0,
      ticksLeft: LOOT_PICKUP_TICKS,
    });
    state.events.push(`pickup-dropped:${id}`);
  });
  if (loot.key) {
    state.keyPosition = {
      x: feet.x - def.haul.facing * 40,
      y: feet.y - 24,
    };
    state.keyCollected = false;
    state.keyCarrier = null;
  }
  state.events.push(
    `collector-dropped:${n}:${loot.key ? 1 : 0}:${loot.chains}`
  );
  g.loot = { arrows: [], key: false, chains: 0 };
};

const stagger = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower,
  owner: number
): void => {
  state.events.push(`collector-stagger:${owner}`);
  g.windowUntil = g.clock + power.damageWindowTicks;
  g.rimUntil = g.clock + power.staggerCooldownTicks;
  g.haulEnds = Math.max(g.haulEnds, g.windowUntil);
  setMode(g, 'stagger');
  dropLoot(state, g, def, power);
  breakSeal(state, g, def, 'stagger', owner);
};

const startHaul = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  // A cast in hand is dropped home.
  for (const a of g.anchors) {
    if (a.phase === 'aim' || a.phase === 'flying') a.phase = 'home';
  }
  g.homeX = g.x;
  g.haulAt = g.clock;
  g.haulEnds = g.clock + power.haul.tetherTicks;
  g.unwatched = {};
  g.resisting = false;
  g.facing = def.haul.facing;
  setMode(g, 'hauled');
  state.events.push(`collector-hauled:${def.haul.pose}`);
  breakSeal(state, g, def, 'haul', -1);
};

const endHaul = (
  state: SimulationState,
  g: CollectorState,
  why: string
): void => {
  state.events.push(`collector-free:${why}`);
  for (const a of g.anchors) {
    if (a.phase === 'lying') reelHome(state, g, a);
  }
  g.wheelOffered = false;
  setMode(g, 'return');
};

// ── His turn ──────────────────────────────────────────────────────────────

/** Ping-pong along the patrol while both anchors are home or lying. */
const walk = (
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  const p = def.patrol;
  if (!p) return;
  g.x += g.dir * power.speed;
  if (g.x >= p[1]) {
    g.x = p[1];
    g.dir = -1;
  } else if (g.x <= p[0]) {
    g.x = p[0];
    g.dir = 1;
  }
  g.facing = g.dir;
};

/** The anchors' flight, landing, lie and reel. */
const stepAnchors = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower,
  ctx: CollectorContext
): void => {
  const telegraph = def.telegraph ?? power.anchor.telegraph;
  if (g.mode === 'windup' && g.clock - g.modeAt >= telegraph) {
    for (const a of g.anchors) {
      if (a.phase !== 'aim') continue;
      a.phase = 'flying';
      a.at = g.clock;
      state.events.push(`collector-throw:${a.id}`);
    }
    setMode(g, 'throw');
  }
  if (g.mode === 'throw' && g.clock - g.modeAt >= power.anchor.flight) {
    for (const a of g.anchors) {
      if (a.phase !== 'flying') continue;
      land(state, a, power, ctx);
      if (state.status !== 'running') return;
    }
    setMode(g, 'wade');
  }
  for (const a of g.anchors) {
    if (a.phase === 'reeling' && g.clock - a.at >= power.anchor.reelTicks) {
      a.phase = 'home';
      a.at = g.clock;
    }
    if (
      a.phase === 'lying' &&
      !collectorHauled(g) &&
      def.lieTicks > 0 &&
      g.clock - a.at >= def.lieTicks &&
      !shackleChains(state, a.id).some((c) => c.phase === 'tied')
    ) {
      reelHome(state, g, a);
    }
  }
};

/** Buoy ties: record each knot's height; haul, or resist a lone one. */
const stepHaulCheck = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  const lying = g.anchors.filter((a) => a.phase === 'lying');
  for (const a of lying) {
    for (const c of buoyTies(state, a)) {
      if (g.tieY[c.id] === undefined) g.tieY[c.id] = buoyOf(state, c)!.y;
    }
  }
  if (collectorHauled(g) || g.mode === 'return' || lying.length === 0) {
    return;
  }
  const ready = lying.map((a) =>
    buoyTies(state, a).filter((c) => risen(state, g, c) >= power.haul.risePx)
  );
  if (ready.every((cs) => cs.length > 0)) {
    startHaul(state, g, def, power);
    return;
  }
  // A buoy pulls on one anchor while another lies free: he resists.
  const pulling = ready.flat();
  if (pulling.length > 0 && !g.resisting) {
    state.events.push('collector-resist');
  }
  g.resisting = pulling.length > 0;
  for (const c of pulling) strainChain(c);
};

/** While hauled: the buoys must stay up and each tier keep watch. */
const stepHauled = (
  state: SimulationState,
  g: CollectorState,
  power: CollectorPower
): void => {
  if (g.mode === 'stagger' && g.clock - g.modeAt >= power.staggerTicks) {
    setMode(g, 'hauled');
  }
  let holds = true;
  for (const a of g.anchors) {
    if (a.phase !== 'lying') continue;
    let held = false;
    for (const c of buoyTies(state, a)) {
      const tier = ownerActor(state, c.owner);
      const buoy = buoyOf(state, c)!;
      const watched =
        tier !== null &&
        tier.alive &&
        Math.abs(tier.x + ACTOR_W / 2 - buoy.x) <= power.haul.watchPx;
      const n = watched ? 0 : (g.unwatched[c.id] ?? 0) + 1;
      g.unwatched[c.id] = n;
      if (n > power.haul.unwatchedTicks) {
        state.events.push(`collector-slipped:${c.owner}`);
        snapChain(state, c, 'tension');
        continue;
      }
      if (risen(state, g, c) >= power.haul.holdPx) held = true;
    }
    if (!held) holds = false;
  }
  if (!holds) {
    endHaul(state, g, 'slack');
    return;
  }
  if (g.mode === 'hauled' && g.clock >= g.haulEnds && !collectorInWindow(g)) {
    endHaul(state, g, 'tether');
  }
};

/** Collect: arrows lying in reach, pockets, the key, held chains. */
const stepCollect = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  const loot = g.loot;
  if (!collectorInWater(g)) {
    g.pocket = [];
    return;
  }
  const chest = collectorChest(g, def, power);
  const took = (what: string): void => {
    g.tookAt = g.clock;
    state.events.push(`collector-took:${what}`);
  };
  // Loose arrows lying in his reach.
  if (state.pickups.length > 0) {
    state.pickups = state.pickups.filter((pk) => {
      if (!inAura(pk, chest, power)) return true;
      loot.arrows.push(pk.kind);
      took(`pickup:${pk.id}:${pk.kind}`);
      return false;
    });
  }
  // Pickpocket: a body in his reach this long loses an arrow.
  for (const [a, owner] of bodies(state)) {
    const slot = owner + 1;
    const inside = a.alive && inAura(centre(a), chest, power);
    const n = inside ? (g.pocket[slot] ?? 0) + 1 : 0;
    g.pocket[slot] = n;
    if (n < power.aura.pickpocketTicks || !a.bow) continue;
    g.pocket[slot] = 0;
    const bow = a.bow;
    const kinds: ArrowKind[] = [bow.nocked, 'stun', 'resonance', 'anchor'];
    const kind = kinds.find((k) => bow[k] > 0);
    if (!kind) continue;
    bow[kind] -= 1;
    if (bow[bow.nocked] <= 0) bow.nocked = 'stun';
    loot.arrows.push(kind);
    took(`pocket:${owner}:${kind}`);
  }
  // The key, from whoever carries it.
  const carrier = state.keyCarrier;
  if (state.keyCollected && carrier !== null && carrier !== undefined) {
    const a = ownerActor(state, carrier);
    if (a?.alive && inAura(centre(a), chest, power)) {
      state.keyCollected = false;
      state.keyCarrier = null;
      state.keyPosition = null;
      loot.key = true;
      took(`key:${carrier}`);
    }
  }
  // Held (untied) chains whose hook or line enters his reach.
  for (const c of [...(state.chain?.chains ?? [])]) {
    if (c.phase !== 'flying' && c.phase !== 'attached') continue;
    const ends = chainEnds(state, c);
    if (!ends || !segmentInAura(ends.holder, ends.target, chest, power)) {
      continue;
    }
    loot.chains += 1;
    took(`chain:${c.owner}`);
    absorbChain(state, c);
  }
};

/** P2's yank: the valve-wheel ring, reeled hard enough in his window. */
const stepWheel = (
  state: SimulationState,
  g: CollectorState,
  def: CollectorPhaseDef,
  power: CollectorPower
): void => {
  const valve = collectorValve(g, def, power);
  g.wheelOffered =
    valve !== null &&
    collectorInWindow(g) &&
    collectorNextSeal(g, def) === 'yank';
  if (valve) {
    g.wheel = {
      x: valve.x + def.haul.facing * power.wheel.ahead,
      y: valve.y - power.wheel.up,
    };
  }
  if (!g.wheelOffered) {
    g.yank = 0;
    g.wheelLens = {};
    return;
  }
  // A reel shortens the chain each tick (the reeler is hauled up to it).
  const strength = state.chain?.kit.strength ?? 0;
  const lens: Record<number, number> = {};
  const reelers: ChainState[] = [];
  for (const c of shackleChains(state, COLLECTOR_WHEEL)) {
    if (c.phase !== 'attached') continue;
    lens[c.id] = c.length;
    const was = g.wheelLens[c.id];
    if (was !== undefined && c.length < was - 0.5) reelers.push(c);
  }
  g.wheelLens = lens;
  g.yank = reelers.length * strength >= power.wheel.strength ? g.yank + 1 : 0;
  if (g.yank >= power.wheel.yankTicks) {
    const owner = reelers[0]?.owner ?? -1;
    state.events.push(`collector-yank:${owner}`);
    breakSeal(state, g, def, 'yank', owner);
  }
};

/** The anchors' crown rings and (P2) the valve-wheel ring. */
const publish = (
  state: SimulationState,
  g: CollectorState,
  power: CollectorPower
): void => {
  const points: ShacklePoint[] = [];
  if (!g.broken) {
    for (const a of g.anchors) {
      if (a.phase !== 'lying') continue;
      const ring = anchorRing(a, power);
      points.push({
        id: a.id,
        x: ring.x,
        y: ring.y,
        hookable: true,
        catchBox: {
          x: a.x - power.anchor.catchW / 2,
          y: a.y - power.anchor.catchH,
          w: power.anchor.catchW,
          h: power.anchor.catchH,
        },
      });
    }
  }
  if (g.wheelOffered && !g.broken && !g.defeated) {
    points.push({
      id: COLLECTOR_WHEEL,
      x: g.wheel.x,
      y: g.wheel.y,
      hookable: true,
    });
  }
  state.shackles = points;
};

/** A key carrier who died drops the key where they fell. */
const stepKeyCarrier = (state: SimulationState): void => {
  const carrier = state.keyCarrier;
  if (!state.keyCollected || carrier === null || carrier === undefined) return;
  const a = ownerActor(state, carrier);
  if (a?.alive) return;
  state.keyCollected = false;
  state.keyCarrier = null;
  state.keyPosition = a ? centre(a) : null;
};

/**
 * The Leaden Collector's turn, after every body, chain and arrow moved this
 * tick: anchors (aim, flight, landing, lie, reel), buoy ties (haul or
 * resist), the haul's hold, his walk and casts, Collect, the P2 wheel, and
 * the shackle points for the chain. Arrows hit him in `collectorShotHit`.
 */
export const stepCollector = (
  state: SimulationState,
  ctx: CollectorContext
): void => {
  const g = state.collector;
  const power = collectorPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = collectorPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepKeyCarrier(state);
  stepAnchors(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  stepHaulCheck(state, g, def, power);
  if (collectorHauled(g)) stepHauled(state, g, power);
  if (g.mode === 'return' && g.clock - g.modeAt >= power.haul.returnTicks) {
    g.x = g.homeX;
    setMode(g, 'wade');
  }
  const home = g.anchors.every((a) => a.phase === 'home');
  if (g.mode === 'wade') {
    const due = def.casts[g.nextCast];
    if (home && due !== undefined && g.clock >= due) {
      g.nextCast += 1;
      startCast(state, g, def);
    }
    if (g.mode === 'wade') walk(g, def, power);
  }
  stepCollect(state, g, def, power);
  stepWheel(state, g, def, power);
  publish(state, g, power);
  g.clock += 1;
};

/**
 * An arrow (any owner) in one of the shot's sub-steps. In his water, his
 * reach takes it (into the ledger). Hauled out: the valve first (weak
 * point), then his plates. True when he took or stopped it.
 */
export const collectorShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.collector;
  const power = state.level ? collectorPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = collectorPhase(state.level, g.phase);
  if (!def) return false;
  const owner = shot.owner;
  if (collectorInWater(g)) {
    if (!inAura({ x, y }, collectorChest(g, def, power), power)) return false;
    g.loot.arrows.push(shot.kind);
    g.tookAt = g.clock;
    state.events.push(`collector-took:arrow:${owner}:${shot.kind}`);
    return true;
  }
  const snap = (why: string): boolean => {
    state.events.push(`collector-snap:${why}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const valve = collectorValve(g, def, power);
  const r = power.valve.radius;
  if (valve && (x - valve.x) ** 2 + (y - valve.y) ** 2 <= r * r) {
    const next = collectorNextSeal(g, def);
    if (collectorInWindow(g)) {
      if (next !== 'resonance') return snap('rim');
      if (shot.kind !== 'resonance') return snap('kind');
      state.events.push(`collector-valve:${owner}:resonance`);
      breakSeal(state, g, def, 'resonance', owner);
      return true;
    }
    if (collectorRimmed(g)) return snap('rim');
    if (shot.kind !== 'stun') return snap('kind');
    stagger(state, g, def, power, owner);
    return true;
  }
  // Weak point first: an arrow whose path still crosses the valve flies on.
  if (valve && rayMeetsCircle(x, y, shot.vx, shot.vy, valve, r)) return false;
  const body = collectorBody(g, def, power);
  if (
    body &&
    x > body.x &&
    x < body.x + body.w &&
    y > body.y &&
    y < body.y + body.h
  ) {
    return snap('plate');
  }
  return false;
};

/** The exit portal opens once he is defeated (last phase). */
export const collectorExitOpen = (g: CollectorState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type CollectorWait = {
  until:
    'windup' | 'landed' | 'hauled' | 'exposed' | 'staggered' | 'wheel' | 'wade';
};

/** Whether a `waitForCollector` waypoint is done. */
export const collectorWaitDone = (
  sim: SimulationState,
  w: CollectorWait
): boolean => {
  const g = sim.collector;
  if (!g || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'windup':
      return g.mode === 'windup';
    case 'landed':
      return g.anchors.some((a) => a.phase === 'lying');
    case 'hauled':
      return collectorHauled(g);
    case 'exposed':
      return collectorExposed(sim);
    case 'staggered':
      return g.mode === 'stagger';
    case 'wheel':
      return g.wheelOffered;
    case 'wade':
      return g.mode === 'wade';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const collectorSealCount = (level: LevelDef): number =>
  (level.collector ?? []).reduce((n, p) => n + p.seals.length, 0);

/** The boss bar's pips (true = still standing). */
export const collectorSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.collector;
  if (!g) return [];
  return (state.level.collector ?? []).flatMap((p, i) =>
    p.seals.map((_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const collectorBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.collector;
  const def = g ? collectorPhase(state.level, g.phase) : null;
  const power = collectorPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'His ledger is closed')
      : say('vulnerable', 'The flood drains · to the portal!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  const next = collectorNextSeal(g, def);
  if (collectorHauled(g)) {
    if (!settled(g, power))
      return say('vulnerable', 'Hauled out of his water!');
    if (collectorInWindow(g)) {
      const left = secs(g.windowUntil - g.clock);
      if (next === 'yank') {
        return say(
          'vulnerable',
          `Staggered · ${left}s · hook the valve wheel and reel`
        );
      }
      if (next === 'resonance') {
        return say(
          'vulnerable',
          `Staggered · ${left}s · Resonance in the valve`
        );
      }
      return say('vulnerable', `Staggered · ${left}s`);
    }
    if (collectorRimmed(g)) {
      return say('calm', `Hauled · white rim ${secs(g.rimUntil - g.clock)}s`);
    }
    return say(
      'vulnerable',
      `Hauled · ${secs(g.haulEnds - g.clock)}s · Stun the steaming valve`
    );
  }
  // P3: once the flood has lifted the buoys, it won't lift them again.
  const flood = (state.level.water ?? []).find((w) =>
    def.drainOnDefeat?.includes(w.id)
  )?.rise;
  if (flood && g.clock > flood.startTick + 240 && !collectorHauled(g)) {
    return say('calm', 'The flood is spent · try the phase again');
  }
  if (g.mode === 'return') return say('calm', 'He slides back into his water');
  if (g.mode === 'windup' || g.mode === 'throw') {
    return say(
      'windup',
      def.double
        ? 'Double Anchor Cast · step out of the rings'
        : 'Anchor Cast · step out of the ring'
    );
  }
  if (g.resisting) {
    return say('windup', 'One anchor pulls alone · he resists');
  }
  if (g.anchors.some((a) => a.phase === 'lying')) {
    return say('calm', 'His anchor lies · tie it to a buoy, raise the water');
  }
  const n = g.loot.arrows.length + (g.loot.key ? 1 : 0) + g.loot.chains;
  return say(
    'calm',
    n > 0 ? `Wading · ${n} in his ledger` : 'Wading · anything loose is his'
  );
};
