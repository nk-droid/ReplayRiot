import type { ProphecyPower } from './bosses';
import {
  shackleTethers,
  snapChain,
  strainChain,
  type ChainState,
} from './chain';
import type { LevelDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  ArrowKind,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';
import { pathPosition } from './strains';

/**
 * Stage 142 · The Paradox Seer, Oracle of the Recorded Hour.
 * Spec: plans/campaign/bosses/paradox-seer.md and stages/stage_142.md.
 * Introduces **prophecy** and the **broken prophecy**; phase 3 adds the
 * **self-fulfilling strike**.
 *
 * - **Prophecy.** Each cycle she casts (36 ticks, her brass tail ring
 *   showing), then marks where her targets' recordings put them
 *   `lookahead` ticks on: each target's recorded path (the paradox snag's
 *   re-simulated path, `strains.ts`, never the client's keyframes) at its
 *   recording clock + lookahead, clamped to the recording's end. When the
 *   mark's time comes a lance falls on it: an echo whose prophecy holds
 *   (within 48 px of its mark) is shot, and anyone else within 28 px is hit
 *   too (you die). Stone (a stalled echo) shrugs a lance off.
 * - **Readable.** Only an echo with a running recording clock: alive,
 *   clean or Mirrored, not hijacked. Stalled, feral, looping, hijacked and
 *   dead echoes can't be read; a spent echo can (its future stands still).
 *   Phase 1 reads the nearest one (feet to her feet; ties: the older slot),
 *   phases 2–3 every one. She can't read you: the present has no recording.
 * - **Broken prophecy.** At the strike a target that is alive and more
 *   than 48 px off its mark broke it: a **drift break**, or a **snag
 *   break** if it has stalled. A dead echo voids it. A break staggers her:
 *   150 ticks with her dials open (ordinary: crown and heart, 1 seal each;
 *   the phase's Break: the crown alone, 2 seals). Her dials are armoured
 *   until 240 ticks after a stagger began; a break inside that is wasted.
 * - **Phase Breaks.** Phase 1: a snag break. Phase 2: two breaks at one
 *   strike (a double paradox). Phase 3: the **self-fulfilling strike** —
 *   a mark that lies inside her own body when it falls, on an echo whose
 *   prophecy holds: she foresaw herself, and her lance takes her (2 seals);
 *   the echo it was meant for is spared.
 * - **Hindsight.** Once a cycle she marks where you stand and strikes it 60
 *   ticks later (anyone in the mark is hit).
 * - **Tail ring.** Hookable only while she casts. Tied to a post (or bound)
 *   during the cast, the cast fails ("fate unread"): no marks until the
 *   tether time is up (90; 180 Tempered) or the chain lets go. A strike
 *   already marked still lands.
 * - Phase 3: she drifts along her fate line (x1 → x2 → x1, `pxPerTick`, at
 *   x1 on phase tick 0), dials and all.
 *
 * Doc rules kept that treat you and echoes differently (flagged in
 * SEER_API.md): prophecies read only echoes, hindsight marks only you.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;

/** The shackle id of her tail ring. */
export const SEER_TAIL = 'seer-tail';

export type SeerBreak = 'snag-break' | 'double-paradox' | 'self-strike';

/** One phase of the fight (one segment of the chamber). */
export type SeerPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  cycleTicks: number;
  /** Cycle tick her cast ends and the marks are placed (cast: c 0 … markAt − 1). */
  markAt: number;
  /** How far ahead she reads; each mark strikes this many ticks later. */
  lookahead: number;
  /** Phase 1: the nearest readable echo; phases 2–3: every readable echo. */
  targets: 'nearest' | 'all';
  /** Phase 3: her fate line along the walk (she starts at x1). */
  path?: { x1: number; x2: number; pxPerTick: number };
  /** How the Phase Break is taken. */
  breakHit: SeerBreak;
  quiver?: QuiverDef;
  /** Daily 84: the rehearsal's two eyes (`SeerEyesDef`). */
  eyes?: SeerEyesDef;
  /**
   * Daily 84: ids of platforms, plates, levers, crates and haste fields
   * that exist only in the phases listing them (any id no phase lists is
   * in every phase).
   */
  layer?: string[];
};

/** Daily 84: one of the rehearsal's eyes. */
export type SeerEyeDef = {
  /** The clone slot it reads (1-based). */
  slot: number;
  /** Cycle tick it marks (its 36-tick wind-up glows before). */
  markAt: number;
  /** How far ahead it reads: the mark strikes this many ticks later. */
  lookahead: number;
  /** It reads its echo only once a Resonance Arrow has woken it this phase. */
  woken?: boolean;
};

/**
 * Daily 84 · Seer's Prophecy: a rehearsal phase on two eyes. Each eye reads
 * one slot on its own clock (its marks all fall on one strike); her
 * campaign targeting, liars and Phase Breaks don't run.
 * - **Correction.** At the strike she needs both prophecies broken: one
 *   break alone, or two whose drifts began within `apart` px of each other
 *   (one change of the world, seen twice), she corrects: no recoil.
 * - **Double paradox.** Two breaks, apart: she recoils (`staggerTicks`),
 *   her crown dial (1 seal) and heart dial (1 seal, the Phase Break) open
 *   together. Her next cycle waits for the recoil to end.
 * - **Hindsight** marks you at `hindsightAt` each cycle.
 */
