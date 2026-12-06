import type { SlowTidePower } from './bosses';
import { shackleChains, snapChain, type ShacklePoint } from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';
import {
  setWaterLevel,
  setWaterTarget,
  waterBedY,
  waterSurfaceY,
} from './water';

/**
 * Stage 88 · The Slowtide Abbot (the Sunken Clock Harbor's finale, Region
 * 5). His power is `slow-tide` (`bosses.ts`); the slow pools themselves
 * are the generic slow field (`slowField.ts`, `WaterDef.slow`). This module
 * holds his rules, one phase per segment. Spec: plans/campaign/bosses/
 * slowtide-abbot.md and stages/stage_088.md.
 * - **He stands only in full basins** and moves between them on a
 *   schedule: emerge (60), stay (480), sink (60), emerge in the next full
 *   basin. A drained destination is skipped; with none full he stays.
 * - **Undertow:** 120 ticks into a stay (then every `undertowEvery`), a
 *   48-tick wind-up and 24-tick charge with the hourglass raised (gold),
 *   then a 60 px-tall wave rolls 720 px along the water line at 300 px/s
 *   (both ways in P3). It sweeps away every body alike (jump it): you
 *   fail, an echo shatters. It refills any drained basin it crosses.
 * - **Stagger:** a Stun Arrow in the exposed hourglass cancels the wave(s),
 *   breaks the stagger seal (once a phase), stuns him 90 ticks and opens a
 *   180-tick damage window. The hourglass is then rimmed white for 300.
 * - **Draining:** when his basin starts to drain and he can act (not
 *   staggered, not in his damage window), he braces and, if another basin
 *   of the phase is full, sinks away to it; P3's abbot instead casts an
 *   emergency refill into his own basin (48-tick tell). A drain that starts
 *   while he can't act goes unanswered.
 * - **Stranded:** his basin runs dry with no other basin full: he kneels
 *   on the basin floor for `strandTicks` (the strand seal). The hourglass
 *   (after the rim) and, in a chain phase, the brass ring on his planted
 *   staff are offered. Phase Breaks: a Stun Arrow (P1), a chain tied from
 *   the staff ring to a post (P2), a Resonance Arrow (P3, defeat).
 * Every rule reads the phase clock, positions and the basins' fill, which
 * the water module derives from the same inputs, so the server replays a
 * clear exactly. Facing "toward the nearest body" treats you and your
 * echoes alike (ties: you, then the older echo).
 */

/** His shackle point: the brass ring on his planted staff (Stranded, P2). */
export const ABBOT_STAFF_RING = 'abbot-staff-ring';

const ACTOR_W = 28;
const ACTOR_H = 38;
/** A brace (the taunt pose) lasts this long before he sinks away. */
const BRACE_TICKS = 20;
/** Emerging, he is out of reach of arrows for this long. */
const EMERGE_INTANGIBLE = 30;

type Box = { x: number; y: number; w: number; h: number };

/** One basin he can stand in (a phase lists the ones it uses). */
export type AbbotBasinDef = {
  id: string;
  /** The water volume that fills it (`LevelDef.water`). */
  waterId: string;
  /** His feet (centre x) when he stands in it. */
  x: number;
  /** The water line when full (his feet; the banks' top). */
  surfaceY: number;
  /** The basin floor (he kneels here when Stranded). */
  floorY: number;
  /** The basin's span (an Undertow crossing it refills it). */
  x0: number;
  x1: number;
  /** Which way he faces in it; 0 = toward the nearest body. */
  face: -1 | 0 | 1;
};

