import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from './api';
import type { HijackPower } from './bosses';
import {
  chainHand,
  shackleChains,
  snapChain,
  strainChain,
  type ShacklePoint,
} from './chain';
import type { LevelDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 80 · The Echo Thief (the Arcane Archives' finale, Region 4). His
 * power is `hijack` (`bosses.ts`); this module holds his rules, one phase
 * per segment. Spec: plans/campaign/bosses/echo-thief.md, stages/
 * stage_080.md and mechanics/corrupted_clones.md §4.5.
 * - **Hijack (the strain):** a theft takes the highest-numbered free echo
 *   (alive, clean, not a puppet) within range and in sight of his eye. It
 *   turns violet on a thread to his sack: its recording pauses, it stops
 *   rising, and it walks his script at 180 px/s (`ActorState.hijack`,
 *   `thiefPuppetInput`): Carry (at his heel), Shield (40 px in front of
 *   him) or Untie (to the nearest post holding a tied chain, then a CHAIN
 *   press there). A puppet takes arrows (a Stun snaps on it, Resonance
 *   frees it: it resumes its recording late from where it stands).
 * - **Thefts** are telegraphed 60 ticks (the thread snakes to the target);
 *   the opening thefts come at set ticks, P2's at the end of a Snatch.
 * - **Claw:** a clean body (you or an echo) within 90 px in front of him
 *   gets a 36-tick wind-up, then the swipe kills whoever is there.
 * - **Gloat (P1):** while he holds loot he stops and beckons, face gold.
 * - **Sack Race (P2):** he stalks the nearest free echo in sight to 240
 *   px, then Snatches it (60 + 30), his drawstring ring offered.
 * - **Grand Larceny (P3):** he hunts you while no free echo is in sight;
 *   one in sight he walks to 220 px and Bags (48), the swing killing what
 *   is 180 px in front, then drags (30); 300 ticks between Bags.
 * - **Sack-bound:** a chain tied on the offered ring holds him 120 ticks,
 *   the attack cancelled, facing the post with his face gold.
 * - **Stagger:** a Stun Arrow in a gold face. He drops the sack for 150
 *   ticks and every thread snaps: each puppet becomes Stall where it
 *   stands. Touching the sack frees your stolen wisp (a seal, only if he
 *   held one of your echoes when it fell); after that (or once only the
 *   Phase Break is left) its mouth takes a Resonance Arrow. He re-grabs the
 *   sack at 150, tearing off any chain tied to it.
 * Every rule is a pure function of the phase clock and positions; puppets
 * replay their scripts from the same positions, so the server replays a
 * clear exactly. Only thefts single out echoes (that is the hijack);
 * claws, swings, the touch and arrows treat you and your echoes alike.
 */

/** His shackle point: the brass drawstring ring on the sack's cinch. */
export const THIEF_RING = 'thief-drawstring';

/** Puppets walk his scripts at this speed (px/s). */
export const PUPPET_SPEED = 180;

const ACTOR_W = 28;
const ACTOR_H = 38;

type Box = { x: number; y: number; w: number; h: number };

/**
 * A puppet's script (`ActorState.hijack`). Daily 78: `haul` walks the
 * hijack road (right along the floor) to her sack.
 */
export type HijackScript = 'carry' | 'shield' | 'untie' | 'haul';

/**
 * What a phase's seals are, in order (the last is its Phase Break). Daily
 * 78: `knot` (a knot arrow in a damage window) and `snatch` (the Sack
 * Snatch: her drawstring ring tied at a post).
 */
export type ThiefSeal = 'stagger' | 'touch' | 'mouth' | 'knot' | 'snatch';

/**
 * Daily 78 · Thief's Heist: a rehearsal phase (`ThiefPhaseDef.heist`). She
 * hovers in her alcove (no walking, claws, Snatches or Bags) and steals by
 * slot on a fixed clock: at each theft's tick the echo in that slot, if it
 * is alive and free, is hijacked and hauls itself right along the floor to
 * her sack (its recording paused; touching you kills you). Her knot is gold
 * while a puppet hauls, in a gloat and in a damage window. A Stun Arrow in
 * the gold knot staggers her: every thread snaps (each puppet stalls where
 * it stands) and a damage window opens, in which one knot arrow breaks one
 * seal. A puppet that reaches the sack is bagged (lost) and the knot is
 * white for the rest of the attempt (Gorge). Once the phase's last theft is
 * stalled she gloats on a clock; in a window opened while only the Snatch
 * is left her drawstring ring is up: hook it and tie it at a post.
 */
export type ThiefHeistDef = {
  /** The belt clock: echo `slot` (1-based) is taken at `tick`. */
  thefts: Array<{ slot: number; tick: number }>;
  /** The hook-hand cocks over the slot's echo this long before a theft. */
  windupTicks: number;
  /** A haul hops a step (a stall, a low wall) up to this high. */
  hopPx: number;
  /** A haul inside the sack's mouth is bagged. */
  bag: Box;
  /** The knot (the weak point), and the sack under it (arrows clank). */
  knot: Box;
  sack: Box;
  /** Her hovering body: a body that walks into it dies. */
  body: Box;
  /** A stagger opens a damage window this long… */
  windowTicks: number;
  /** …and the knot's white rim lasts this long from the stagger. */
  cooldownTicks: number;
  /**
   * After the last theft is stalled she hoists the sack (`hoistTicks`),
   * then the knot is gold `exposeTicks`: first `afterTicks` on, then every
   * `everyTicks`. Never while Gorged.
   */
  gloat?: {
    afterTicks: number;
    everyTicks: number;
    hoistTicks: number;
    exposeTicks: number;
  };
  /** The drawstring ring, up in a window once only the Snatch is left. */
  ring?: Point;
};

/** Daily 78: the heist's clock (`ThiefState.heist`). */
export type ThiefHeistState = {
  /** The next theft (index into `ThiefHeistDef.thefts`). */
  next: number;
  /** The echo the latest theft took (-1: it came away empty-handed). */
  lastStolen: number;
  /** When the phase's last theft was stalled (-1: not yet). */
  settledAt: number;
  /** A puppet was bagged: the knot is white until the rewind. */
  gorged: boolean;
  /** The damage window opened at this clock (-1: none open). */
  windowAt: number;
};

/** One phase of the fight (one segment of the chamber). */
export type ThiefPhaseDef = {
  /** P1 Pickpocket (gloat), P2 Sack Race (stalk + Snatch), P3 Grand Larceny (Bag). */
  mode: 'pickpocket' | 'sack-race' | 'larceny';
  /** What the phase asks of you (its title card). */
  rule: string;
  seals: ThiefSeal[];
  /** The hall's floor (top y). */
  floorY: number;
  /** Where he steps out of the smoke (his feet), and which way he faces. */
  startX: number;
  facing: -1 | 1;
  /** He stands (no walking, no claws) this long. */
  opening: number;
  /** Opening thefts (ticks), and the script each theft in the phase gets. */
  thefts: number[];
  puppets: HijackScript[];
  /** A theft reaches this far (|dx|), and only what his eye can see. */
  range: number;
  /** His feet stay in [x0, x1] (P1 and P2 patrol it). */
  walk: { x0: number; x1: number };
  /** P1: he gloats `ticks` long at `first`, then every `every` (with loot). */
  gloat?: { first: number; every: number; ticks: number };
  /** P2: stalk to `keepDistance`, Snatch from `snatchAt` every `every`. */
  stalk?: {
    keepDistance: number;
    snatchAt: number;
    every: number;
    windup: number;
    inhale: number;
  };
  /** P3: Bag within `trigger`: wind-up, swing (`reach`), drag, cooldown. */
  bag?: {
    trigger: number;
    windup: number;
    reach: number;
    drag: number;
    cooldown: number;
  };
  /** Pieces (platforms, posts, rings) only in this phase. */
  layer?: string[];
  /** This phase's quiver (else the chamber's). */
  quiver?: QuiverDef;
  /** Daily 78: a rehearsal Heist (its own rules; the fields above idle). */
  heist?: ThiefHeistDef;
};

export type ThiefMode =
  | 'opening'
  | 'prowl'
  | 'gloat'
  | 'claw'
  | 'clawed'
  | 'snatch'
  | 'inhale'
  | 'bag'
  | 'drag'
  | 'bound'
  | 'stagger'
  | 'dropped';

export type ThiefState = {
  phase: number;
  /** Ticks this phase. */
  clock: number;
  mode: ThiefMode;
  modeAt: number;
  /** His feet (centre) on the floor, and which way he faces. */
  x: number;
  facing: -1 | 1;
  /** P1/P2: the patrol's direction. */
  patrolDir: -1 | 1;
  /** He walked this tick. */
  walking: boolean;
  /** Next opening theft (index into `thefts`), and thefts made this phase. */
  theftIdx: number;
  stolen: number;
  /** The echo a theft telegraph (or a Snatch) points at, or -1. */
  marked: number;
  /** P2/P3: the free echo he stalks or Bags (-1: none; -2: he hunts you). */
  target: number;
  nextSnatchAt: number;
  bagReadyAt: number;
  /** The drawstring ring this tick, and whether it takes a hook. */
  ring: Point;
  hookable: boolean;
  /** Sack-bound: whose chain, its tie, and when. */
  pinOwner: number;
  pinAt: number;
  pinX: number;
  /** The sack on the floor (its centre x), since when, and its touch. */
  sackDown: boolean;
  sackX: number;
  dropAt: number;
  touched: boolean;
  /** He held one of your echoes when the sack fell (a wisp to free). */
  lootAtDrop: boolean;
  /** The face is armoured (white rim) until this clock. */
  rimUntil: number;
  sealsBroken: number;
  hitAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 78: a Heist phase's clock. */
  heist?: ThiefHeistState;
};

export type ThiefContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  /** Corrupts echo `idx` (`fractureClone`): a snapped puppet becomes Stall. */
  fracture: (idx: number, strain: Exclude<Strain, 'none'>) => void;
};

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's hijack power, if the Echo Thief runs it. */
export const thiefPower = (level: LevelDef): HijackPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'hijack' && level.echoThief?.length ? p : null;
};