export type SeerEyesDef = {
  eyes: SeerEyeDef[];
  hindsightAt: number;
  apart: number;
  /** Ticks before her first cast (default: the power's opening). */
  openingTicks?: number;
};

export type SeerMark = {
  /** The echo foretold, or -1: hindsight on you. */
  target: number;
  /** The mark's centre. */
  x: number;
  y: number;
  at: number;
  strikeAt: number;
  /** Phase 3: the mark lies on her own path when it falls. */
  self: boolean;
};

export type SeerWindow = {
  kind: 'ordinary' | 'break';
  at: number;
  until: number;
  /** Dials still open in this window (each takes one arrow). */
  crown: boolean;
  heart: boolean;
};

export type SeerMode = 'opening' | 'act';

export type SeerState = {
  phase: number;
  /** Phase clock (ticks since the segment started: the doc's "pt"). */
  clock: number;
  /** The act's clock (after the opening). */
  act: number;
  mode: SeerMode;
  /** Her feet (she hovers: the tail tip 40 px over the floor). */
  x: number;
  y: number;
  home: Point;
  marks: SeerMark[];
  /** The opening's foretelling (harmless): where you stood. */
  foretold: Point | null;
  window: SeerWindow | null;
  /** The last stagger (client recoil), and the dial armour's end. */
  recoilAt: number;
  armourUntil: number;
  /** Her tail ring is tied: no marks until this clock (or it lets go). */
  tetherUntil: number;
  /** Ticks each untied hook has hung on the ring, by chain id. */
  shake: Record<number, number>;
  /** Phase 3: the last self-fulfilling strike. */
  selfAt: number;
  /**
   * Echoes she can't read again: each broke one of her prophecies (or
   * showed her her own end). Purifying one (Resonance) makes it readable.
   */
  liars: number[];
  ordinary: number;
  breaks: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
  /** Daily 84: echoes a Resonance Arrow has woken this phase. */
  woken?: number[];
  /** Daily 84: where each echo's latest drift began (its centre). */
  driftFrom?: Record<number, Point>;
};

/** The run's hooks for her turn. */
export type SeerContext = {
  endClone: (ghost: ActorState, fate: 'shot') => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/** Seals each phase: two ordinary (dial arrows) and the Phase Break (2). */
export const SEER_ORDINARY_SEALS = 2;
export const SEER_BREAK_SEALS = 2;
/** The opening's foretelling: marked, then it fades (no lance). */
const FORETELL_AT = 20;
const FORETELL_TICKS = 60;
/** A tether goes red for its last second. */
const RED_TICKS = 60;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's prophecy power, if the Paradox Seer runs it. */
export const seerPower = (level: LevelDef): ProphecyPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'prophecy' && level.seer?.length ? p : null;
};

export const seerPhase = (
  level: LevelDef,
  phase: number
): SeerPhaseDef | null => level.seer?.[phase] ?? null;