/** One phase of the fight (one segment of the chamber). */
export type AbbotPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** The last seal: a Stun Arrow, a staff tie, or a Resonance Arrow. */
  phaseBreak: 'arrow' | 'chain' | 'resonance';
  basins: AbbotBasinDef[];
  /** Basin ids in visiting order (cycled). */
  schedule: string[];
  /** The first stay starts here (he emerges in the 60 before it). */
  firstStay: number;
  stayTicks: number;
  /** An Undertow this long into each stay, then every `undertowEvery`. */
  undertowAt: number;
  undertowEvery: number;
  /** P3: the Double Undertow rolls both ways. */
  bothWays?: boolean;
  strandTicks: number;
  /** P3: a drain he can answer brings the emergency refill. */
  emergencyRefill?: boolean;
  /**
   * P3: the tide floods the banks (shallow slow films, `waterIds`) at
   * `first`, then every `every`: it rises over `riseTicks`, stands
   * `upTicks` from the flood's start, then ebbs as fast.
   */
  tide?: {
    waterIds: string[];
    first: number;
    every: number;
    upTicks: number;
    riseTicks: number;
  };
  /** Pieces (platforms, posts, rings, plates, levers, water) only in this phase. */
  layer?: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
};

export type AbbotMode =
  | 'emerge'
  | 'stay'
  | 'windup'
  | 'charged'
  | 'recover'
  | 'stagger'
  | 'brace'
  | 'refill'
  | 'sink'
  | 'stranded';

/** An Undertow wave rolling along the water line. */
export type UndertowWave = {
  id: number;
  /** Its front (x), the way it rolls, and the line it rolls on. */
  x: number;
  dir: -1 | 1;
  y: number;
  travelled: number;
  /** Echoes it already caught, basins it already refilled. */
  caught: number[];
  refilled: string[];
};

export type AbbotState = {
  phase: number;
  /** Ticks this phase. */
  clock: number;
  mode: AbbotMode;
  modeAt: number;
  /** The basin he is in (or sinking from), and where he is going. */
  basin: string;
  dest: string;
  x: number;
  facing: -1 | 1;
  stayAt: number;
  stayEndsAt: number;
  nextUndertowAt: number;
  /** The wind-up's directions (both in P3). */
  castDirs: Array<-1 | 1>;
  waves: UndertowWave[];
  nextWaveId: number;
  /** The hourglass is rimmed white until this clock. */
  rimUntil: number;
  /** His damage window runs until this clock (he can't answer a drain). */
  windowUntil: number;
  /** Each basin's fill last tick, by basin id. */
  fills: Record<string, number>;
  strandedAt: number;
  sealStagger: boolean;
  sealStrand: boolean;
  sealsBroken: number;
  hitAt: number;
  /** The staff ring this tick and whether it takes a hook. */
  ring: Point;
  ringOffered: boolean;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for his turn. */
export type AbbotContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  solidPlatforms: PlatformDef[];
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's slow-tide power, if the Slowtide Abbot runs it. */
export const abbotPower = (level: LevelDef): SlowTidePower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'slow-tide' && level.abbot?.length ? p : null;
};

export const abbotPhase = (
  level: LevelDef,
  phase: number
): AbbotPhaseDef | null => level.abbot?.[phase] ?? null;

export const isFinalAbbotPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.abbot?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * posts, rings, plates, levers, water and sluices (plus what belongs to no
 * layer),
 * and the phase's quiver. Other chambers come back unchanged.
 */