export const thiefPhase = (
  level: LevelDef,
  phase: number
): ThiefPhaseDef | null => level.echoThief?.[phase] ?? null;

export const isFinalThiefPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.echoThief?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * posts and rings (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const thiefPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const phases = level.echoThief;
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
    ...(level.rings ? { rings: level.rings.filter(keep) } : {}),
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    // Daily 78: the gallery lever is only live in the Heist's phase 2.
    ...(level.levers ? { levers: level.levers.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createThiefState = (
  level: LevelDef,
  segment: number
): ThiefState | null => {
  const def = thiefPhase(level, segment);
  const power = thiefPower(level);
  if (!power || !def) return null;
  const g: ThiefState = {
    phase: segment,
    clock: 0,
    mode: 'opening',
    modeAt: 0,
    x: def.startX,
    facing: def.facing,
    patrolDir: def.facing,
    walking: false,
    theftIdx: 0,
    stolen: 0,
    marked: -1,
    target: -1,
    nextSnatchAt: def.stalk?.snatchAt ?? 0,
    bagReadyAt: 0,
    ring: { x: def.startX, y: def.floorY - power.ring.up },
    hookable: false,
    pinOwner: -2,
    pinAt: -1,
    pinX: def.startX,
    sackDown: false,
    sackX: def.startX,
    dropAt: -1,
    touched: false,
    lootAtDrop: false,
    rimUntil: -1,
    sealsBroken: 0,
    hitAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
  g.ring = ringPoint(g, def, power);
  // Daily 78: a Heist keeps its own clock; the ring hangs where it hangs.
  if (def.heist) {
    g.heist = {
      next: 0,
      lastStolen: -1,
      settledAt: -1,
      gorged: false,
      windowAt: -1,
    };
    if (def.heist.ring) g.ring = { ...def.heist.ring };
  }
  return g;
};

// ── Geometry ──────────────────────────────────────────────────────────────

const dist2 = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

const centreX = (a: ActorState): number => a.x + ACTOR_W / 2;
const centreY = (a: ActorState): number => a.y + ACTOR_H / 2;

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** His face (the weak point): ahead of his centre, high under the hood. */
export const thiefFace = (
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): Point => ({
  x: g.x + g.facing * power.face.ahead,
  y: def.floorY - power.face.up,
});

/** His eye, where thefts and sight are measured from. */
export const thiefEye = (
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): Point => ({ x: g.x, y: def.floorY - power.eyeUp });

/** The drawstring ring: in front of him, low on the cinch cord. */
const ringPoint = (
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): Point => {
  if (g.sackDown) return { x: g.sackX, y: def.floorY - power.ring.up };
  if (g.mode === 'bound') return { x: g.ring.x, y: g.ring.y };
  return {
    x: g.x + g.facing * power.ring.ahead,
    y: def.floorY - power.ring.up,
  };
};

/** The sack (offered or dropped) as a box: the ring's catch box. */
export const sackBox = (
  ringX: number,
  def: ThiefPhaseDef,
  power: HijackPower
): Box => ({
  x: ringX - power.sack.halfW,
  y: def.floorY - power.sack.h,
  w: power.sack.halfW * 2,
  h: power.sack.h,
});

/** The dropped sack's mouth (a Resonance target). */
export const sackMouth = (
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): Point => ({ x: g.sackX, y: def.floorY - power.sack.mouthUp });

/** Is this point inside stone (a platform that isn't a ledge)? */
const inStone = (state: SimulationState, x: number, y: number): boolean =>
  state.level.platforms.some(
    (p) =>
      p.style !== 'ledge' &&
      p.style !== 'bridge' &&
      x > p.x &&
      x < p.x + p.width &&
      y > p.y &&
      y < p.y + p.height
  );

/** His eye sees this actor's centre (stone blocks the line). */
export const thiefSees = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  a: ActorState
): boolean => {
  const eye = thiefEye(g, def, power);
  const tx = centreX(a);
  const ty = centreY(a);
  const len = Math.hypot(tx - eye.x, ty - eye.y);
  const n = Math.max(1, Math.ceil(len / 4));
  for (let i = 1; i < n; i += 1) {
    const s = i / n;
    if (inStone(state, eye.x + (tx - eye.x) * s, eye.y + (ty - eye.y) * s)) {
      return false;
    }
  }
  return true;
};

/** A free echo: alive, active, clean and nobody's puppet. */
export const freeEcho = (a: ActorState): boolean =>
  a.alive && a.fate === 'active' && a.strain === 'none' && !a.hijack;

/** A clean body (you, or an echo that isn't corrupted or hijacked). */
const cleanBody = (a: ActorState): boolean =>
  a.alive &&
  (!a.isGhost || (a.fate === 'active' && a.strain === 'none' && !a.hijack));

/** He holds loot: one of your echoes is his puppet. */
export const thiefHasLoot = (state: SimulationState): boolean =>
  state.ghosts.some((gh) => gh.alive && Boolean(gh.hijack));

/** The echo the next theft takes: the highest free one in range and sight. */
export const theftTarget = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): number => {
  for (let i = state.ghosts.length - 1; i >= 0; i -= 1) {
    const gh = state.ghosts[i];
    if (!gh || !freeEcho(gh)) continue;
    if (Math.abs(centreX(gh) - g.x) > def.range) continue;
    if (!thiefSees(state, g, def, power, gh)) continue;
    return i;
  }
  return -1;
};

/** The nearest free echo in sight (|dx|; ties: the older), or -1. */
const nearestFree = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): number => {
  let best = -1;
  let bestD = Infinity;
  state.ghosts.forEach((gh, i) => {
    if (!freeEcho(gh) || !thiefSees(state, g, def, power, gh)) return;
    const d = Math.abs(centreX(gh) - g.x);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
};

/** A body inside his front reach (centre within `reach` ahead, any height up to his hood). */
const inFront = (
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  a: ActorState,
  reach: number
): boolean => {
  const ahead = (centreX(a) - g.x) * g.facing;
  return (
    ahead >= 0 &&
    ahead <= reach &&
    a.y + ACTOR_H >= def.floorY - power.bodyH &&
    a.y <= def.floorY
  );
};

// ── Reading his state ─────────────────────────────────────────────────────

/** The seal the phase needs next ('' once all are broken). */
export const thiefNextSeal = (
  g: ThiefState,
  def: ThiefPhaseDef
): ThiefSeal | '' => def.seals[g.sealsBroken] ?? '';

/** The drawstring ring is offered (Snatch wind-up/inhale, Bag wind-up/drag). */
export const thiefRingOffered = (g: ThiefState): boolean =>
  !g.broken &&
  !g.defeated &&
  !g.sackDown &&
  (g.mode === 'snatch' ||
    g.mode === 'inhale' ||
    g.mode === 'bag' ||
    g.mode === 'drag');

/** His face is gold now: gloating with loot (P1) or Sack-bound. */
export const thiefExposed = (state: SimulationState): boolean => {
  const g = state.thief;
  // Daily 78: a Heist's knot.
  const heist = g ? thiefPhase(state.level, g.phase)?.heist : undefined;
  if (g && heist) return heistExposed(state, g, heist);
  if (!g || g.broken || g.defeated || g.sackDown) return false;
  if (g.clock < g.rimUntil) return false;
  if (g.mode === 'bound') return true;
  return g.mode === 'gloat' && thiefHasLoot(state);
};

/** The face's white rim after a stagger. */
export const thiefRimmed = (g: ThiefState): boolean => g.clock < g.rimUntil;

/** The dropped sack's mouth takes a Resonance Arrow now. */
export const thiefMouthOpen = (g: ThiefState, def: ThiefPhaseDef): boolean =>
  g.sackDown && !g.broken && !g.defeated && thiefNextSeal(g, def) === 'mouth';

/** Ticks left on the Sack-bound tether. */
export const thiefTetherLeft = (g: ThiefState, power: HijackPower): number =>
  g.mode === 'bound' ? Math.max(0, g.pinAt + power.tetherTicks - g.clock) : 0;

/** Ticks before he re-grabs a dropped sack. */
export const thiefDropLeft = (g: ThiefState, power: HijackPower): number =>
  g.sackDown ? Math.max(0, g.dropAt + power.sackDropTicks - g.clock) : 0;

/** P1: the gloat's schedule (`ticks` long at `first`, then every `every`). */
export const thiefGloatWindow = (
  def: ThiefPhaseDef,
  clock: number
): boolean => {
  const gl = def.gloat;
  if (!gl || clock < gl.first) return false;
  return (clock - gl.first) % gl.every < gl.ticks;
};

/** The next opening theft still telegraphing: its tick, or -1. */
export const thiefTheftDue = (g: ThiefState, def: ThiefPhaseDef): number =>
  def.thefts[g.theftIdx] ?? -1;

// ── His turn ──────────────────────────────────────────────────────────────

const setMode = (g: ThiefState, mode: ThiefMode): void => {
  g.mode = mode;
  g.modeAt = g.clock;
};

/** Hijacks echo `idx` with a script (its recording pauses; it stops rising). */
const hijack = (
  state: SimulationState,
  g: ThiefState,
  idx: number,
  script: HijackScript
): void => {
  const gh = state.ghosts[idx];
  if (!gh || !freeEcho(gh)) return;
  gh.hijack = script;
  if (gh.vy < 0) gh.vy = 0;
  gh.stunTicks = 0;
  gh.lampTicks = 0;
  if (gh.bow) {
    gh.bow.heldTicks = 0;
    gh.bow.prevFire = false;
  }
  g.stolen += 1;
  state.events.push(`thief-theft:${idx}:${script}`);
  state.events.push(`clone-hijacked:${idx}:${script}`);
};

/** The next theft's script (the phase's list; the last one repeats). */
const nextScript = (g: ThiefState, def: ThiefPhaseDef): HijackScript =>
  def.puppets[Math.min(g.stolen, def.puppets.length - 1)] ?? 'carry';

/** Kills every clean body `hits` picks (you: the run; echoes: shot). */
const strike = (
  state: SimulationState,
  ctx: ThiefContext,
  hits: (a: ActorState) => boolean,
  why: string
): void => {
  for (const gh of state.ghosts) {
    if (cleanBody(gh) && hits(gh)) {
      ctx.endClone(gh, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!gh.alive) state.events.push(`clone-shot:${gh.ghostIndex}:thief`);
    }
  }
  if (state.player.alive && hits(state.player)) {
    ctx.failRun('thief', why);
  }
};

/** How far he may walk from x this tick: his walk span, stone and stalls. */
const walkLimits = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): { lo: number; hi: number } => {
  const half = power.feetHalf;
  let lo = def.walk.x0;
  let hi = def.walk.x1;
  const band = { top: def.floorY - power.bodyH, bottom: def.floorY };
  const walls: Box[] = [];
  for (const p of state.level.platforms) {
    if (p.style === 'ledge' || p.style === 'bridge') continue;
    walls.push({ x: p.x, y: p.y, w: p.width, h: p.height });
  }
  for (const gh of state.ghosts) {
    if (gh.alive && gh.strain === 'stall') {
      walls.push({ x: gh.x, y: gh.y, w: ACTOR_W, h: ACTOR_H });
    }
  }
  for (const w of walls) {
    if (w.y >= band.bottom || w.y + w.h <= band.top) continue;
    // Anything he already stands inside doesn't hold him.
    if (w.x < g.x + half && w.x + w.w > g.x - half) continue;
    if (w.x + w.w <= g.x) lo = Math.max(lo, w.x + w.w + half);
    else hi = Math.min(hi, w.x - half);
  }
  return { lo, hi: Math.max(lo, hi) };
};

/** Walks toward x (2 px a tick), stopping at walls. */
const walkToward = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  x: number
): void => {
  const dx = x - g.x;
  if (Math.abs(dx) < 0.5) return;
  const dir: -1 | 1 = dx > 0 ? 1 : -1;
  g.facing = dir;
  const { lo, hi } = walkLimits(state, g, def, power);
  const step = Math.min(power.walkPxPerTick, Math.abs(dx));
  const next = Math.max(lo, Math.min(hi, g.x + dir * step));
  if (next !== g.x) g.walking = true;
  g.x = next;
};

const faceToward = (g: ThiefState, x: number): void => {
  if (x > g.x + 0.5) g.facing = 1;
  else if (x < g.x - 0.5) g.facing = -1;
};

/** A clean body in his claw's reach starts a claw. */
const clawCheck = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): boolean => {
  const bodies = [state.player, ...state.ghosts].filter(cleanBody);
  const hit = bodies.find((a) => inFront(g, def, power, a, power.claw.reach));
  if (!hit) return false;
  setMode(g, 'claw');
  state.events.push(
    `thief-claw:${hit.isGhost ? hit.ghostIndex : -1}:${Math.round(g.x)}`
  );
  return true;
};