export const isFinalSeerPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.seer?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: the phase's quiver, if it has one
 * (daily 84: and only its own layer's things).
 */
export const seerPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const quiver = level.seer?.[segment]?.quiver;
  // Daily 84: things some phase layers exist only in the phases listing them.
  const layered = new Set((level.seer ?? []).flatMap((p) => p.layer ?? []));
  if (!quiver && layered.size === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  let out: LevelDef = quiver ? { ...level, quiver } : { ...level };
  if (layered.size > 0) {
    const mine = new Set(level.seer?.[segment]?.layer ?? []);
    const keep = (item: { id: string }): boolean =>
      !layered.has(item.id) || mine.has(item.id);
    out = {
      ...out,
      platforms: out.platforms.filter(keep),
      switches: out.switches.filter(keep),
      crates: out.crates.filter(keep),
      ...(out.levers ? { levers: out.levers.filter(keep) } : {}),
      ...(out.hasteFields ? { hasteFields: out.hasteFields.filter(keep) } : {}),
    };
  }
  cache.set(segment, out);
  return out;
};

/** Her feet x on her fate line at phase tick `clock` (phase 3). */
export const seerPathX = (
  path: NonNullable<SeerPhaseDef['path']>,
  clock: number
): number => {
  const span = path.x2 - path.x1;
  if (span <= 0 || path.pxPerTick <= 0) return path.x1;
  const t = (clock * path.pxPerTick) % (2 * span);
  return t <= span ? path.x1 + t : path.x2 - (t - span);
};

export const createSeerState = (
  level: LevelDef,
  segment: number
): SeerState | null => {
  const def = seerPhase(level, segment);
  const power = seerPower(level);
  if (!def || !power) return null;
  const home = { x: level.boss?.x ?? 960, y: level.boss?.y ?? 400 };
  return {
    phase: segment,
    clock: 0,
    act: 0,
    mode: 'opening',
    x: def.path ? seerPathX(def.path, 0) : home.x,
    y: home.y,
    home,
    marks: [],
    foretold: null,
    window: null,
    recoilAt: -1000,
    armourUntil: -1,
    tetherUntil: -1,
    shake: {},
    selfAt: -1000,
    liars: [],
    ordinary: 0,
    breaks: 0,
    broken: false,
    defeated: false,
    defeatedAt: -1,
    // Daily 84: the rehearsal's eyes track wakings and drifts.
    ...(def.eyes ? { woken: [], driftFrom: {} } : {}),
  };
};

// ── The schedule ──────────────────────────────────────────────────────────

/** Where the act is in its cycle, and which cycle. */
export const seerCycle = (
  g: SeerState,
  def: SeerPhaseDef
): { c: number; k: number } => ({
  c: g.act % def.cycleTicks,
  k: Math.floor(g.act / def.cycleTicks),
});

const acting = (g: SeerState): boolean =>
  g.mode === 'act' && !g.broken && !g.defeated;

/** She is casting (her tail ring shows). */
export const seerCasting = (g: SeerState, def: SeerPhaseDef): boolean =>
  acting(g) && seerCycle(g, def).c < def.markAt;

/** Her tail ring is tied fast (her casts fail). */
export const seerTethered = (g: SeerState): boolean => g.clock < g.tetherUntil;

/** A dial takes an arrow now. */
export const seerDialOpen = (g: SeerState, dial: 'crown' | 'heart'): boolean =>
  acting(g) && g.window !== null && g.window[dial];

// ── Geometry ──────────────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number };

const centre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const boxHas = (b: Box, x: number, y: number): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** A stalled echo or a statue is stone. */
const stone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

export const seerBody = (g: SeerState, power: ProphecyPower): Box => ({
  x: g.x - power.body.w / 2,
  y: g.y - power.body.h,
  w: power.body.w,
  h: power.body.h,
});

/** Her body box with her feet at x (phase 3: where she will be). */
const bodyAt = (x: number, y: number, power: ProphecyPower): Box => ({
  x: x - power.body.w / 2,
  y: y - power.body.h,
  w: power.body.w,
  h: power.body.h,
});

export const seerDial = (
  g: SeerState,
  power: ProphecyPower,
  dial: 'crown' | 'heart'
): Point & { r: number } => {
  const d = dial === 'crown' ? power.crownDial : power.heartDial;
  return { x: g.x, y: g.y + d.dy, r: d.r };
};

export const seerTailRing = (
  g: SeerState,
  power: ProphecyPower
): Point & { r: number } => ({
  x: g.x,
  y: g.y + power.tailRing.dy,
  r: power.tailRing.r,
});

/** Where she will be (feet x) at phase tick `clock`. */
const xAt = (g: SeerState, def: SeerPhaseDef, clock: number): number =>
  def.path ? seerPathX(def.path, clock) : g.home.x;

// ── Reading ───────────────────────────────────────────────────────────────

/**
 * Echo `i` has a running recording clock and a path she can read, and
 * hasn't proved her wrong since it was last purified.
 */
export const seerReadable = (state: SimulationState, i: number): boolean => {
  const a = state.ghosts[i];
  if (!a || !a.alive || a.hijack) return false;
  if (state.seer?.liars.includes(i)) return false;
  if (a.strain !== 'none' && a.strain !== 'mirror') return false;
  const path = state.snag?.paths[i];
  return Boolean(path && path.length >= 2);
};

/** Where echo `i`'s recording puts its centre `ahead` ticks from now. */
export const seerForesee = (
  state: SimulationState,
  i: number,
  ahead: number
): Point | null => {
  const clock = (state.ghostClocks[i] ?? state.ghostClock) + ahead;
  const at = pathPosition(state.snag?.paths[i], clock);
  return at ? { x: at.x + ACTOR_W / 2, y: at.y + ACTOR_H / 2 } : null;
};

/** The echoes she reads at a mark: the nearest (phase 1) or all. */
const pickTargets = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef
): number[] => {
  const readable = state.ghosts
    .map((a, i) => ({
      i,
      d: Math.hypot(a.x + ACTOR_W / 2 - g.x, a.y + ACTOR_H - g.y),
    }))
    .filter((e) => seerReadable(state, e.i));
  if (def.targets === 'all') return readable.map((e) => e.i);
  readable.sort((a, b) => a.d - b.d || a.i - b.i);
  return readable.slice(0, 1).map((e) => e.i);
};

/** The echoes she would read if she marked now (the client's cast ring). */
export const seerWouldRead = (state: SimulationState): number[] => {
  const g = state.seer;
  const def = g ? seerPhase(state.level, g.phase) : null;
  // Daily 84: the eye winding up reads its own slot.
  if (g && def?.eyes) {
    const eye = seerEyeCasting(g, def);
    return eye && eyeReads(state, g, eye) ? [eye.slot - 1] : [];
  }
  return g && def ? pickTargets(state, g, def) : [];
};

// ── Daily 84: the rehearsal's two eyes ────────────────────────────────────

/** Daily 84: an eye glows this many ticks before it marks. */
export const SEER_EYE_WINDUP = 36;