export const abbotPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const phases = level.abbot;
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
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.levers ? { levers: level.levers.filter(keep) } : {}),
    ...(level.water ? { water: level.water.filter(keep) } : {}),
    ...(level.sluices ? { sluices: level.sluices.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

const basinOf = (def: AbbotPhaseDef, id: string): AbbotBasinDef | null =>
  def.basins.find((b) => b.id === id) ?? null;

export const createAbbotState = (
  level: LevelDef,
  segment: number
): AbbotState | null => {
  const def = abbotPhase(level, segment);
  const power = abbotPower(level);
  const first = def ? basinOf(def, def.schedule[0] ?? '') : null;
  if (!power || !def || !first) return null;
  const g: AbbotState = {
    phase: segment,
    clock: 0,
    mode: 'emerge',
    modeAt: def.firstStay - power.emergeTicks,
    basin: first.id,
    dest: '',
    x: first.x,
    facing: first.face === -1 ? -1 : 1,
    stayAt: def.firstStay,
    stayEndsAt: def.firstStay + def.stayTicks,
    nextUndertowAt: def.firstStay + def.undertowAt,
    castDirs: [],
    waves: [],
    nextWaveId: 1,
    rimUntil: -1,
    windowUntil: -1,
    fills: {},
    strandedAt: -1,
    sealStagger: false,
    sealStrand: false,
    sealsBroken: 0,
    hitAt: -1000,
    ring: { x: first.x, y: first.surfaceY },
    ringOffered: false,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
  return g;
};

// ── Geometry ──────────────────────────────────────────────────────────────

const dist2 = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

/** The basin he is in now. */
export const abbotBasin = (
  g: AbbotState,
  def: AbbotPhaseDef
): AbbotBasinDef | null => basinOf(def, g.basin);

/** The hourglass while it is a weak point (wind-up, charged, Stranded). */
export const abbotHourglass = (
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): Point | null => {
  const b = abbotBasin(g, def);
  if (!b) return null;
  if (g.mode === 'windup' || g.mode === 'charged') {
    const o = power.hourglass.windup;
    return { x: g.x + g.facing * o.ahead, y: b.surfaceY - o.up };
  }
  if (g.mode === 'stranded') {
    const o = power.hourglass.stranded;
    return { x: g.x + g.facing * o.ahead, y: b.surfaceY - o.up };
  }
  return null;
};

/** The staff ring (where his planted staff would hold it). */
const staffRing = (
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): Point => {
  const b = abbotBasin(g, def);
  return {
    x: g.x + g.facing * power.staffRing.ahead,
    y: (b?.surfaceY ?? 420) - power.staffRing.up,
  };
};

/** His body (arrows snap on it), or null while he is under the water. */
export const abbotBody = (
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): Box | null => {
  const b = abbotBasin(g, def);
  if (!b || g.broken || g.defeated) return null;
  if (g.mode === 'sink') return null;
  if (g.mode === 'emerge' && g.clock - g.modeAt < EMERGE_INTANGIBLE) {
    return null;
  }
  if (g.mode === 'stranded') {
    return {
      x: g.x - power.strandedW / 2,
      y: b.floorY - power.strandedH,
      w: power.strandedW,
      h: power.strandedH,
    };
  }
  return {
    x: g.x - power.bodyW / 2,
    y: b.surfaceY - power.bodyH,
    w: power.bodyW,
    h: power.bodyH,
  };
};

export const abbotRimmed = (g: AbbotState): boolean => g.clock < g.rimUntil;

/** What the phase still needs before its Phase Break. */
const breakNext = (g: AbbotState): boolean => g.sealStagger && g.sealStrand;

/** Whether the hourglass takes a Stun Arrow now (gold). */
export const abbotExposed = (state: SimulationState): boolean => {
  const g = state.abbot;
  if (!g || g.broken || g.defeated) return false;
  if (abbotRimmed(g)) return false;
  if (g.mode === 'stranded') return breakNext(g);
  return g.mode === 'windup' || g.mode === 'charged';
};

/** He can answer a drain: not staggered, Stranded or in his damage window. */
const canAct = (g: AbbotState): boolean =>
  g.mode !== 'stagger' &&
  g.mode !== 'stranded' &&
  g.mode !== 'sink' &&
  g.clock >= g.windowUntil;

const FULL = 0.999;

/** How full this water is now (`water.ts` live surface): 0 dry … 1 full. */
export const basinFill = (state: SimulationState, waterId: string): number => {
  const def = (state.level.water ?? []).find((w) => w.id === waterId);
  if (!def || def.height <= 0) return 0;
  const top = waterSurfaceY(state, waterId) ?? def.y;
  return Math.max(0, Math.min(1, (waterBedY(def) - top) / def.height));
};

/** Pours this water full at once (the Undertow, his refill cast). */
const basinRefill = (state: SimulationState, waterId: string): void => {
  const def = (state.level.water ?? []).find((w) => w.id === waterId);
  if (def) setWaterLevel(state, waterId, def.y);
};

// ── Moves ─────────────────────────────────────────────────────────────────

const setMode = (g: AbbotState, mode: AbbotMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
};

/** Faces the nearest body (you first on a tie, then the older echo). */
const faceNearest = (state: SimulationState, g: AbbotState): void => {
  let best = Infinity;
  let bx = g.x;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const cx = a.x + ACTOR_W / 2;
    const d = Math.abs(cx - g.x);
    if (d < best) {
      best = d;
      bx = cx;
    }
  }
  if (bx !== g.x) g.facing = bx < g.x ? -1 : 1;
};

const faceIn = (
  state: SimulationState,
  g: AbbotState,
  b: AbbotBasinDef
): void => {
  if (b.face === 0) faceNearest(state, g);
  else g.facing = b.face;
};

/** The next full basin after his own in the schedule, or ''. */
const nextFullBasin = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): string => {
  const order = def.schedule;
  const at = Math.max(0, order.indexOf(g.basin));
  for (let k = 1; k <= order.length; k += 1) {
    const id = order[(at + k) % order.length] ?? '';
    if (id === g.basin) continue;
    const b = basinOf(def, id);
    if (b && basinFill(state, b.waterId) >= FULL) return id;
  }
  return '';
};

const startSink = (
  state: SimulationState,
  g: AbbotState,
  dest: string,
  escape: boolean
): void => {
  g.dest = dest;
  g.castDirs = [];
  setMode(g, 'sink');
  state.events.push(`abbot-${escape ? 'escape' : 'sink'}:${g.basin}:${dest}`);
};

/** A held (untied) chain on the staff ring is torn away. */
const tearRing = (state: SimulationState): void => {
  for (const c of shackleChains(state, ABBOT_STAFF_RING)) {
    state.events.push(`abbot-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

const phaseBreak = (state: SimulationState, g: AbbotState): void => {
  if (!isFinalAbbotPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = state.tick;
  g.waves = [];
  state.events.push('abbot-defeated');
};

const breakSeal = (
  state: SimulationState,
  g: AbbotState,
  kind: 'stagger' | 'strand' | 'arrow' | 'chain' | 'resonance',
  owner: number
): void => {
  g.sealsBroken += 1;
  g.hitAt = g.clock;
  state.events.push(`abbot-seal:${kind}:${owner}:${g.sealsBroken}`);
  if (kind === 'stagger') g.sealStagger = true;
  else if (kind === 'strand') g.sealStrand = true;
  else phaseBreak(state, g);
};

const stagger = (
  state: SimulationState,
  g: AbbotState,
  power: SlowTidePower,
  owner: number
): void => {
  state.events.push(`abbot-stagger:${owner}`);
  if (g.mode === 'windup' || g.mode === 'charged') {
    state.events.push('abbot-undertow-cancelled');
  }
  g.castDirs = [];
  g.rimUntil = g.clock + power.staggerCooldownTicks;
  g.windowUntil = g.clock + power.damageWindowTicks;
  setMode(g, 'stagger');
  if (!g.sealStagger) breakSeal(state, g, 'stagger', owner);
};

const strand = (
  state: SimulationState,
  g: AbbotState,
  b: AbbotBasinDef
): void => {
  g.castDirs = [];
  g.strandedAt = g.clock;
  setMode(g, 'stranded');
  state.events.push(`abbot-stranded:${b.id}`);
  // The strand seal counts once he has been staggered (the doc's order).
  if (g.sealStagger && !g.sealStrand) breakSeal(state, g, 'strand', -1);
};

/** He rises where he knelt: his water came back (a new stay). */
const rise = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): void => {
  g.castDirs = [];
  g.stayAt = g.clock;
  g.stayEndsAt = g.clock + def.stayTicks;
  g.nextUndertowAt = g.clock + def.undertowAt;
  setMode(g, 'emerge');
  state.events.push(`abbot-emerge:${g.basin}`);
};

/** Settles him into a stay in basin b (after an emerge or a refill). */
const settle = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): void => {
  setMode(g, 'stay');
  while (g.nextUndertowAt <= g.clock) g.nextUndertowAt += def.undertowEvery;
  state.events.push(`abbot-stay:${g.basin}`);
};

// ── The waves ─────────────────────────────────────────────────────────────

const waveBox = (w: UndertowWave, power: SlowTidePower): Box => {
  const width = power.undertow.waveWidth;
  return {
    x: w.dir > 0 ? w.x - width : w.x,
    y: w.y - power.undertow.waveHeight,
    w: width,
    h: power.undertow.waveHeight,
  };
};

const solidAt = (platforms: PlatformDef[], box: Box): boolean =>
  platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      boxesOverlap(box, { x: p.x, y: p.y, w: p.width, h: p.height })
  );

const castWaves = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): void => {
  const b = abbotBasin(g, def);
  if (!b) return;
  for (const dir of g.castDirs) {
    const w: UndertowWave = {
      id: g.nextWaveId,
      x: g.x + dir * (power.bodyW / 2),
      dir,
      y: b.surfaceY,
      travelled: 0,
      caught: [],
      refilled: [g.basin],
    };
    g.nextWaveId += 1;
    g.waves.push(w);
    state.events.push(`abbot-wave:${w.id}:${dir}:${Math.round(w.x)}`);
  }
  g.castDirs = [];
};

const stepWaves = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower,
  ctx: AbbotContext
): void => {
  const worldW = Math.max(960, state.level.width ?? 960);
  const kept: UndertowWave[] = [];
  for (const w of g.waves) {
    w.x += w.dir * power.undertow.speed;
    w.travelled += power.undertow.speed;
    const box = waveBox(w, power);
    const front: Box = {
      x: w.dir > 0 ? w.x - 4 : w.x,
      y: box.y,
      w: 4,
      h: box.h - 1,
    };
    if (
      w.travelled > power.undertow.range ||
      w.x < 0 ||
      w.x > worldW ||
      solidAt(ctx.solidPlatforms, front)
    ) {
      state.events.push(`abbot-wave-end:${w.id}`);
      continue;
    }
    kept.push(w);
    // It pours any drained basin it crosses full again.
    for (const b of def.basins) {
      if (w.refilled.includes(b.id)) continue;
      if (box.x + box.w <= b.x0 || box.x >= b.x1) continue;
      w.refilled.push(b.id);
      if (basinFill(state, b.waterId) < FULL) {
        basinRefill(state, b.waterId);
        state.events.push(`abbot-wave-refill:${w.id}:${b.id}`);
      }
    }
    // It sweeps away every body alike: an echo shatters, you fail.
    state.ghosts.forEach((gh, i) => {
      if (!gh.alive || gh.strain === 'stall' || w.caught.includes(i)) return;
      if (!boxesOverlap(box, actorBox(gh))) return;
      w.caught.push(i);
      ctx.endClone(gh, 'shattered');
      // An Aegis may take it: then the echo lives on.
      if (!gh.alive) state.events.push(`clone-shattered:${i}:undertow`);
    });
    if (state.player.alive && boxesOverlap(box, actorBox(state.player))) {
      ctx.failRun('abbot', 'Swept away by the Undertow!');
      if (state.status !== 'running') return;
    }
  }
  g.waves = kept;
};

// ── His turn ──────────────────────────────────────────────────────────────

/** The basin under him: drains answered, dry ground, refills. */
const stepWater = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): void => {
  const b = abbotBasin(g, def);
  // Sinking away, or casting a refill: the water waits on him.
  if (!b || g.mode === 'sink' || g.mode === 'refill') return;
  const fill = basinFill(state, b.waterId);
  const was = g.fills[b.id] ?? 1;
  if (g.mode === 'stranded') {
    // Water back under him, or another basin full again: he's away.
    const dest = nextFullBasin(state, g, def);
    if (fill > 0 || dest) {
      tearRing(state);
      state.events.push('abbot-strand-end');
      if (fill > 0) rise(state, g, def);
      else startSink(state, g, dest, true);
    }
    return;
  }
  if (fill <= 0) {
    // Dry: he flees into full water if he can act, else he is Stranded.
    const dest = nextFullBasin(state, g, def);
    if (!dest) strand(state, g, b);
    else if (canAct(g)) startSink(state, g, dest, true);
    return;
  }
  if (fill >= FULL) {
    if (g.mode === 'brace') settle(state, g, def);
    return;
  }
  // It started draining this tick: he answers only if he can act. P3's
  // abbot refills it whenever he can act and it isn't full.
  const answer = def.emergencyRefill === true || was >= FULL;
  if (answer && canAct(g)) {
    if (g.mode === 'windup' || g.mode === 'charged') {
      state.events.push('abbot-undertow-cancelled');
    }
    g.castDirs = [];
    if (def.emergencyRefill) {
      setMode(g, 'refill');
      state.events.push(`abbot-refill:${b.id}`);
    } else {
      setMode(g, 'brace');
      state.events.push(`abbot-brace:${b.id}`);
    }
  }
};

const stepMode = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): void => {
  const t = g.clock - g.modeAt;
  const u = power.undertow;
  switch (g.mode) {
    case 'emerge':
      if (g.clock >= g.modeAt + power.emergeTicks) settle(state, g, def);
      return;
    case 'windup':
      if (t >= u.windup) setMode(g, 'charged');
      return;
    case 'charged':
      if (t >= u.charged) {
        castWaves(state, g, def, power);
        setMode(g, 'recover');
      }
      return;
    case 'recover':
      if (t >= u.recover) settle(state, g, def);
      return;
    case 'stagger':
      if (t >= power.staggerTicks) settle(state, g, def);
      return;
    case 'brace': {
      if (t < BRACE_TICKS) return;
      const dest = nextFullBasin(state, g, def);
      if (dest) startSink(state, g, dest, true);
      return;
    }
    case 'refill': {
      if (t < power.refillTelegraph) return;
      const b = abbotBasin(g, def);
      if (b) {
        basinRefill(state, b.waterId);
        state.events.push(`abbot-refilled:${b.id}`);
      }
      settle(state, g, def);
      return;
    }
    case 'sink': {
      if (t < power.sinkTicks) return;
      const to = basinOf(def, g.dest) ?? abbotBasin(g, def);
      if (!to) return;
      g.basin = to.id;
      g.dest = '';
      g.x = to.x;
      g.stayAt = g.clock;
      g.stayEndsAt = g.clock + def.stayTicks;
      g.nextUndertowAt = g.clock + def.undertowAt;
      faceIn(state, g, to);
      setMode(g, 'emerge');
      state.events.push(`abbot-emerge:${to.id}`);
      return;
    }
    case 'stranded': {
      if (t < def.strandTicks) return;
      tearRing(state);
      state.events.push('abbot-strand-end');
      const dest = nextFullBasin(state, g, def);
      if (dest) {
        startSink(state, g, dest, false);
      } else {
        const b = abbotBasin(g, def);
        setMode(g, 'refill');
        if (b) state.events.push(`abbot-refill:${b.id}`);
      }
      return;
    }
    case 'stay': {
      const b = abbotBasin(g, def);
      if (!b) return;
      if (g.clock >= g.stayEndsAt) {
        const dest = nextFullBasin(state, g, def);
        if (dest) {
          startSink(state, g, dest, false);
          return;
        }
        g.stayEndsAt += def.stayTicks + power.sinkTicks;
      }
      if (g.clock >= g.nextUndertowAt) {
        g.nextUndertowAt += def.undertowEvery;
        faceIn(state, g, b);
        g.castDirs = def.bothWays ? [-1, 1] : [g.facing];
        setMode(g, 'windup');
        state.events.push(
          `abbot-windup:${def.bothWays ? 'both' : g.facing}:${b.id}`
        );
      }
      return;
    }
  }
};

/** Whether P3's tide is up (flooding or standing) at this phase clock. */
export const abbotTideUp = (def: AbbotPhaseDef, clock: number): boolean => {
  const t = def.tide;
  if (!t || clock < t.first) return false;
  return (clock - t.first) % Math.max(1, t.every) < t.upTicks;
};

/** Drives the tide film: up at each flood, back to its bed after. */
const stepTide = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): void => {
  const t = def.tide;
  if (!t) return;
  const up = !g.defeated && abbotTideUp(def, g.clock);
  for (const film of state.level.water ?? []) {
    if (!t.waterIds.includes(film.id)) continue;
    const rate = film.height / Math.max(1, t.riseTicks);
    setWaterTarget(state, film.id, up ? film.y : waterBedY(film), rate);
  }
};

/** A chain tied from the offered staff ring to a post: disarmed. */
const stepPin = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef
): void => {
  if (def.phaseBreak !== 'chain' || g.mode !== 'stranded') return;
  if (!g.ringOffered) return;
  const tied = shackleChains(state, ABBOT_STAFF_RING).find(
    (c) => c.phase === 'tied' && c.tie
  );
  if (!tied) return;
  state.events.push(`abbot-disarmed:${tied.owner}`);
  breakSeal(state, g, 'chain', tied.owner);
};

/** Publishes the staff ring: hookable while Stranded in a chain phase. */
const publish = (
  state: SimulationState,
  g: AbbotState,
  def: AbbotPhaseDef,
  power: SlowTidePower
): void => {
  g.ring = staffRing(g, def, power);
  g.ringOffered =
    def.phaseBreak === 'chain' &&
    g.mode === 'stranded' &&
    breakNext(g) &&
    !g.broken &&
    !g.defeated;
  const chained = shackleChains(state, ABBOT_STAFF_RING).length > 0;
  if (!g.ringOffered) {
    if (chained) tearRing(state);
    state.shackles = [];
    return;
  }
  const point: ShacklePoint = {
    id: ABBOT_STAFF_RING,
    x: g.ring.x,
    y: g.ring.y,
    hookable: !chained,
  };
  state.shackles = [point];
};

/**
 * The Slowtide Abbot's turn, after every body, chain and arrow moved this
 * tick: his basin (drains answered, dry ground), his mode (emerge, stay,
 * Undertow, stagger, brace, refill, sink, Stranded), the waves, the staff
 * tie, and the ring for the chain. Arrows hit him in `abbotShotHit`.
 */
export const stepAbbot = (state: SimulationState, ctx: AbbotContext): void => {
  const g = state.abbot;
  const power = abbotPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = abbotPhase(state.level, g.phase);
  if (!def) return;
  stepTide(state, g, def);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepWater(state, g, def);
  stepMode(state, g, def, power);
  stepWaves(state, g, def, power, ctx);
  if (state.status !== 'running') return;
  stepPin(state, g, def);
  if (g.broken || g.defeated) {
    state.shackles = [];
  } else {
    publish(state, g, def, power);
  }
  for (const b of def.basins) g.fills[b.id] = basinFill(state, b.waterId);
  g.clock += 1;
};

/**
 * An arrow (any owner) in one of the shot's sub-steps: the hourglass first
 * (weak point), then his robes. True when he took or snapped it.
 * Events: `abbot-stagger`, `abbot-seal:*`, `abbot-snap:<rim|kind|robes>`.
 */
export const abbotShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.abbot;
  const power = state.level ? abbotPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = abbotPhase(state.level, g.phase);
  if (!def) return false;
  const owner = shot.owner;
  const snap = (why: string): boolean => {
    state.events.push(`abbot-snap:${why}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const hg = abbotHourglass(g, def, power);
  const r = power.hourglass.radius;
  if (hg && dist2(x, y, hg.x, hg.y) <= r * r) {
    if (abbotRimmed(g)) return snap('rim');
    if (g.mode !== 'stranded') {
      if (shot.kind !== 'stun') return snap('kind');
      stagger(state, g, power, owner);
      return true;
    }
    // Stranded: only the phase's finisher, once he has been staggered.
    if (!g.sealStagger || !g.sealStrand) return snap('shut');
    const finisher =
      (def.phaseBreak === 'arrow' && shot.kind === 'stun') ||
      (def.phaseBreak === 'resonance' && shot.kind === 'resonance');
    if (!finisher) return snap('kind');
    state.events.push(`abbot-hourglass:${owner}:${shot.kind}`);
    breakSeal(
      state,
      g,
      def.phaseBreak === 'resonance' ? 'resonance' : 'arrow',
      owner
    );
    return true;
  }
  const body = abbotBody(g, def, power);
  if (
    body &&
    x > body.x &&
    x < body.x + body.w &&
    y > body.y &&
    y < body.y + body.h
  ) {
    return snap('robes');
  }
  return false;
};

/** The exit portal opens once he is defeated (last phase). */
export const abbotExitOpen = (g: AbbotState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type AbbotWait = {
  until:
    | 'stay'
    | 'windup'
    | 'exposed'
    | 'staggered'
    | 'brace'
    | 'stranded'
    | 'finisher'
    | 'ring'
    | 'sink'
    | 'emerge';
};

/** Whether a `waitForAbbot` waypoint is done. */
export const abbotWaitDone = (sim: SimulationState, w: AbbotWait): boolean => {
  const g = sim.abbot;
  if (!g || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'stay':
      return g.mode === 'stay';
    case 'windup':
      return g.mode === 'windup' || g.mode === 'charged';
    case 'exposed':
      return abbotExposed(sim);
    case 'staggered':
      return g.mode === 'stagger';
    case 'brace':
      return g.mode === 'brace' || g.mode === 'refill';
    case 'stranded':
      return g.mode === 'stranded';
    case 'finisher':
      return g.mode === 'stranded' && abbotExposed(sim);
    case 'ring':
      return g.ringOffered;
    case 'sink':
      return g.mode === 'sink';
    case 'emerge':
      return g.mode === 'emerge';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals in one phase. */
const PHASE_SEALS = 3;

/** Seals across the whole fight (3 a phase). */
export const abbotSealCount = (level: LevelDef): number =>
  (level.abbot?.length ?? 0) * PHASE_SEALS;

/** The boss bar's pips (true = still standing). */
export const abbotSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.abbot;
  if (!g) return [];
  return (state.level.abbot ?? []).flatMap((_def, i) =>
    Array.from({ length: PHASE_SEALS }, (_, k) => k).map((k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const abbotBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.abbot;
  const def = g ? abbotPhase(state.level, g.phase) : null;
  const power = abbotPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The sand runs clear')
      : say('vulnerable', 'The tide is out · to the portal!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.mode === 'stranded') {
    const left = secs(def.strandTicks - (g.clock - g.strandedAt));
    if (!g.sealStagger) {
      return say(
        'calm',
        `Stranded · ${left}s · stagger him at his Undertow first`
      );
    }
    if (def.phaseBreak === 'chain') {
      return say('vulnerable', `Stranded · ${left}s · tie his staff to a post`);
    }
    if (abbotRimmed(g)) {
      return say(
        'calm',
        `Stranded · ${left}s · white rim ${secs(g.rimUntil - g.clock)}s`
      );
    }
    return say(
      'vulnerable',
      def.phaseBreak === 'resonance'
        ? `Stranded · ${left}s · Resonance in the hourglass`
        : `Stranded · ${left}s · shoot the hourglass`
    );
  }
  if (g.mode === 'windup' || g.mode === 'charged') {
    return abbotRimmed(g)
      ? say('windup', 'Undertow · jump the wave')
      : say('windup', 'Undertow · shoot the gold hourglass');
  }
  if (g.mode === 'stagger')
    return say('vulnerable', 'Staggered · drain him now');
  if (g.mode === 'brace') return say('windup', 'Bracing · his basin drains');
  if (g.mode === 'refill') return say('windup', 'Refilling his basin');
  if (g.mode === 'sink') {
    return g.dest
      ? say('calm', `Sinking · bound for basin ${g.dest}`)
      : say('calm', 'Sinking');
  }
  if (g.mode === 'emerge') return say('calm', `Rising in basin ${g.basin}`);
  if (g.clock < g.windowUntil) {
    return say('vulnerable', `Reeling · ${secs(g.windowUntil - g.clock)}s`);
  }
  return say('calm', `In basin ${g.basin} · his water slows your echoes`);
};