/** The opening thefts: a 60-tick telegraph, then the highest free echo. */
const stepThefts = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  const due = thiefTheftDue(g, def);
  if (due < 0) return;
  const busy = g.sackDown || g.mode === 'bound';
  if (g.clock >= due - power.theftTelegraph && g.clock < due) {
    const was = g.marked;
    g.marked = busy ? -1 : theftTarget(state, g, def, power);
    if (g.marked !== was && g.marked >= 0) {
      state.events.push(`thief-mark:${g.marked}`);
    }
    return;
  }
  if (g.clock < due) return;
  g.theftIdx += 1;
  const idx = busy ? -1 : theftTarget(state, g, def, power);
  g.marked = -1;
  if (idx < 0) {
    state.events.push('thief-sniff');
    return;
  }
  hijack(state, g, idx, nextScript(g, def));
};

/** P1: patrol and gloat. */
const stepPickpocket = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  const gloating = thiefGloatWindow(def, g.clock) && thiefHasLoot(state);
  if (g.mode === 'gloat') {
    if (!gloating) {
      setMode(g, 'prowl');
      state.events.push('thief-gloat-end');
    } else {
      faceToward(g, centreX(state.player));
    }
    return;
  }
  if (gloating) {
    setMode(g, 'gloat');
    faceToward(g, centreX(state.player));
    state.events.push('thief-gloat');
    return;
  }
  if (clawCheck(state, g, def, power)) return;
  patrol(state, g, def, power);
};