/** Daily 84: the eye winding up now (the client's eye glow), if any. */
export const seerEyeCasting = (
  g: SeerState,
  def: SeerPhaseDef
): SeerEyeDef | null => {
  if (!def.eyes || !acting(g)) return null;
  const { c } = seerCycle(g, def);
  return (
    def.eyes.eyes.find(
      (e) => c >= e.markAt - SEER_EYE_WINDUP && c < e.markAt
    ) ?? null
  );
};

/** Daily 84: whether an eye can read its slot's echo now. */
const eyeReads = (
  state: SimulationState,
  g: SeerState,
  eye: SeerEyeDef
): boolean => {
  const i = eye.slot - 1;
  if (!seerReadable(state, i)) return false;
  return !eye.woken || Boolean(g.woken?.includes(i));
};

/** Daily 84: an eye marks its echo's recorded future (or can't read it). */
const placeEyeMark = (
  state: SimulationState,
  g: SeerState,
  eye: SeerEyeDef
): void => {
  if (seerTethered(g)) {
    state.events.push('seer-unread');
    return;
  }
  const i = eye.slot - 1;
  const p = eyeReads(state, g, eye)
    ? seerForesee(state, i, eye.lookahead)
    : null;
  if (!p) {
    state.events.push(`seer-mark-none:${i}`);
    return;
  }
  g.marks.push({
    target: i,
    x: p.x,
    y: p.y,
    at: g.clock,
    strikeAt: g.clock + eye.lookahead,
    self: false,
  });
  state.events.push(`seer-mark:${i}:${Math.round(p.x)}:${Math.round(p.y)}`);
};

/** Daily 84: wakings (Resonance) and where each drift began. */
const trackEyes = (state: SimulationState, g: SeerState): void => {
  for (const ev of state.events) {
    const [kind, idx] = ev.split(':');
    const i = Number(idx);
    if (kind === 'clone-purified' && g.woken && !g.woken.includes(i)) {
      g.woken.push(i);
    } else if (kind === 'snag-drift' && g.driftFrom) {
      const a = state.ghosts[i];
      if (a) g.driftFrom[i] = centre(a);
    }
  }
};

/** Daily 84: a double paradox opens both dials still standing. */
const eyeStagger = (
  state: SimulationState,
  g: SeerState,
  power: ProphecyPower
): void => {
  g.recoilAt = g.clock;
  if (g.clock < g.armourUntil) {
    state.events.push('seer-recoil:armour');
    return;
  }
  const crown = g.ordinary < 1;
  const heart = g.breaks < 1;
  if (!crown && !heart) {
    state.events.push('seer-recoil:spent');
    return;
  }
  g.window = {
    kind: 'ordinary',
    at: g.clock,
    until: g.clock + power.staggerTicks,
    crown,
    heart,
  };
  g.armourUntil = g.clock + power.dialArmorTicks;
  state.events.push('seer-stagger:double');
};

/**
 * Daily 84: the strike. Both prophecies broken, their drifts begun `apart`
 * or more from each other, is a double paradox; anything less she corrects.
 */
const stepEyeStrikes = (
  state: SimulationState,
  g: SeerState,
  eyes: SeerEyesDef,
  power: ProphecyPower,
  ctx: SeerContext
): void => {
  const due = g.marks.filter((m) => m.strikeAt <= g.clock);
  if (due.length === 0) return;
  g.marks = g.marks.filter((m) => m.strikeAt > g.clock);
  for (const m of due.filter((x) => x.target < 0)) {
    lance(state, m, power, ctx, false);
    if (state.status !== 'running') return;
  }
  const broken: number[] = [];
  for (const m of due.filter((x) => x.target >= 0)) {
    const out = outcomeOf(state, m, power);
    if (out === 'drift' || out === 'snag') {
      broken.push(m.target);
      state.events.push(`seer-broken:${out}:${m.target}`);
    } else if (out === 'void') {
      state.events.push(`seer-void:${m.target}`);
    } else {
      state.events.push(`seer-fulfilled:${m.target}`);
    }
    lance(state, m, power, ctx, out === 'holds');
    if (state.status !== 'running') return;
  }
  const [a, b] = broken;
  if (a === undefined) return;
  if (b === undefined) {
    state.events.push(`seer-corrected:single:${a}`);
    return;
  }
  const from = (i: number): Point | null => {
    const at = g.driftFrom?.[i];
    const gh = state.ghosts[i];
    return at ?? (gh ? centre(gh) : null);
  };
  const pa = from(a);
  const pb = from(b);
  if (pa && pb && Math.hypot(pa.x - pb.x, pa.y - pb.y) < eyes.apart) {
    state.events.push(`seer-corrected:same:${a}:${b}`);
    return;
  }
  state.events.push('seer-double-paradox');
  eyeStagger(state, g, power);
};

/** Daily 84: an eyes phase is done once both dials have fallen. */
const eyesDone = (g: SeerState): boolean => g.ordinary >= 1 && g.breaks >= 1;

/** Daily 84: seals in one phase (an eyes phase: crown and heart). */
const phaseSeals = (def: SeerPhaseDef): number =>
  def.eyes ? 2 : SEER_ORDINARY_SEALS + SEER_BREAK_SEALS;

const placeMarks = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef,
  power: ProphecyPower
): void => {
  if (seerTethered(g)) {
    state.events.push('seer-unread');
    return;
  }
  const targets = pickTargets(state, g, def);
  if (targets.length === 0) {
    state.events.push('seer-mark-none');
    return;
  }
  const strikeAt = g.clock + def.lookahead;
  const herX = xAt(g, def, strikeAt);
  for (const i of targets) {
    const p = seerForesee(state, i, def.lookahead);
    if (!p) continue;
    const self =
      def.breakHit === 'self-strike' &&
      boxHas(bodyAt(herX, g.y, power), p.x, p.y);
    g.marks.push({ target: i, x: p.x, y: p.y, at: g.clock, strikeAt, self });
    state.events.push(
      `seer-mark:${i}:${Math.round(p.x)}:${Math.round(p.y)}${self ? ':self' : ''}`
    );
  }
};

const markHindsight = (state: SimulationState, g: SeerState): void => {
  const p = state.player;
  if (!p.alive) return;
  const power = seerPower(state.level);
  if (!power) return;
  const c = centre(p);
  g.marks.push({
    target: -1,
    x: c.x,
    y: c.y,
    at: g.clock,
    strikeAt: g.clock + power.hindsight.delay,
    self: false,
  });
  state.events.push(
    `seer-hindsight-mark:${Math.round(c.x)}:${Math.round(c.y)}`
  );
};

// ── Seals ─────────────────────────────────────────────────────────────────

const sealCount = (g: SeerState): number => g.ordinary + g.breaks;

const phaseDone = (g: SeerState): boolean =>
  g.ordinary >= SEER_ORDINARY_SEALS && g.breaks >= SEER_BREAK_SEALS;

const phaseBreak = (state: SimulationState, g: SeerState): void => {
  state.shackles = [];
  g.marks = [];
  g.window = null;
  if (!isFinalSeerPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('seer-defeated');
};

const takeBreak = (
  state: SimulationState,
  g: SeerState,
  kind: string,
  who: string
): boolean => {
  if (g.breaks >= SEER_BREAK_SEALS) return false;
  for (let n = 0; n < SEER_BREAK_SEALS; n += 1) {
    g.breaks += 1;
    state.events.push(`seer-seal:break:${kind}:${who}:${sealCount(g)}`);
  }
  return true;
};

/** A broken prophecy staggers her: her dials open, unless armoured. */
const stagger = (
  state: SimulationState,
  g: SeerState,
  power: ProphecyPower,
  phaseBreakHit: boolean
): void => {
  g.recoilAt = g.clock;
  if (g.clock < g.armourUntil) {
    state.events.push('seer-recoil:armour');
    return;
  }
  const kind: SeerWindow['kind'] | null =
    phaseBreakHit && g.breaks < SEER_BREAK_SEALS
      ? 'break'
      : g.ordinary < SEER_ORDINARY_SEALS
        ? 'ordinary'
        : null;
  if (!kind) {
    state.events.push('seer-recoil:spent');
    return;
  }
  g.window = {
    kind,
    at: g.clock,
    until: g.clock + power.staggerTicks,
    crown: true,
    heart: kind === 'ordinary',
  };
  g.armourUntil = g.clock + power.dialArmorTicks;
  state.events.push(`seer-stagger:${kind}`);
};

// ── Lances ────────────────────────────────────────────────────────────────

type Outcome = 'holds' | 'drift' | 'snag' | 'void';

const outcomeOf = (
  state: SimulationState,
  m: SeerMark,
  power: ProphecyPower
): Outcome => {
  const a = state.ghosts[m.target];
  if (!a || !a.alive) return 'void';
  if (a.strain === 'stall') return 'snag';
  const c = centre(a);
  return Math.hypot(c.x - m.x, c.y - m.y) > power.breakDistance
    ? 'drift'
    : 'holds';
};

/** The lance at a mark: whoever is in it (and a held target) is hit. */
const lance = (
  state: SimulationState,
  m: SeerMark,
  power: ProphecyPower,
  ctx: SeerContext,
  holds: boolean
): void => {
  state.events.push(
    `seer-lance:${Math.round(m.x)}:${Math.round(m.y)}:${m.target}`
  );
  const inMark = (a: ActorState): boolean => {
    const c = centre(a);
    return Math.hypot(c.x - m.x, c.y - m.y) <= power.markR;
  };
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || stone(gh)) return;
    if (!inMark(gh) && !(holds && i === m.target)) return;
    ctx.endClone(gh, 'shot');
    if (!gh.alive) {
      state.events.push(`seer-lance-hit:${i}`);
      state.events.push(`clone-shot:${i}:lance`);
    }
  });
  const p = state.player;
  if (p.alive && inMark(p)) {
    state.events.push('seer-lance-hit:-1');
    ctx.failRun(
      'seer',
      m.target < 0
        ? 'Struck where you stood: her hindsight'
        : 'Struck by a prophecy lance'
    );
  }
};