/** Ping-pong across his walk span. */
const patrol = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  if (g.x >= def.walk.x1 - 0.5) g.patrolDir = -1;
  else if (g.x <= def.walk.x0 + 0.5) g.patrolDir = 1;
  const before = g.x;
  walkToward(state, g, def, power, g.patrolDir > 0 ? def.walk.x1 : def.walk.x0);
  // Held by a wall: turn back.
  if (g.x === before) g.patrolDir = g.patrolDir > 0 ? -1 : 1;
};

/** P2: stalk the nearest free echo, Snatch it on schedule. */
const stepSackRace = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  const st = def.stalk;
  if (!st) return;
  const t = g.clock - g.modeAt;
  if (g.mode === 'snatch') {
    if (t >= st.windup) {
      setMode(g, 'inhale');
      state.events.push('thief-inhale');
    }
    return;
  }
  if (g.mode === 'inhale') {
    if (t < st.inhale) return;
    const gh = g.target >= 0 ? state.ghosts[g.target] : undefined;
    if (
      gh &&
      freeEcho(gh) &&
      Math.abs(centreX(gh) - g.x) <= def.range &&
      thiefSees(state, g, def, power, gh)
    ) {
      hijack(state, g, g.target, nextScript(g, def));
    } else {
      state.events.push('thief-sniff');
    }
    g.marked = -1;
    setMode(g, 'prowl');
    return;
  }
  if (clawCheck(state, g, def, power)) return;
  const idx = nearestFree(state, g, def, power);
  g.target = idx;
  const gh = idx >= 0 ? state.ghosts[idx] : undefined;
  if (!gh) {
    patrol(state, g, def, power);
    return;
  }
  const tx = centreX(gh);
  if (Math.abs(tx - g.x) > st.keepDistance) {
    const dir = tx > g.x ? 1 : -1;
    walkToward(state, g, def, power, tx - dir * st.keepDistance);
  }
  faceToward(g, tx);
  if (g.clock >= g.nextSnatchAt && Math.abs(tx - g.x) <= st.keepDistance + 1) {
    setMode(g, 'snatch');
    g.marked = idx;
    g.nextSnatchAt = g.clock + st.every;
    state.events.push(`thief-snatch:${idx}:${Math.round(g.x)}`);
  }
};

/** P3: hunt you while no free echo is in sight; Bag one that is. */
const stepLarceny = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  ctx: ThiefContext
): void => {
  const bag = def.bag;
  if (!bag) return;
  const t = g.clock - g.modeAt;
  if (g.mode === 'bag') {
    if (t < bag.windup) return;
    // The swing: whatever is in front within its reach.
    state.events.push(`thief-swing:${Math.round(g.x)}:${g.facing}`);
    strike(
      state,
      ctx,
      (a) => cleanBody(a) && inFront(g, def, power, a, bag.reach),
      'Bagged by the Echo Thief!'
    );
    if (state.status !== 'running') return;
    setMode(g, 'drag');
    return;
  }
  if (g.mode === 'drag') {
    if (t >= bag.drag) {
      tearHeld(state);
      setMode(g, 'prowl');
    }
    return;
  }
  if (clawCheck(state, g, def, power)) return;
  const idx = nearestFree(state, g, def, power);
  g.target = idx;
  const gh = idx >= 0 ? state.ghosts[idx] : undefined;
  if (gh) {
    const tx = centreX(gh);
    if (Math.abs(tx - g.x) > bag.trigger) {
      const dir = tx > g.x ? 1 : -1;
      walkToward(state, g, def, power, tx - dir * bag.trigger);
    }
    faceToward(g, tx);
    if (g.clock >= g.bagReadyAt && Math.abs(tx - g.x) <= bag.trigger + 1) {
      setMode(g, 'bag');
      g.bagReadyAt = g.clock + bag.cooldown;
      state.events.push(`thief-bag:${idx}:${Math.round(g.x)}`);
    }
    return;
  }
  // Nothing to steal in sight: he hunts you (by sight).
  const p = state.player;
  if (p.alive && thiefSees(state, g, def, power, p)) {
    g.target = -2;
    walkToward(state, g, def, power, centreX(p));
  }
};