/** This tick's strikes: hindsight, then the prophecies (all at once). */
const stepStrikes = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef,
  power: ProphecyPower,
  ctx: SeerContext
): void => {
  const due = g.marks.filter((m) => m.strikeAt <= g.clock);
  if (due.length === 0) return;
  g.marks = g.marks.filter((m) => m.strikeAt > g.clock);
  for (const m of due.filter((x) => x.target < 0)) {
    lance(state, m, power, ctx, false);
    if (state.status !== 'running') return;
  }
  const prophecies = due.filter((x) => x.target >= 0);
  if (prophecies.length === 0) return;
  const breaks: Array<{ i: number; kind: 'drift' | 'snag' }> = [];
  let selfStrikes = 0;
  const herBody = seerBody(g, power);
  for (const m of prophecies) {
    const out = outcomeOf(state, m, power);
    const self =
      def.breakHit === 'self-strike' &&
      out === 'holds' &&
      boxHas(herBody, m.x, m.y);
    if (out === 'drift' || out === 'snag') {
      breaks.push({ i: m.target, kind: out });
      if (!g.liars.includes(m.target)) g.liars.push(m.target);
      state.events.push(`seer-broken:${out}:${m.target}`);
    } else if (out === 'void') {
      state.events.push(`seer-void:${m.target}`);
    }
    if (self) {
      // She foresaw herself: the lance takes her, not the echo.
      selfStrikes += 1;
      g.selfAt = g.clock;
      if (!g.liars.includes(m.target)) g.liars.push(m.target);
      state.events.push(`seer-self-strike:${m.target}`);
      continue;
    }
    if (out === 'holds') state.events.push(`seer-fulfilled:${m.target}`);
    lance(state, m, power, ctx, out === 'holds');
    if (state.status !== 'running') return;
  }
  if (selfStrikes > 0) {
    if (!takeBreak(state, g, 'self', 'lance')) {
      state.events.push('seer-self-strike:spent');
    }
  }
  if (breaks.length > 0) {
    const phaseBreakHit =
      (def.breakHit === 'snag-break' &&
        breaks.some((b) => b.kind === 'snag')) ||
      (def.breakHit === 'double-paradox' && breaks.length >= 2);
    if (breaks.length >= 2) state.events.push('seer-double-paradox');
    stagger(state, g, power, phaseBreakHit);
  }
  if (phaseDone(g)) phaseBreak(state, g);
};

// ── Arrows ────────────────────────────────────────────────────────────────

/**
 * An arrow in one of the shot's sub-steps. Her body is intangible (arrows
 * fly through); her crown and heart dials take a Stun or Heavy Arrow while
 * a broken prophecy has them open, and snap anything else. True when she
 * stopped it.
 */
export const seerShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.seer;
  const power = state.level ? seerPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  for (const dial of ['crown', 'heart'] as const) {
    const d = seerDial(g, power, dial);
    if ((x - d.x) ** 2 + (y - d.y) ** 2 > d.r * d.r) continue;
    const snap = (why: string): boolean => {
      state.events.push(`seer-snap:${why}:${dial}:${shot.owner}`);
      state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
      return true;
    };
    if (!seerDialOpen(g, dial)) {
      return snap(g.clock < g.armourUntil ? 'armour' : 'closed');
    }
    if (!dialTakes(shot.kind)) return snap(shot.kind);
    dialHit(state, g, dial, String(shot.owner));
    return true;
  }
  return false;
};

const dialTakes = (kind: ArrowKind): boolean =>
  kind === 'stun' || kind === 'heavy';

const dialHit = (
  state: SimulationState,
  g: SeerState,
  dial: 'crown' | 'heart',
  who: string
): void => {
  const w = g.window;
  if (!w) return;
  w[dial] = false;
  state.events.push(`seer-dial:${dial}:${who}`);
  // Daily 84: the crown is the ordinary seal, the heart the Phase Break.
  if (seerPhase(state.level, g.phase)?.eyes) {
    if (dial === 'crown') g.ordinary += 1;
    else g.breaks += 1;
    const kind = dial === 'crown' ? 'ordinary' : 'break';
    state.events.push(`seer-seal:${kind}:${dial}:${who}:${sealCount(g)}`);
    if (!w.crown && !w.heart) g.window = null;
    if (eyesDone(g)) phaseBreak(state, g);
    return;
  }
  if (w.kind === 'break') {
    takeBreak(state, g, dial, who);
    g.window = null;
  } else if (g.ordinary < SEER_ORDINARY_SEALS) {
    g.ordinary += 1;
    state.events.push(`seer-seal:ordinary:${dial}:${who}:${sealCount(g)}`);
    if (g.ordinary >= SEER_ORDINARY_SEALS || (!w.crown && !w.heart)) {
      g.window = null;
    }
  }
  if (phaseDone(g)) phaseBreak(state, g);
};

// ── Her tail ring ─────────────────────────────────────────────────────────

/** Chains hooked or tied to her tail ring (a bind with an end there counts). */
const ringChains = (state: SimulationState): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      ((c.target?.kind === 'shackle' && c.target.id === SEER_TAIL) ||
        (c.bind?.b.kind === 'shackle' && c.bind.b.id === SEER_TAIL))
  );

const tiedRing = (state: SimulationState): ChainState[] =>
  ringChains(state).filter((c) => c.phase === 'tied');

/** Untied hooks on the ring are shaken off after `shakeTicks`. */
const stepShake = (
  state: SimulationState,
  g: SeerState,
  power: ProphecyPower
): void => {
  const seen: Record<number, number> = {};
  for (const c of ringChains(state)) {
    if (c.phase !== 'attached') continue;
    // A bind's second hook is on its way: it isn't dangling.
    if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) {
      seen[c.id] = g.shake[c.id] ?? 0;
      continue;
    }
    const n = (g.shake[c.id] ?? 0) + 1;
    seen[c.id] = n;
    if (n > power.shakeTicks) {
      state.events.push(`seer-shook:${c.owner}`);
      snapChain(state, c, 'tension');
    }
  }
  g.shake = seen;
};

const stepTether = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef,
  power: ProphecyPower
): void => {
  const tied = tiedRing(state);
  if (!seerTethered(g)) {
    if (g.tetherUntil >= 0) {
      // Time's up: the chain is torn off her tail.
      for (const c of ringChains(state)) snapChain(state, c, 'tension');
      g.tetherUntil = -1;
      state.events.push('seer-tether-end:snap');
      return;
    }
    if (tied.length === 0 || !seerCasting(g, def)) return;
    const ticks = power.tetherTicks * (state.level.chain?.tempered ? 2 : 1);
    g.tetherUntil = g.clock + ticks;
    state.events.push(`seer-tether:${tied[0]?.owner ?? -1}`);
    return;
  }
  if (tied.length === 0) {
    g.tetherUntil = -1;
    state.events.push('seer-tether-end:free');
    return;
  }
  // Phase 3: her fate line drags the ring; a chain it outruns strains.
  const ring = seerTailRing(g, power);
  for (const t of shackleTethers(state, SEER_TAIL, ring.y)) {
    if (ring.x < t.lo || ring.x > t.hi) strainChain(t.c);
  }
  if (g.tetherUntil - g.clock <= RED_TICKS) {
    for (const c of tied) strainChain(c);
  }
};

/** Her tail ring as a shackle point: shown while she casts or is held. */
const publish = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef,
  power: ProphecyPower
): void => {
  const casting = seerCasting(g, def);
  if (!casting && !seerTethered(g)) {
    state.shackles = [];
    return;
  }
  const ring = seerTailRing(g, power);
  state.shackles = [
    {
      id: SEER_TAIL,
      x: ring.x,
      y: ring.y,
      hookable: casting && !seerTethered(g),
    },
  ];
};

// ── Her turn ──────────────────────────────────────────────────────────────

const stepOpening = (state: SimulationState, g: SeerState): void => {
  if (g.phase !== 0) return;
  const p = state.player;
  if (g.clock === FORETELL_AT && p.alive) {
    g.foretold = centre(p);
    state.events.push(
      `seer-foretell:${Math.round(g.foretold.x)}:${Math.round(g.foretold.y)}`
    );
  } else if (g.foretold && g.clock === FORETELL_AT + FORETELL_TICKS) {
    // She reads the present wrong: the runner has no recording.
    const c = centre(p);
    const stayed = Math.hypot(c.x - g.foretold.x, c.y - g.foretold.y) <= 28;
    state.events.push(`seer-foretell-end:${stayed ? 'stood' : 'moved'}`);
    g.foretold = null;
  }
};

const stepSchedule = (
  state: SimulationState,
  g: SeerState,
  def: SeerPhaseDef,
  power: ProphecyPower
): void => {
  if (g.mode !== 'act') return;
  const { c } = seerCycle(g, def);
  if (c === 0) state.events.push('seer-cast');
  // Daily 84: each eye marks its own slot on its own clock.
  if (def.eyes) {
    for (const eye of def.eyes.eyes) {
      if (c === eye.markAt) placeEyeMark(state, g, eye);
    }
    if (c === def.eyes.hindsightAt) markHindsight(state, g);
    return;
  }
  if (c === def.markAt) placeMarks(state, g, def, power);
  if (c === power.hindsight.markAt) markHindsight(state, g);
};

/**
 * The Paradox Seer's turn, after every body, chain and arrow moved this
 * tick: she drifts on her fate line (phase 3), her lances fall, her window
 * closes, her tail ring is shaken or held, and she casts and marks on her
 * clock.
 */
export const stepSeer = (state: SimulationState, ctx: SeerContext): void => {
  const g = state.seer;
  const power = seerPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = seerPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.clock += 1;
    return;
  }
  // Daily 84: an eyes phase may hold a longer opening.
  const opening = def.eyes?.openingTicks ?? power.openingTicks;
  if (g.mode === 'opening' && g.clock >= opening) {
    g.mode = 'act';
    g.foretold = null;
    state.events.push('seer-act');
  }
  if (def.path) g.x = seerPathX(def.path, g.clock);
  // A purified echo walks on as a contradiction: she can read it again.
  for (const ev of state.events) {
    if (!ev.startsWith('clone-purified:')) continue;
    const i = Number(ev.split(':')[1]);
    g.liars = g.liars.filter((k) => k !== i);
  }
  if (def.eyes) trackEyes(state, g);
  if (g.mode === 'opening') stepOpening(state, g);
  if (g.window && g.clock >= g.window.until) {
    g.window = null;
    state.events.push('seer-window-close');
  }
  if (def.eyes) stepEyeStrikes(state, g, def.eyes, power, ctx);
  else stepStrikes(state, g, def, power, ctx);
  if (state.status !== 'running' || g.broken || g.defeated) return;
  stepShake(state, g, power);
  stepTether(state, g, def, power);
  stepSchedule(state, g, def, power);
  publish(state, g, def, power);
  // Daily 84: her next cycle waits for a recoil to end.
  const hold =
    def.eyes !== undefined &&
    g.window !== null &&
    seerCycle(g, def).c === def.cycleTicks - 1;
  if (g.mode === 'act' && !hold) g.act += 1;
  g.clock += 1;
};