/** Held (untied) chains on the ring are torn off when it stops being offered. */
const tearHeld = (state: SimulationState): void => {
  for (const c of shackleChains(state, THIEF_RING)) {
    if (c.phase !== 'attached') continue;
    state.events.push(`thief-tore:${c.owner}`);
    snapChain(state, c, 'tension');
  }
};

/** A tied chain on the offered ring binds him; the tether runs; it snaps. */
const stepPin = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  const tied = shackleChains(state, THIEF_RING).find(
    (c) => c.phase === 'tied' && c.tie
  );
  if (g.mode !== 'bound') {
    if (!tied?.tie || g.sackDown) return;
    if (!thiefRingOffered(g)) {
      state.events.push(`thief-tore:${tied.owner}`);
      snapChain(state, tied, 'tension');
      return;
    }
    // Sack-bound: the attack is cancelled; he faces the post, face gold.
    if (def.stalk && (g.mode === 'snatch' || g.mode === 'inhale')) {
      state.events.push('thief-snatch-cancelled');
    }
    g.marked = -1;
    setMode(g, 'bound');
    g.pinOwner = tied.owner;
    g.pinAt = g.clock;
    g.pinX = tied.tie.x;
    faceToward(g, tied.tie.x);
    state.events.push(`thief-bound:${tied.owner}`);
    return;
  }
  const left = thiefTetherLeft(g, power);
  if (!tied || left <= 0) {
    if (tied) {
      state.events.push(`thief-ripped:${tied.owner}`);
      snapChain(state, tied, 'tension');
    }
    state.events.push('thief-unbound');
    g.pinOwner = -2;
    setMode(g, 'prowl');
    return;
  }
  if (left <= power.strainShowTicks) strainChain(tied);
};

/** He re-grabs a dropped sack after its time, tearing off chains on it. */
const stepDrop = (
  state: SimulationState,
  g: ThiefState,
  power: HijackPower
): void => {
  if (!g.sackDown) return;
  if (g.mode === 'stagger' && g.clock - g.modeAt >= power.staggerTicks) {
    setMode(g, 'dropped');
  }
  if (g.clock - g.dropAt < power.sackDropTicks) return;
  for (const c of shackleChains(state, THIEF_RING)) {
    state.events.push(`thief-ripped:${c.owner}`);
    snapChain(state, c, 'tension');
  }
  g.sackDown = false;
  g.pinOwner = -2;
  setMode(g, 'prowl');
  state.events.push('thief-regrab');
};

const phaseBreak = (state: SimulationState, g: ThiefState): void => {
  if (!isFinalThiefPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = state.tick;
  state.events.push('thief-defeated');
  // Daily 78: the Sack Snatch ends the rehearsal there (no portal walk).
  if (thiefPhase(state.level, g.phase)?.heist) {
    state.status = 'escaped';
    state.events.push('level-escaped');
  }
};

/** A seal breaks; the last one is the Phase Break. */
const breakSeal = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  kind: ThiefSeal,
  owner: number
): void => {
  g.sealsBroken += 1;
  g.hitAt = g.clock;
  state.events.push(`thief-seal:${kind}:${owner}:${g.sealsBroken}`);
  if (g.sealsBroken >= def.seals.length) phaseBreak(state, g);
};

/** The stagger: the sack drops, every thread snaps (puppets → Stall). */
const stagger = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  ctx: ThiefContext,
  owner: number
): void => {
  const sackX =
    g.mode === 'bound' ? g.ring.x : g.x + g.facing * power.ring.ahead;
  g.lootAtDrop = thiefHasLoot(state);
  state.events.push(`thief-stagger:${owner}`);
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || !gh.hijack) return;
    delete gh.hijack;
    state.events.push(`thief-thread-snap:${i}`);
    ctx.fracture(i, 'stall');
  });
  g.sackDown = true;
  g.sackX = sackX;
  g.dropAt = g.clock;
  g.touched = false;
  g.marked = -1;
  g.pinOwner = -2;
  g.rimUntil = g.clock + power.staggerCooldownTicks;
  setMode(g, 'stagger');
  state.events.push(`thief-drop:${Math.round(sackX)}`);
  if (thiefNextSeal(g, def) === 'stagger') {
    breakSeal(state, g, def, 'stagger', owner);
  }
};

/** Arrows at his face (stagger) and the sack's mouth (the Phase Break). */
const stepArrows = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower,
  ctx: ThiefContext
): void => {
  const face = thiefFace(g, def, power);
  const mouth = sackMouth(g, def, power);
  const fr2 = power.face.radius * power.face.radius;
  const mr2 = power.sack.mouthRadius * power.sack.mouthRadius;
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    if (g.broken || g.defeated) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    if (!g.sackDown && dist2(shot.x, shot.y, face.x, face.y) <= fr2) {
      let snap = '';
      if (shot.kind !== 'stun') snap = 'robes';
      else if (g.clock < g.rimUntil) snap = 'rim';
      else if (!thiefExposed(state)) snap = 'shut';
      if (snap) {
        state.events.push(`thief-snap:${snap}:${owner}`);
        state.events.push(
          `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
        );
        continue;
      }
      stagger(state, g, def, power, ctx, owner);
      continue;
    }
    if (
      g.sackDown &&
      shot.kind === 'resonance' &&
      dist2(shot.x, shot.y, mouth.x, mouth.y) <= mr2
    ) {
      if (thiefMouthOpen(g, def)) {
        state.events.push(`thief-mouth:${owner}`);
        breakSeal(state, g, def, 'mouth', owner);
      } else {
        // Before the touch, the mouth is shut: the arrow is spent.
        state.events.push(`thief-snap:mouth:${owner}`);
        state.events.push(
          `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
        );
      }
      continue;
    }
    kept.push(shot);
  }
  state.shots = kept;
};

/** Touching the dropped sack frees your wisp (once a drop, with loot). */
const stepTouch = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  if (!g.sackDown || g.touched || thiefNextSeal(g, def) !== 'touch') return;
  if (!g.lootAtDrop) return;
  const box = sackBox(g.sackX, def, power);
  const who = [state.player, ...state.ghosts].find(
    (a) =>
      cleanBody(a) &&
      boxesOverlap(box, { x: a.x, y: a.y, w: ACTOR_W, h: ACTOR_H })
  );
  if (!who) return;
  g.touched = true;
  const owner = who.isGhost ? who.ghostIndex : -1;
  state.events.push(`thief-touch:${owner}`);
  breakSeal(state, g, def, 'touch', owner);
};

/** Publishes the drawstring ring: hookable while offered. */
const publish = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  power: HijackPower
): void => {
  g.ring = ringPoint(g, def, power);
  const offered = thiefRingOffered(g);
  const chained = shackleChains(state, THIEF_RING).length > 0;
  g.hookable = offered && !chained;
  if (!offered && !chained && g.mode !== 'bound') {
    state.shackles = [];
    return;
  }
  const point: ShacklePoint = {
    id: THIEF_RING,
    x: g.ring.x,
    y: g.ring.y,
    hookable: g.hookable,
    catchBox: sackBox(g.ring.x, def, power),
  };
  state.shackles = [point];
};

/**
 * The Echo Thief's turn, after every body, chain and arrow moved this tick:
 * thefts, the pin, his phase's move (and its strikes), the dropped sack,
 * arrows at his face and the sack, the touch, and the ring for the chain.
 */
export const stepThief = (state: SimulationState, ctx: ThiefContext): void => {
  const g = state.thief;
  const power = thiefPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = thiefPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  g.walking = false;
  // Daily 78: a Heist phase runs its own rules.
  if (def.heist) {
    stepHeist(state, g, def, def.heist, ctx);
    g.clock += 1;
    return;
  }
  stepThefts(state, g, def, power);
  stepPin(state, g, def, power);
  stepDrop(state, g, power);
  if (g.mode === 'opening' && g.clock >= def.opening) setMode(g, 'prowl');
  if (g.mode === 'claw') {
    if (g.clock - g.modeAt >= power.claw.windup) {
      state.events.push(`thief-swipe:${Math.round(g.x)}:${g.facing}`);
      strike(
        state,
        ctx,
        (a) => inFront(g, def, power, a, power.claw.reach),
        'Clawed by the Echo Thief!'
      );
      if (state.status !== 'running') return;
      setMode(g, 'clawed');
    }
  } else if (g.mode === 'clawed') {
    if (g.clock - g.modeAt >= power.claw.recover) setMode(g, 'prowl');
  } else if (
    g.mode === 'prowl' ||
    g.mode === 'gloat' ||
    g.mode === 'snatch' ||
    g.mode === 'inhale' ||
    g.mode === 'bag' ||
    g.mode === 'drag'
  ) {
    if (def.mode === 'pickpocket') stepPickpocket(state, g, def, power);
    else if (def.mode === 'sack-race') stepSackRace(state, g, def, power);
    else stepLarceny(state, g, def, power, ctx);
  }
  if (state.status !== 'running') return;
  stepArrows(state, g, def, power, ctx);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  stepTouch(state, g, def, power);
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  publish(state, g, def, power);
  g.clock += 1;
};

/** The exit portal opens once he is defeated (last phase). */
export const thiefExitOpen = (g: ThiefState): boolean => g.defeated;

// ── Daily 78: the Heist (a rehearsal phase) ───────────────────────────────

const actorBox = (a: ActorState): Box => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const inside = (b: Box, x: number, y: number): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** Ticks left in the damage window (0: none open). */
export const heistWindowLeft = (
  g: ThiefState,
  heist: ThiefHeistDef
): number => {
  const at = g.heist?.windowAt ?? -1;
  return at < 0 ? 0 : Math.max(0, at + heist.windowTicks - g.clock);
};

/** A damage window is open (one knot arrow breaks one seal). */
export const heistWindowOpen = (g: ThiefState, heist: ThiefHeistDef): boolean =>
  heistWindowLeft(g, heist) > 0;

/** A puppet is hauling itself to her sack. */
export const heistHauling = (state: SimulationState): boolean =>
  state.ghosts.some((gh) => gh.alive && gh.hijack === 'haul');

/**
 * Her gloat now: '' (none), 'hoist' (the sack going up) or 'lit' (the knot
 * gold). Only after the last theft was stalled, and never while Gorged.
 */
export const heistGloat = (
  g: ThiefState,
  heist: ThiefHeistDef
): '' | 'hoist' | 'lit' => {
  const gl = heist.gloat;
  const h = g.heist;
  if (!gl || !h || h.gorged || h.settledAt < 0) return '';
  const t = g.clock - (h.settledAt + gl.afterTicks);
  if (t < -gl.hoistTicks) return '';
  if (t < 0) return 'hoist';
  const c = t % gl.everyTicks;
  if (c < gl.exposeTicks) return 'lit';
  return c >= gl.everyTicks - gl.hoistTicks ? 'hoist' : '';
};

/** She starts hoisting the sack this tick (a gloat's telegraph). */
const heistHoistStarts = (g: ThiefState, heist: ThiefHeistDef): boolean => {
  const gl = heist.gloat;
  const h = g.heist;
  if (!gl || !h || h.gorged || h.settledAt < 0) return false;
  const t = g.clock - (h.settledAt + gl.afterTicks);
  if (t === -gl.hoistTicks) return true;
  return t >= 0 && t % gl.everyTicks === gl.everyTicks - gl.hoistTicks;
};

/** The drawstring ring is up: a window opened with only the Snatch left. */
export const heistRingUp = (
  g: ThiefState,
  def: ThiefPhaseDef,
  heist: ThiefHeistDef
): boolean =>
  Boolean(heist.ring) &&
  !g.broken &&
  !g.defeated &&
  heistWindowOpen(g, heist) &&
  thiefNextSeal(g, def) === 'snatch';

/** The knot is gold: in a window, or (off its rim) a haul or a gloat. */
const heistExposed = (
  state: SimulationState,
  g: ThiefState,
  heist: ThiefHeistDef
): boolean => {
  if (g.broken || g.defeated || !g.heist || g.heist.gorged) return false;
  if (heistWindowOpen(g, heist)) return true;
  if (g.clock < g.rimUntil) return false;
  return heistHauling(state) || heistGloat(g, heist) === 'lit';
};

/** The next theft on the belt clock, or null once all have come. */
export const heistTheftDue = (
  g: ThiefState,
  heist: ThiefHeistDef
): { slot: number; tick: number } | null =>
  heist.thefts[g.heist?.next ?? heist.thefts.length] ?? null;

/** The stagger: every thread snaps (puppets stall), a window opens. */
const heistStagger = (
  state: SimulationState,
  g: ThiefState,
  heist: ThiefHeistDef,
  h: ThiefHeistState,
  ctx: ThiefContext,
  owner: number
): void => {
  state.events.push(`thief-stagger:${owner}`);
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || gh.hijack !== 'haul') return;
    delete gh.hijack;
    state.events.push(`thief-thread-snap:${i}`);
    ctx.fracture(i, 'stall');
    // The phase's last theft is stalled: her gloats start counting.
    if (i === h.lastStolen && h.next >= heist.thefts.length) {
      h.settledAt = g.clock;
    }
  });
  h.windowAt = g.clock;
  g.rimUntil = g.clock + heist.cooldownTicks;
  g.hitAt = g.clock;
  setMode(g, 'stagger');
};