/** The way out opens once she is defeated (last phase). */
export const seerExitOpen = (g: SeerState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) and the boss bar ────────────────────

/** Seals across the whole fight (4 a phase; daily 84's eyes phases 2). */
export const seerSealCount = (level: LevelDef): number =>
  (level.seer ?? []).reduce((n, def) => n + phaseSeals(def), 0);

/** The boss bar's pips (true = still standing). */
export const seerSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.seer;
  if (!g) return [];
  return (state.level.seer ?? []).flatMap((def, i) =>
    Array.from({ length: phaseSeals(def) }, (__, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= sealCount(g);
    })
  );
};

/** What the boss bar says: its state class and status line. */
export const seerBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.seer;
  const def = g ? seerPhase(state.level, g.phase) : null;
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'Her dials shatter')
      : say('vulnerable', 'The eclipse slides · go!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.mode === 'opening') return say('calm', 'She reads the hour…');
  // Daily 84: the rehearsal's two eyes.
  if (def.eyes) return eyesBar(g, def, say, secs);
  const need: string[] = [];
  if (g.ordinary < SEER_ORDINARY_SEALS) need.push('break a prophecy');
  if (g.breaks < SEER_BREAK_SEALS) {
    need.push(
      def.breakHit === 'snag-break'
        ? 'stall her target first'
        : def.breakHit === 'double-paradox'
          ? 'break both at one strike'
          : 'make her foresee herself'
    );
  }
  const list = need.join(' + ');
  if (g.window) {
    const dials =
      g.window.kind === 'break'
        ? 'crown dial'
        : [g.window.crown ? 'crown' : '', g.window.heart ? 'heart' : '']
            .filter(Boolean)
            .join(' + ');
    return say(
      'vulnerable',
      `Wrong! · ${dials} open ${secs(g.window.until - g.clock)}s`
    );
  }
  if (seerTethered(g)) {
    return say('windup', `Fate unread · ${secs(g.tetherUntil - g.clock)}s`);
  }
  const next = g.marks
    .filter((m) => m.target >= 0)
    .reduce((t, m) => Math.min(t, m.strikeAt), Infinity);
  if (Number.isFinite(next)) {
    return say('windup', `Foretold · ${secs(next - g.clock)}s · ${list}`);
  }
  if (seerCasting(g, def)) return say('windup', `Casting · ${list}`);
  return say('calm', list);
};

/** Daily 84: the boss bar in an eyes phase. */
const eyesBar = (
  g: SeerState,
  def: SeerPhaseDef,
  say: (kind: string, text: string) => { state: string; status: string },
  secs: (ticks: number) => string
): { state: string; status: string } => {
  if (g.window) {
    const dials = [g.window.crown ? 'crown' : '', g.window.heart ? 'heart' : '']
      .filter(Boolean)
      .join(' + ');
    return say(
      'vulnerable',
      `Double paradox! · ${dials} open ${secs(g.window.until - g.clock)}s`
    );
  }
  if (seerTethered(g)) {
    return say('windup', `Fate unread · ${secs(g.tetherUntil - g.clock)}s`);
  }
  const rule = 'break both prophecies, in two places';
  const eye = seerEyeCasting(g, def);
  if (eye) {
    const side = def.eyes?.eyes[0] === eye ? 'Left' : 'Right';
    return say('windup', `${side} eye reads echo ${eye.slot} · ${rule}`);
  }
  const next = g.marks
    .filter((m) => m.target >= 0)
    .reduce((t, m) => Math.min(t, m.strikeAt), Infinity);
  if (Number.isFinite(next)) {
    return say('windup', `Foretold · ${secs(next - g.clock)}s · ${rule}`);
  }
  return say('calm', 'Break both prophecies, in two places');
};

export type SeerWait = {
  until: 'act' | 'casting' | 'marked' | 'exposed' | 'crown' | 'heart';
};

/** Whether a `waitForSeer` waypoint is done. */
export const seerWaitDone = (sim: SimulationState, w: SeerWait): boolean => {
  const g = sim.seer;
  const def = g ? seerPhase(sim.level, g.phase) : null;
  if (!g || !def || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'act':
      return g.mode === 'act';
    case 'casting':
      return seerCasting(g, def);
    case 'marked':
      return g.marks.some((m) => m.target >= 0);
    case 'exposed':
      return g.window !== null;
    case 'crown':
      return seerDialOpen(g, 'crown');
    case 'heart':
      return seerDialOpen(g, 'heart');
  }
};