/** Arrows at the knot (stagger, or a seal in a window) and the sack. */
const heistArrows = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  heist: ThiefHeistDef,
  h: ThiefHeistState,
  ctx: ThiefContext
): void => {
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    const inKnot = inside(heist.knot, shot.x, shot.y);
    if (
      g.broken ||
      g.defeated ||
      (!inKnot && !inside(heist.sack, shot.x, shot.y))
    ) {
      kept.push(shot);
      continue;
    }
    const owner = shot.owner;
    const open = heistWindowOpen(g, heist);
    let snap = '';
    // A rising shot catches the sack's lip under the knot: too low.
    if (!inKnot || shot.vy < 0) snap = 'sack';
    else if (shot.kind !== 'stun') snap = 'robes';
    else if (open) snap = thiefNextSeal(g, def) === 'snatch' ? 'snatch' : '';
    else if (g.clock < g.rimUntil) snap = 'rim';
    else if (h.gorged) snap = 'gorged';
    else if (!heistExposed(state, g, heist)) snap = 'shut';
    if (snap) {
      state.events.push(`thief-snap:${snap}:${owner}`);
      state.events.push(
        `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
      );
      continue;
    }
    if (open) {
      // One knot arrow, one seal: the window shuts behind it.
      h.windowAt = -1;
      setMode(g, 'prowl');
      state.events.push(`thief-knot:${owner}`);
      breakSeal(state, g, def, 'knot', owner);
      continue;
    }
    heistStagger(state, g, heist, h, ctx, owner);
  }
  state.shots = kept;
};

/**
 * A Heist phase's turn: the belt clock's thefts, the hauls (bagged at the
 * sack, deadly to you), her body, the window and gloats, arrows at the knot,
 * and the drawstring ring (tied at a post: the Sack Snatch).
 */
const stepHeist = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  heist: ThiefHeistDef,
  ctx: ThiefContext
): void => {
  const h = g.heist;
  if (!h) return;
  if (g.mode === 'opening') setMode(g, 'prowl');
  // The belt clock: the hook-hand cocks over the slot's echo, then takes it.
  const due = heist.thefts[h.next];
  if (due) {
    const idx = due.slot - 1;
    const gh = state.ghosts[idx];
    if (g.clock >= due.tick) {
      h.next += 1;
      g.marked = -1;
      if (gh && freeEcho(gh)) {
        hijack(state, g, idx, 'haul');
        h.lastStolen = idx;
      } else {
        h.lastStolen = -1;
        state.events.push(`thief-empty:${due.slot}`);
      }
    } else if (g.clock >= due.tick - heist.windupTicks) {
      const mark = gh && freeEcho(gh) ? idx : -1;
      if (mark >= 0 && mark !== g.marked) {
        state.events.push(`thief-mark:${mark}`);
      }
      g.marked = mark;
    }
  }
  // Hauls: one inside the sack's mouth is bagged (Gorge); one that touches
  // you kills you.
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || gh.hijack !== 'haul') return;
    if (!boxesOverlap(actorBox(gh), heist.bag)) return;
    delete gh.hijack;
    ctx.endClone(gh, 'lost');
    h.gorged = true;
    state.events.push(`thief-bagged:${i}`);
    state.events.push('thief-gorged');
  });
  const p = state.player;
  if (p.alive) {
    const you = actorBox(p);
    // Riding one counts: a puppet 1 px taller touches whoever stands on it.
    const hauled = state.ghosts.some(
      (gh) =>
        gh.alive &&
        gh.hijack === 'haul' &&
        boxesOverlap(you, { ...actorBox(gh), y: gh.y - 1, h: ACTOR_H + 2 })
    );
    if (hauled) {
      ctx.failRun('thief', 'Your stolen echo walked into you!');
      return;
    }
    if (boxesOverlap(you, heist.body)) {
      ctx.failRun('thief', 'Too close to the Echo Thief!');
      return;
    }
  }
  for (const gh of state.ghosts) {
    if (cleanBody(gh) && boxesOverlap(actorBox(gh), heist.body)) {
      ctx.endClone(gh, 'shot');
      if (!gh.alive) state.events.push(`clone-shot:${gh.ghostIndex}:thief`);
    }
  }
  // The window shuts; her gloat (off the window) shows the knot.
  if (h.windowAt >= 0 && !heistWindowOpen(g, heist)) {
    h.windowAt = -1;
    setMode(g, 'prowl');
    state.events.push('thief-window-shut');
  }
  if (h.windowAt < 0) {
    const gloat = heistGloat(g, heist);
    if (gloat === 'lit' && g.mode !== 'gloat') {
      setMode(g, 'gloat');
      state.events.push('thief-gloat');
    } else if (gloat !== 'lit' && g.mode === 'gloat') {
      setMode(g, 'prowl');
      state.events.push('thief-gloat-end');
    }
    if (heistHoistStarts(g, heist)) state.events.push('thief-hoist');
  }
  heistArrows(state, g, def, heist, h, ctx);
  if (g.broken || g.defeated) {
    state.shackles = [];
    return;
  }
  // The drawstring ring: up in a window with only the Snatch left. Tied at
  // a post, the sack tears loose: the Phase Break.
  const up = heistRingUp(g, def, heist);
  const on = shackleChains(state, THIEF_RING);
  const tied = up ? on.find((c) => c.phase === 'tied') : undefined;
  if (tied) {
    state.events.push(`thief-sack-snatch:${tied.owner}`);
    breakSeal(state, g, def, 'snatch', tied.owner);
    state.shackles = [];
    return;
  }
  g.hookable = up && on.length === 0;
  state.shackles =
    up && heist.ring
      ? [
          {
            id: THIEF_RING,
            x: heist.ring.x,
            y: heist.ring.y,
            hookable: g.hookable,
          },
        ]
      : [];
};

/** A Heist's boss bar: the belt clock, hauls, windows, gloats, Gorge. */
const heistBar = (
  state: SimulationState,
  g: ThiefState,
  def: ThiefPhaseDef,
  heist: ThiefHeistDef
): { state: string; status: string } => {
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (g.defeated) return say('defeated', 'Sack snatched');
  if (state.status === 'escaped' || g.broken)
    return say('defeated', 'Phase broken');
  if (g.heist?.gorged) return say('calm', 'Gorged · white knot · rewind');
  if (heistWindowOpen(g, heist)) {
    const left = secs(heistWindowLeft(g, heist));
    return heistRingUp(g, def, heist)
      ? say(
          'vulnerable',
          `Drawstring ring · ${left}s · hook it, tie it at the post`
        )
      : say('vulnerable', `Damage window · ${left}s · one knot arrow`);
  }
  if (heistHauling(state)) {
    return g.clock < g.rimUntil
      ? say('calm', `Hauling · white rim ${secs(g.rimUntil - g.clock)}s`)
      : say('vulnerable', 'Hauling your echo · knot gold');
  }
  const gloat = heistGloat(g, heist);
  if (gloat === 'lit') return say('vulnerable', 'Gloating · knot gold');
  if (gloat === 'hoist') return say('windup', 'Hoisting the sack');
  const due = heistTheftDue(g, heist);
  if (due) {
    return g.marked >= 0
      ? say('windup', `Hook-hand cocked · taking echo ${due.slot}`)
      : say('calm', `${secs(due.tick - g.clock)}s · slot ${due.slot}`);
  }
  if (g.clock < g.rimUntil) {
    return say('calm', `White rim · ${secs(g.rimUntil - g.clock)}s`);
  }
  return say('calm', 'Counting her loot');
};

// ── Puppets (`simulation.ts` asks for a hijacked echo's input) ────────────

/**
 * What a hijacked echo does this tick: walk its script's spot (Carry at his
 * heel, Shield 40 px in front of him, Untie to the nearest post holding a
 * tied chain, then a CHAIN press there). Puppets never jump or shoot.
 */
export const thiefPuppetInput = (
  state: SimulationState,
  idx: number
): InputBitmask => {
  const g = state.thief;
  const gh = state.ghosts[idx];
  const power = thiefPower(state.level);
  if (!g || !gh?.hijack || !power) return INPUT_NONE;
  // Daily 78: a haul walks the hijack road, right along the floor.
  const heist = thiefPhase(state.level, g.phase)?.heist;
  if (gh.hijack === 'haul' && heist) return haulInput(state, gh, heist);
  const cx = centreX(gh);
  let tx = g.x - g.facing * power.carryBehind;
  if (gh.hijack === 'shield') tx = g.x + g.facing * power.shieldAhead;
  if (gh.hijack === 'untie') {
    const knot = nearestTiedPost(state, cx);
    if (knot) {
      const hand = chainHand(gh);
      if (Math.abs(hand.x - knot.x) <= 6 && gh.onGround) {
        // Press and release on alternate ticks: each press is a fresh one.
        return state.tick % 2 === 0 ? INPUT_CHAIN : INPUT_NONE;
      }
      tx = knot.x;
    }
  }
  const dx = tx - cx;
  if (Math.abs(dx) < 3) return INPUT_NONE;
  return dx > 0 ? INPUT_RIGHT : INPUT_LEFT;
};

/**
 * Daily 78: a haul walks right, and hops (Jump held while it rises) a
 * stall or a stone step in front of it up to `hopPx` high.
 */
const haulInput = (
  state: SimulationState,
  gh: ActorState,
  heist: ThiefHeistDef
): InputBitmask => {
  if (!gh.onGround) return gh.vy < 0 ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
  const front = gh.x + ACTOR_W;
  const feet = gh.y + ACTOR_H;
  const ahead = (b: Box): boolean =>
    b.x >= front - 1 &&
    b.x <= front + 6 &&
    b.y < feet - 4 &&
    b.y + b.h > gh.y + 4 &&
    feet - b.y <= heist.hopPx;
  const walls: Box[] = state.level.platforms
    .filter(
      (p) =>
        p.style !== 'ledge' &&
        !p.controlledBySwitchId &&
        !p.controlledBySwitchIds
    )
    .map((p) => ({ x: p.x, y: p.y, w: p.width, h: p.height }));
  for (const o of state.ghosts) {
    if (o.alive && o.strain === 'stall') walls.push(actorBox(o));
  }
  return walls.some(ahead) ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
};

/** The nearest post knot holding a tied chain (the Untie puppet's goal). */
const nearestTiedPost = (state: SimulationState, x: number): Point | null => {
  let best: Point | null = null;
  for (const c of state.chain?.chains ?? []) {
    if (c.phase !== 'tied' || !c.tie || c.tie.kind !== 'post') continue;
    if (!best || Math.abs(c.tie.x - x) < Math.abs(best.x - x)) {
      best = { x: c.tie.x, y: c.tie.y };
    }
  }
  return best;
};

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type ThiefWait = {
  until:
    | 'prowl'
    | 'gloat'
    | 'hookable'
    | 'bound'
    | 'exposed'
    | 'dropped'
    | 'mouth'
    | 'regrab'
    | 'bag'
    | 'snatch';
};

/** Whether a `waitForThief` waypoint is done. */
export const thiefWaitDone = (sim: SimulationState, w: ThiefWait): boolean => {
  const g = sim.thief;
  const def = g ? thiefPhase(sim.level, g.phase) : null;
  if (!g || !def) return true;
  switch (w.until) {
    case 'prowl':
      return g.mode === 'prowl';
    case 'gloat':
      return g.mode === 'gloat';
    case 'hookable':
      return g.hookable;
    case 'bound':
      return g.mode === 'bound';
    case 'exposed':
      return thiefExposed(sim);
    case 'dropped':
      return g.sackDown;
    case 'mouth':
      return thiefMouthOpen(g, def);
    case 'regrab':
      return !g.sackDown;
    case 'bag':
      return g.mode === 'bag';
    case 'snatch':
      return g.mode === 'snatch';
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight. */
export const thiefSealCount = (level: LevelDef): number =>
  (level.echoThief ?? []).reduce((n, p) => n + p.seals.length, 0);

/** The boss bar's pips (true = still standing). */
export const thiefSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.thief;
  if (!g) return [];
  return (state.level.echoThief ?? []).flatMap((p, i) =>
    p.seals.map((_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const thiefBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.thief;
  const def = g ? thiefPhase(state.level, g.phase) : null;
  // Daily 78: a Heist's bar.
  if (g && def?.heist) return heistBar(state, g, def, def.heist);
  const power = thiefPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Robbed blind')
      : say('vulnerable', 'His sack is empty · over the spikes to the portal!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.sackDown) {
    const left = secs(thiefDropLeft(g, power));
    const next = thiefNextSeal(g, def);
    if (next === 'touch' && !g.touched) {
      return g.lootAtDrop
        ? say('vulnerable', `Sack dropped · ${left}s · touch it`)
        : say('calm', `Sack dropped · ${left}s · nothing of yours in it`);
    }
    if (next === 'mouth') {
      return say(
        'vulnerable',
        `Sack dropped · ${left}s · Resonance in its mouth`
      );
    }
    return say('calm', `Sack dropped · ${left}s`);
  }
  if (g.mode === 'bound') {
    const left = secs(thiefTetherLeft(g, power));
    return thiefRimmed(g)
      ? say('calm', `Sack-bound · ${left}s · white rim`)
      : say('vulnerable', `Sack-bound · ${left}s · shoot his face`);
  }
  if (g.mode === 'gloat') {
    return thiefExposed(state)
      ? say('vulnerable', 'Gloating · shoot his face')
      : say('calm', 'Gloating');
  }
  if (g.mode === 'claw') return say('windup', 'Claws raised · back off');
  if (g.mode === 'snatch' || g.mode === 'inhale') {
    return say('windup', 'Snatch · hook the drawstring ring');
  }
  if (g.mode === 'bag') return say('windup', 'Bag · pin the ring or get clear');
  if (g.mode === 'drag')
    return say('windup', 'Dragging the sack · ring offered');
  const due = thiefTheftDue(g, def);
  if (due >= 0 && g.clock >= due - power.theftTelegraph) {
    return g.marked >= 0
      ? say('windup', `He's taking echo ${g.marked + 1}`)
      : say('calm', 'Sniffing for an echo');
  }
  if (g.mode === 'opening') return say('calm', 'Out of the smoke');
  if (def.mode === 'larceny' && g.target === -2) {
    return say('calm', 'Nothing to steal · he hunts you');
  }
  return say('calm', thiefHasLoot(state) ? 'Holding your echo' : 'Prowling');
};
