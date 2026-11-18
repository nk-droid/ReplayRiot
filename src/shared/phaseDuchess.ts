import type { PhaseLayersPower } from './bosses';
import {
  snapChain,
  strainChain,
  type ChainState,
  type ShacklePoint,
} from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 126 · The Phase Duchess, the bride between moments.
 * Spec: plans/campaign/bosses/phase-duchess.md and stages/stage_126.md.
 * Introduces **phase layers**, **layer-matched hits**, the **torn state**
 * and the **bell ring-out**.
 *
 * - **Layers.** You are the now-layer; your echoes are the echo-layer.
 *   In the now-layer (solid, violet) only your arrows and hooks touch her
 *   and only her now-attacks (the veil orb) hurt, and only you. In the
 *   echo-layer (translucent, cyan) it's the reverse: echoes' arrows and
 *   hooks touch her, her wail and Last Dance take echoes. Arrows and hooks
 *   of the other layer pass through her (a shimmer). While she sweeps
 *   between marks she is in neither.
 * - **World-owned things exist in both layers:** a tied chain (or a bind)
 *   on her train ring pins her in her layer; at her next layer change she
 *   is **torn** instead: her solid self and her echo-self 24 px apart,
 *   both veil-pins exposed (the solid one to you, the ghost one to echoes),
 *   no attacks, until the chain breaks (90 ticks; 180 with Tempered
 *   Links). The torn strike (both pins within 30 ticks) is phase 1's Break.
 *   An untied hook is shaken off after 20 ticks.
 * - **Bell ring-out** (phase 2): the wedding bell rung (arrow, chain yank or
 *   a body) while her echo-layer self's centre is within 160 px of it
 *   calls her into the now-layer with her veil torn away: her pin is
 *   exposed to you for 120 ticks, armour or not; your hit is the Break.
 *   It also snaps a Last Dance thread.
 * - **Last Dance** (phase 2's echo attack): the nearest free echo is ringed
 *   for 45 ticks, then taken (hijack 'dance': its recording pauses) and
 *   carried round her at 70 px while she waltzes west, her pin open to
 *   echoes. A stagger, a ring-out or the waltz's end snaps the thread: the
 *   partner stalls where it is (mid-air too). Purified (the bell's pulse,
 *   a Resonance Arrow) it resumes its recording instead.
 * - **Both Worlds** (phase 3): a now-bride and an echo-bride mirrored
 *   across the centre. Their gaze opens both pins (a paired strike: 2
 *   seals). Their train rings belong to the past: only echoes hook
 *   either. Tie both at once (two echoes: one chain each, the rings are
 *   never within one chain's reach) and they snap together, torn, at the
 *   mirror point; a lone tie strains and breaks after the tether time.
 * - **Contact** is harmless: bodies pass through her.
 *
 * Doc rules kept that treat you and echoes differently (flagged in
 * DUCHESS_API.md): the layers themselves. A recording you make is you
 * (now-layer) while you record and an echo (echo-layer) when it replays:
 * its shots and hooks land on the other self, the orb stops hunting it and
 * the wail starts to. Every rule reads the phase clock, the tether set and
 * positions only.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;

export type DuchessLayer = 'now' | 'echo';
export type DuchessAct = 'veil' | 'waltz' | 'brides';

/** Shackle ids: her train ring (P1–P2), each bride's (P3). */
export const DUCHESS_RING = 'duchess-train';
export const BRIDE_RINGS = ['duchess-train-now', 'duchess-train-echo'] as const;

/** One phase of the fight (one segment of the chamber). */
export type DuchessPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  act: DuchessAct;
  /** P1–P2: where she re-forms in each layer (feet). */
  marks?: { now: Point; echo: Point };
  /** P3: the now-bride's path (feet x, outer then inner); the echo-bride mirrors it. */
  brides?: { floorY: number; outer: number; inner: number; mirrorX: number };
  cycleTicks: number;
  /** P2: the wedding bell that rings her out. */
  bell?: string;
  /** Platforms, posts and bells only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
};

export type DuchessSelf = { x: number; y: number; facing: -1 | 1 };

export type DuchessOrb = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
};

/** A wail in its telegraph: origin, aim and its target (-1: you, harmless). */
export type DuchessWail = {
  at: number;
  resolve: number;
  ox: number;
  oy: number;
  angle: number;
  target: number;
};

export type DuchessMode = 'opening' | 'act' | 'torn' | 'ringout';

export type DuchessState = {
  phase: number;
  /** Phase clock (ticks since the segment started). */
  clock: number;
  /** The act's clock: it stands still while she is torn or rung out. */
  act: number;
  mode: DuchessMode;
  modeAt: number;
  modeUntil: number;
  /** P1–P2: her body (feet). P3: unused (see `brides`). */
  self: DuchessSelf;
  /** P3: the now-bride and the echo-bride (feet). */
  brides: [DuchessSelf, DuchessSelf] | null;
  /** P3: clock each bride was tied (-1 free). */
  held: [number, number];
  /** A sweep in progress (drawn): from, to. */
  sweep: { from: Point; to: Point; at: number } | null;
  /** The waltz was cut short (a stagger, a ring-out). */
  waltzStopped: boolean;
  orbs: DuchessOrb[];
  /** An orb's wind-up: where it will fly (your centre at wind-up start). */
  orbAim: { at: number; x: number; y: number } | null;
  wail: DuchessWail | null;
  /** Last Dance's ringed echo (null: she'll dance alone). */
  dance: { target: number | null; at: number } | null;
  /** The echo she carries: its slot and the clock it was taken. */
  partner: { idx: number; at: number } | null;
  /** Each layer's pin is armoured (white) until this clock. */
  armour: { now: number; echo: number };
  reelUntil: number;
  hitAt: number;
  /** Half of a paired strike waiting for the other layer. */
  pending: { layer: DuchessLayer; at: number; owner: number } | null;
  /** Ordinary seals taken: one per layer (P3: both at the gaze strike). */
  sealNow: boolean;
  sealEcho: boolean;
  breaks: number;
  /** Ticks each untied hook has hung on a train ring, by chain id. */
  shake: Record<number, number>;
  /** Arrows that shimmered through her (one event each). */
  passed: number[];
  ringOutAt: number;
  strikeAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for her turn. */
export type DuchessContext = {
  endClone: (ghost: ActorState, fate: 'shot') => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Strain) => void;
  solidPlatforms: PlatformDef[];
};

/** Seals each phase: one pin hit per layer (2) and the Phase Break (2). */
export const DUCHESS_ORDINARY_SEALS = 2;
export const DUCHESS_BREAK_SEALS = 2;

// Cycle ticks (phases 1–2), from the boss doc §5.
const SWEEP_NOW = 0;
const REFORM_NOW = 36;
const ORB_WINDUP = 66;
const PIN_NOW: [number, number] = [106, 166];
const SWEEP_ECHO = 180;
const REFORM_ECHO = 216;
const ECHO_ATTACK = 246;
const PIN_ECHO: [number, number] = [296, 356];
const WALTZ_AT = 311;
const SWEEP_TICKS = 36;
const REFORM_TICKS = 30;
// Phase 3 (cycle 360): orb, wail, the gaze, the turnaround rings (±15).
const P3_ORB = 60;
const P3_WAIL = 240;
const GAZE: [number, number] = [150, 210];
const RING_HALF = 15;
/** The tether goes red for its last second. */
const RED_TICKS = 60;
/** A partner freed mid-dance can't loose an arrow this long. */
export const DIZZY_TICKS = 60;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's phase-layers power, if the Phase Duchess runs it. */
export const duchessPower = (level: LevelDef): PhaseLayersPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'phase-layers' && level.duchess?.length ? p : null;
};

export const duchessPhase = (
  level: LevelDef,
  phase: number
): DuchessPhaseDef | null => level.duchess?.[phase] ?? null;

export const isFinalDuchessPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.duchess?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms,
 * posts and bells (plus what belongs to no layer), and the phase's quiver.
 * Other chambers come back unchanged.
 */
export const duchessPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.duchess;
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
    ...(level.posts ? { posts: level.posts.filter(keep) } : {}),
    ...(level.bells ? { bells: level.bells.filter(keep) } : {}),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

const towardCentre = (x: number, centre: number): -1 | 1 =>
  x <= centre ? 1 : -1;

/** P3: where each bride stands at cycle tick c (now-bride, echo-bride). */
export const bridePositions = (
  def: DuchessPhaseDef,
  c: number
): [number, number] => {
  const b = def.brides!;
  const half = def.cycleTicks / 2;
  const t = c <= half ? c / half : (def.cycleTicks - c) / half;
  const now = b.outer + (b.inner - b.outer) * t;
  return [now, 2 * b.mirrorX - now];
};

export const createDuchessState = (
  level: LevelDef,
  segment: number
): DuchessState | null => {
  const def = duchessPhase(level, segment);
  const power = duchessPower(level);
  if (!def || !power) return null;
  const centre = (level.width ?? 960) / 2;
  const start = def.marks?.echo ?? {
    x: level.boss?.x ?? centre,
    y: level.boss?.y ?? 440,
  };
  let brides: [DuchessSelf, DuchessSelf] | null = null;
  if (def.act === 'brides' && def.brides) {
    const [a, b] = bridePositions(def, 0);
    const y = def.brides.floorY;
    brides = [
      { x: a, y, facing: towardCentre(a, def.brides.mirrorX) },
      { x: b, y, facing: towardCentre(b, def.brides.mirrorX) },
    ];
  }
  return {
    phase: segment,
    clock: 0,
    act: 0,
    mode: 'opening',
    modeAt: 0,
    modeUntil: power.openingTicks,
    self: { x: start.x, y: start.y, facing: towardCentre(start.x, centre) },
    brides,
    held: [-1, -1],
    sweep: null,
    waltzStopped: false,
    orbs: [],
    orbAim: null,
    wail: null,
    dance: null,
    partner: null,
    armour: { now: -1, echo: -1 },
    reelUntil: -1,
    hitAt: -1000,
    pending: null,
    sealNow: false,
    sealEcho: false,
    breaks: 0,
    shake: {},
    passed: [],
    ringOutAt: -1000,
    strikeAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── The schedule ──────────────────────────────────────────────────────────

/** Where the act is in its cycle, and which cycle. */
export const duchessCycle = (
  g: DuchessState,
  def: DuchessPhaseDef
): { c: number; k: number } => ({
  c: g.act % def.cycleTicks,
  k: Math.floor(g.act / def.cycleTicks),
});

const inWin = (c: number, w: [number, number]): boolean =>
  c >= w[0] && c < w[1];

/**
 * Her layer now (P1–P2): `sweep` while she crosses between marks (in
 * neither), `torn` while held between them. P3's brides are always one
 * each (`torn` once both are tied).
 */
export const duchessLayer = (
  g: DuchessState,
  def: DuchessPhaseDef
): DuchessLayer | 'sweep' | 'torn' => {
  if (g.mode === 'torn') return 'torn';
  if (g.mode === 'ringout') return 'now';
  if (g.mode === 'opening') return def.act === 'brides' ? 'torn' : 'echo';
  if (def.act === 'brides') return 'torn';
  const { c } = duchessCycle(g, def);
  if (c < REFORM_NOW) return 'sweep';
  if (c < SWEEP_ECHO) return 'now';
  if (c < REFORM_ECHO) return 'sweep';
  return 'echo';
};

/** P2: the waltz is on (her pin open to echoes, the partner carried). */
export const duchessWaltzing = (
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower
): boolean => {
  if (def.act !== 'waltz' || g.mode !== 'act' || g.waltzStopped) return false;
  const { c } = duchessCycle(g, def);
  return c >= WALTZ_AT && c < WALTZ_AT + power.dance.waltzTicks;
};

/** Whether a layer's veil-pin is exposed to that layer now. */
export const duchessPinOpen = (
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower,
  layer: DuchessLayer
): boolean => {
  if (g.broken || g.defeated) return false;
  if (g.mode === 'torn') return true;
  if (g.mode === 'ringout') return layer === 'now';
  if (g.mode !== 'act' || g.clock < g.armour[layer]) return false;
  const { c } = duchessCycle(g, def);
  if (def.act === 'brides') return inWin(c, GAZE);
  if (layer === 'now') return inWin(c, PIN_NOW);
  if (def.act === 'waltz') return duchessWaltzing(g, def, power);
  return inWin(c, PIN_ECHO);
};

/** A self arrows can meet: its feet, its layer, whether it's the ghost. */
export type DuchessFigure = DuchessSelf & {
  layer: DuchessLayer;
  ghost: boolean;
};

/** Her selves now (none while she sweeps). */
export const duchessFigures = (
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower
): DuchessFigure[] => {
  if (g.broken || (g.defeated && g.clock - g.defeatedAt > 1)) return [];
  if (def.act === 'brides') {
    if (g.mode === 'torn' && def.brides) {
      const y = def.brides.floorY;
      const x = def.brides.mirrorX;
      return [
        { x, y, facing: 1, layer: 'now', ghost: false },
        { x: x + power.ghostOffset, y, facing: -1, layer: 'echo', ghost: true },
      ];
    }
    const [a, b] = g.brides!;
    return [
      { ...a, layer: 'now', ghost: false },
      { ...b, layer: 'echo', ghost: false },
    ];
  }
  const layer = duchessLayer(g, def);
  if (layer === 'sweep') return [];
  if (layer === 'torn') {
    return [
      { ...g.self, layer: 'now', ghost: false },
      {
        ...g.self,
        x: g.self.x + g.self.facing * power.ghostOffset,
        layer: 'echo',
        ghost: true,
      },
    ];
  }
  return [{ ...g.self, layer, ghost: false }];
};

/** Her train ring for a self (behind her, just above the floor). */
const ringPoint = (s: DuchessSelf, power: PhaseLayersPower): Point => ({
  x: s.x - s.facing * power.ring.behind,
  y: s.y - power.ring.up,
});

/** Which rings are offered now: P1 re-forms; P3 ±15 around turnarounds. */
const ringsOffered = (
  g: DuchessState,
  def: DuchessPhaseDef
): { now: boolean; echo: boolean } => {
  if (g.mode !== 'act' || g.broken || g.defeated) {
    return { now: false, echo: false };
  }
  const { c } = duchessCycle(g, def);
  if (def.act === 'brides') {
    const half = def.cycleTicks / 2;
    const near =
      c >= def.cycleTicks - RING_HALF ||
      c < RING_HALF ||
      (c >= half - RING_HALF && c < half + RING_HALF);
    return { now: near && g.held[0] < 0, echo: near && g.held[1] < 0 };
  }
  // In the Waltz she keeps her train gathered up (no ring).
  if (def.act === 'waltz') return { now: false, echo: false };
  return {
    now: inWin(c, [REFORM_NOW, REFORM_NOW + REFORM_TICKS]),
    echo: inWin(c, [REFORM_ECHO, REFORM_ECHO + REFORM_TICKS]),
  };
};

// ── Bodies ────────────────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number };

const actorCentre = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H / 2,
});

const feet = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + ACTOR_H,
});

/** A stalled echo or a statue is world stone. */
const stone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

/** An echo her echo-layer attacks can take: alive, not stone, not carried. */
const takeable = (a: ActorState): boolean => a.alive && !stone(a) && !a.hijack;

/** The nearest echo to a point (feet to feet; ties: the older slot). */
const nearestEcho = (
  state: SimulationState,
  at: Point,
  ok: (a: ActorState) => boolean
): number | null => {
  let best: number | null = null;
  let bestD = Infinity;
  state.ghosts.forEach((gh, i) => {
    if (!ok(gh)) return;
    const f = feet(gh);
    const d = Math.sqrt((f.x - at.x) ** 2 + (f.y - at.y) ** 2);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

const boxHas = (b: Box, x: number, y: number): boolean =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

export const duchessBodyBox = (
  s: DuchessSelf,
  power: PhaseLayersPower
): Box => ({
  x: s.x - power.body.w / 2,
  y: s.y - power.body.h,
  w: power.body.w,
  h: power.body.h,
});

export const duchessPin = (s: DuchessSelf, power: PhaseLayersPower): Point => ({
  x: s.x,
  y: s.y - power.pin.up,
});

/** Stone (not ledges) between two points (sampled every 4 px). */
const stoneBetween = (
  solid: readonly PlatformDef[],
  a: Point,
  b: Point
): boolean => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(d / 4));
  for (let k = 1; k < n; k += 1) {
    const x = a.x + ((b.x - a.x) * k) / n;
    const y = a.y + ((b.y - a.y) * k) / n;
    for (const p of solid) {
      if (p.style === 'ledge') continue;
      if (x > p.x && x < p.x + p.width && y > p.y && y < p.y + p.height) {
        return true;
      }
    }
  }
  return false;
};

// ── Chains on her train ───────────────────────────────────────────────────

/** Chains hooked or tied to a ring (a bind with an end there counts). */
const ringChains = (state: SimulationState, id: string): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      ((c.target?.kind === 'shackle' && c.target.id === id) ||
        (c.bind?.b.kind === 'shackle' && c.bind.b.id === id))
  );

/** World-owned chains holding a ring: tied ones and binds. */
const tethers = (state: SimulationState, id: string): ChainState[] =>
  ringChains(state, id).filter((c) => c.phase === 'tied');

const tetherTicks = (state: SimulationState, power: PhaseLayersPower): number =>
  power.tetherTicks * (state.level.chain?.tempered ? 2 : 1);

/** Untied hooks on a ring let go (she moved: the chain zips). */
const releaseRing = (state: SimulationState, id: string): void => {
  for (const c of ringChains(state, id)) {
    if (c.phase === 'attached') snapChain(state, c, 'tension');
  }
};

const snapTethers = (state: SimulationState, id: string): void => {
  for (const c of tethers(state, id)) snapChain(state, c, 'tension');
};

/** Untied hooks on her rings are shaken off after `shakeTicks`. */
const stepShake = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower
): void => {
  const seen: Record<number, number> = {};
  for (const id of [DUCHESS_RING, ...BRIDE_RINGS]) {
    for (const c of ringChains(state, id)) {
      if (c.phase !== 'attached') continue;
      // A bind's second hook is on its way: it isn't dangling.
      if ((state.chain?.chains ?? []).some((o) => o.bindFor === c.id)) {
        seen[c.id] = g.shake[c.id] ?? 0;
        continue;
      }
      const n = (g.shake[c.id] ?? 0) + 1;
      seen[c.id] = n;
      if (n > power.shakeTicks) {
        state.events.push(`duchess-shook:${c.owner}`);
        snapChain(state, c, 'tension');
      }
    }
  }
  g.shake = seen;
};

// ── Seals ─────────────────────────────────────────────────────────────────

const phaseDone = (g: DuchessState): boolean =>
  g.sealNow && g.sealEcho && g.breaks >= DUCHESS_BREAK_SEALS;

const sealCount = (g: DuchessState): number =>
  Number(g.sealNow) + Number(g.sealEcho) + g.breaks;

const phaseBreak = (state: SimulationState, g: DuchessState): void => {
  state.shackles = [];
  g.orbs = [];
  g.orbAim = null;
  g.wail = null;
  g.dance = null;
  if (!isFinalDuchessPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  state.events.push('duchess-defeated');
};

const takeBreak = (
  state: SimulationState,
  g: DuchessState,
  kind: string,
  who: string
): boolean => {
  if (g.breaks >= DUCHESS_BREAK_SEALS) {
    state.events.push(`duchess-strike:${kind}:none:${who}`);
    return false;
  }
  for (let n = 0; n < DUCHESS_BREAK_SEALS; n += 1) {
    g.breaks += 1;
    state.events.push(`duchess-seal:break:${kind}:${who}:${sealCount(g)}`);
  }
  state.events.push(`duchess-strike:${kind}:break:${who}`);
  return true;
};

// ── The Last Dance partner ────────────────────────────────────────────────

/** The thread snaps: the partner stalls where it is (mid-air too). */
const dropPartner = (
  state: SimulationState,
  g: DuchessState,
  ctx: DuchessContext
): void => {
  const p = g.partner;
  g.partner = null;
  if (!p) return;
  const gh = state.ghosts[p.idx];
  if (!gh?.alive || gh.hijack !== 'dance') return;
  delete gh.hijack;
  state.events.push(`duchess-thread-snap:${p.idx}`);
  ctx.fracture(p.idx, 'stall');
};

/** The partner rides her orbit; purified, it is free again. */
const carryPartner = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower
): void => {
  const p = g.partner;
  if (!p) return;
  const gh = state.ghosts[p.idx];
  if (!gh?.alive || gh.hijack !== 'dance') {
    // Freed mid-dance (a Resonance Arrow, the bell's pulse): it resumes
    // its recording, dizzy: no arrow for a second (else her own partner
    // could shoot her pin and one echo would do two echoes' work).
    g.partner = null;
    if (gh?.alive && gh.bow) {
      gh.bow.cooldown = Math.max(gh.bow.cooldown, DIZZY_TICKS);
    }
    state.events.push(`duchess-partner-free:${p.idx}`);
    return;
  }
  const t = (g.clock - p.at) / power.dance.orbitTicks;
  const a = Math.PI + 2 * Math.PI * t;
  const cx = g.self.x + power.dance.orbitR * Math.cos(a);
  const cy = g.self.y - power.body.h / 2 - power.dance.orbitR * Math.sin(a);
  gh.x = cx - ACTOR_W / 2;
  gh.y = Math.min(cy - ACTOR_H / 2, g.self.y - ACTOR_H);
  gh.prevX = gh.x;
  gh.vx = 0;
  gh.vy = 0;
  gh.onGround = false;
  gh.rideIdx = -1;
};

// ── Attacks ───────────────────────────────────────────────────────────────

/** Her hand (the orb leaves from it). */
const handOf = (s: DuchessSelf, power: PhaseLayersPower): Point => ({
  x: s.x + s.facing * 30,
  y: s.y - power.body.h / 2,
});

/** Her face (the wail's apex). */
const faceOf = (s: DuchessSelf, power: PhaseLayersPower): Point => ({
  x: s.x + s.facing * 10,
  y: s.y - power.pin.up + 10,
});

const startOrb = (state: SimulationState, g: DuchessState): void => {
  const p = state.player;
  if (!p.alive) {
    g.orbAim = null;
    return;
  }
  const c = actorCentre(p);
  g.orbAim = { at: g.clock, x: c.x, y: c.y };
  state.events.push(`duchess-orb-aim:${Math.round(c.x)}:${Math.round(c.y)}`);
};

const throwOrb = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower,
  from: DuchessSelf
): void => {
  const aim = g.orbAim;
  g.orbAim = null;
  if (!aim) return;
  const h = handOf(from, power);
  const d = Math.hypot(aim.x - h.x, aim.y - h.y) || 1;
  g.orbs.push({
    x: h.x,
    y: h.y,
    vx: ((aim.x - h.x) / d) * power.orb.speed,
    vy: ((aim.y - h.y) / d) * power.orb.speed,
    travelled: 0,
  });
  state.events.push('duchess-orb');
};

/** Veil orbs fly: stone stops them; they pass echoes; they kill you. */
const stepOrbs = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower,
  ctx: DuchessContext
): void => {
  const r = power.orb.radius;
  const W = state.level.width ?? 960;
  const H = state.level.height ?? 540;
  const kept: DuchessOrb[] = [];
  for (const o of g.orbs) {
    let live = true;
    for (let s = 0; s < 3 && live; s += 1) {
      o.x += o.vx / 3;
      o.y += o.vy / 3;
      o.travelled += power.orb.speed / 3;
      if (o.x < 0 || o.x > W || o.y < 0 || o.y > H) live = false;
      if (o.travelled > power.orb.range) live = false;
      for (const p of ctx.solidPlatforms) {
        if (p.style === 'ledge') continue;
        if (
          o.x > p.x &&
          o.x < p.x + p.width &&
          o.y > p.y &&
          o.y < p.y + p.height
        ) {
          live = false;
          state.events.push(
            `duchess-orb-burst:${Math.round(o.x)}:${Math.round(o.y)}`
          );
          break;
        }
      }
      if (!live) break;
      const pl = state.player;
      if (pl.alive) {
        const nx = Math.max(pl.x, Math.min(o.x, pl.x + ACTOR_W));
        const ny = Math.max(pl.y, Math.min(o.y, pl.y + ACTOR_H));
        if ((o.x - nx) ** 2 + (o.y - ny) ** 2 <= r * r) {
          state.events.push('duchess-orb-hit:-1');
          ctx.failRun('duchess', 'Struck by a veil orb');
          return;
        }
      }
    }
    if (live) kept.push(o);
  }
  g.orbs = kept;
};

const startWail = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower,
  from: DuchessSelf
): void => {
  const face = faceOf(from, power);
  const target = nearestEcho(state, { x: from.x, y: from.y }, takeable);
  // With no echo to take, the cone shows where it would take you as one.
  const body = target === null ? state.player : state.ghosts[target]!;
  if (target === null && !state.player.alive) {
    g.wail = null;
    return;
  }
  const c = actorCentre(body);
  g.wail = {
    at: g.clock,
    resolve: g.clock + power.wail.telegraph,
    ox: face.x,
    oy: face.y,
    angle: Math.atan2(c.y - face.y, c.x - face.x),
    target: target ?? -1,
  };
  state.events.push(`duchess-wail-aim:${target ?? -1}`);
};

/** Whether a point is inside a wail's cone (range, angle, no stone). */
export const inWailCone = (
  w: DuchessWail,
  power: PhaseLayersPower,
  solid: readonly PlatformDef[],
  p: Point
): boolean => {
  const dx = p.x - w.ox;
  const dy = p.y - w.oy;
  if (Math.hypot(dx, dy) > power.wail.range) return false;
  let da = Math.atan2(dy, dx) - w.angle;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  if (Math.abs(da) > (power.wail.halfAngle * Math.PI) / 180) return false;
  return !stoneBetween(solid, { x: w.ox, y: w.oy }, p);
};

const resolveWail = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower,
  ctx: DuchessContext
): void => {
  const w = g.wail;
  g.wail = null;
  if (!w) return;
  state.events.push('duchess-wail');
  state.ghosts.forEach((gh, i) => {
    if (!takeable(gh)) return;
    if (!inWailCone(w, power, ctx.solidPlatforms, actorCentre(gh))) return;
    ctx.endClone(gh, 'shot');
    if (!gh.alive) state.events.push(`clone-shot:${i}:wail`);
  });
  // You are the present: it can't touch you. It shows you where it would
  // have taken you as an echo.
  const p = state.player;
  if (p.alive && inWailCone(w, power, ctx.solidPlatforms, actorCentre(p))) {
    state.events.push('duchess-wail-preview:-1');
  }
};

// ── Her turn ──────────────────────────────────────────────────────────────

const markFor = (def: DuchessPhaseDef, layer: DuchessLayer): Point =>
  layer === 'now' ? def.marks!.now : def.marks!.echo;

const beginSweep = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  to: DuchessLayer
): void => {
  releaseRing(state, DUCHESS_RING);
  // A ring-out or the waltz's end let go of her partner already.
  g.sweep = {
    from: { x: g.self.x, y: g.self.y },
    to: markFor(def, to),
    at: g.clock,
  };
  g.wail = null;
  g.dance = null;
  state.events.push(`duchess-sweep:${to}`);
};

const endSweep = (
  state: SimulationState,
  g: DuchessState,
  level: LevelDef
): void => {
  const sw = g.sweep;
  g.sweep = null;
  if (!sw) return;
  g.self.x = sw.to.x;
  g.self.y = sw.to.y;
  g.self.facing = towardCentre(sw.to.x, (level.width ?? 960) / 2);
  g.waltzStopped = false;
  state.events.push('duchess-reform');
};

/** P1–P2: the cycle's events at tick c. */
const stepVeil = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower,
  ctx: DuchessContext
): void => {
  const { c } = duchessCycle(g, def);
  // Tied before a layer change: she tears instead of sweeping.
  if ((c === SWEEP_NOW || c === SWEEP_ECHO) && def.act === 'veil') {
    if (tethers(state, DUCHESS_RING).length > 0) {
      tear(state, g, power);
      return;
    }
  }
  if (c === SWEEP_NOW) {
    dropPartner(state, g, ctx);
    beginSweep(state, g, def, 'now');
  }
  if (c === SWEEP_ECHO) beginSweep(state, g, def, 'echo');
  if (c === SWEEP_NOW + SWEEP_TICKS || c === SWEEP_ECHO + SWEEP_TICKS) {
    endSweep(state, g, state.level);
  }
  if (c === ORB_WINDUP) startOrb(state, g);
  if (c === ORB_WINDUP + power.orb.windup) throwOrb(state, g, power, g.self);
  if (c === ECHO_ATTACK) {
    if (def.act === 'veil') startWail(state, g, power, g.self);
    else {
      const target = nearestEcho(state, g.self, (a) =>
        Boolean(a.alive && a.strain === 'none' && !a.hijack)
      );
      g.dance = { target, at: g.clock };
      state.events.push(`duchess-dance-mark:${target ?? -1}`);
    }
  }
  if (c === ECHO_ATTACK + power.wail.telegraph && g.wail) {
    resolveWail(state, g, power, ctx);
  }
  if (def.act === 'waltz') {
    if (c === ECHO_ATTACK + power.dance.telegraph && g.dance) {
      const t = g.dance.target;
      const gh = t === null ? null : state.ghosts[t];
      if (gh && gh.alive && gh.strain === 'none' && !gh.hijack) {
        gh.hijack = 'dance';
        g.partner = { idx: t!, at: g.clock };
        state.events.push(`clone-hijacked:${t}:dance`);
      } else {
        state.events.push('duchess-dance-alone');
      }
    }
    if (duchessWaltzing(g, def, power)) {
      g.self.facing = -1;
      g.self.x -= power.dance.pxPerTick;
    }
    if (c === WALTZ_AT + power.dance.waltzTicks) {
      g.dance = null;
      dropPartner(state, g, ctx);
    }
  }
};

/** A tether held her at a layer change: torn until the chain breaks. */
const tear = (
  state: SimulationState,
  g: DuchessState,
  power: PhaseLayersPower
): void => {
  g.mode = 'torn';
  g.modeAt = g.clock;
  g.modeUntil = g.clock + tetherTicks(state, power);
  g.wail = null;
  g.orbAim = null;
  g.dance = null;
  g.pending = null;
  state.events.push(`duchess-torn:${Math.round(g.self.x)}`);
};

/** The torn state (P1, P3): red for its last second, then the chain snaps. */
const stepTorn = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef
): void => {
  const ids = def.act === 'brides' ? [...BRIDE_RINGS] : [DUCHESS_RING];
  const held = ids.flatMap((id) => tethers(state, id));
  const gone =
    def.act === 'brides'
      ? ids.some((id) => tethers(state, id).length === 0)
      : held.length === 0;
  if (g.clock >= g.modeUntil || gone) {
    endTorn(state, g, def, 'snap');
    return;
  }
  if (g.modeUntil - g.clock <= RED_TICKS) for (const c of held) strainChain(c);
};

const endTorn = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  why: 'snap' | 'struck'
): void => {
  const ids = def.act === 'brides' ? [...BRIDE_RINGS] : [DUCHESS_RING];
  for (const id of ids) snapTethers(state, id);
  g.mode = 'act';
  g.modeAt = g.clock;
  g.held = [-1, -1];
  g.pending = null;
  state.events.push(`duchess-mend:${why}`);
  if (def.act === 'brides') placeBrides(g, def);
};

/** P3: each free bride stands where the mirror puts her. */
const placeBrides = (g: DuchessState, def: DuchessPhaseDef): void => {
  if (!g.brides || !def.brides) return;
  const { c } = duchessCycle(g, def);
  const xs = bridePositions(def, c);
  g.brides.forEach((b, j) => {
    if (g.held[j]! >= 0) return;
    b.x = xs[j]!;
    b.y = def.brides!.floorY;
    b.facing = towardCentre(b.x, def.brides!.mirrorX);
  });
};

/** P3: the brides mirror, attack, and are tied. */
const stepBrides = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower,
  ctx: DuchessContext
): void => {
  const { c } = duchessCycle(g, def);
  const limit = tetherTicks(state, power);
  // A tie holds a bride where she stands; a lone tie strains, then breaks.
  BRIDE_RINGS.forEach((id, j) => {
    const tied = tethers(state, id);
    if (g.held[j]! < 0 && tied.length > 0) {
      g.held[j] = g.clock;
      state.events.push(`duchess-bride-held:${j}`);
    } else if (g.held[j]! >= 0 && tied.length === 0) {
      g.held[j] = -1;
    }
    if (g.held[j]! >= 0) {
      const left = g.held[j]! + limit - g.clock;
      if (left <= RED_TICKS) for (const ch of tied) strainChain(ch);
      if (left <= 0) {
        snapTethers(state, id);
        g.held[j] = -1;
        state.events.push(`duchess-bride-free:${j}`);
      }
    }
  });
  if (g.held[0]! >= 0 && g.held[1]! >= 0) {
    collide(state, g, def, power);
    return;
  }
  placeBrides(g, def);
  const [nowBride, echoBride] = g.brides!;
  if (g.held[0]! < 0) {
    if (c === P3_ORB) startOrb(state, g);
    if (c === P3_ORB + power.orb.windup) throwOrb(state, g, power, nowBride);
  }
  if (g.held[1]! < 0) {
    if (c === P3_WAIL) startWail(state, g, power, echoBride);
    if (c === P3_WAIL + power.wail.telegraph && g.wail) {
      resolveWail(state, g, power, ctx);
    }
  } else {
    g.wail = null;
  }
};

/** Both brides held: unable to mirror, they snap together, torn. */
const collide = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower
): void => {
  const b = def.brides!;
  g.mode = 'torn';
  g.modeAt = g.clock;
  g.modeUntil = g.clock + power.tornTicks;
  g.wail = null;
  g.orbAim = null;
  g.pending = null;
  g.brides = [
    { x: b.mirrorX, y: b.floorY, facing: 1 },
    { x: b.mirrorX + power.ghostOffset, y: b.floorY, facing: -1 },
  ];
  // The chains pay out to the mirror point (no strain until the end).
  publish(state, g, def, power);
  for (const id of BRIDE_RINGS) {
    const s = (state.shackles ?? []).find((x) => x.id === id);
    for (const ch of tethers(state, id)) {
      if (!s || !ch.tie) continue;
      const d = Math.hypot(s.x - ch.tie.x, s.y - ch.tie.y);
      ch.length = Math.max(ch.length, Math.ceil(d) + 1);
    }
  }
  state.events.push(`duchess-collide:${b.mirrorX}`);
};

/** Her train ring(s) as shackle points, offered by layer. */
const publish = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower
): void => {
  const offered = ringsOffered(g, def);
  if (def.act === 'brides') {
    const selves: DuchessSelf[] =
      g.mode === 'torn' ? duchessFigures(g, def, power) : (g.brides ?? []);
    // Both Worlds: her trains belong to the past. Only echoes hook either
    // bride's ring, so two echoes must hold her two selves at once.
    state.shackles = BRIDE_RINGS.map((id, j): ShacklePoint => {
      const s = selves[j]!;
      return {
        id,
        ...ringPoint(s, power),
        hookable: offered[j === 0 ? 'now' : 'echo'],
        layer: 'echo',
      };
    });
    return;
  }
  const layer = duchessLayer(g, def);
  state.shackles = [
    {
      id: DUCHESS_RING,
      ...ringPoint(g.self, power),
      hookable:
        (layer === 'now' && offered.now) || (layer === 'echo' && offered.echo),
      ...(layer === 'now' || layer === 'echo' ? { layer } : {}),
    },
  ];
};

/** P2: the wedding bell rung near her echo-layer self rings her out. */
const stepRingOut = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower,
  ctx: DuchessContext
): void => {
  if (!def.bell || g.mode !== 'act') return;
  const rung = state.bells?.rung[def.bell];
  if (!rung || rung.tick !== state.tick) return;
  if (duchessLayer(g, def) !== 'echo') return;
  const bell = (state.level.bells ?? []).find((b) => b.id === def.bell);
  if (!bell) return;
  const d = Math.hypot(g.self.x - bell.x, g.self.y - power.body.h / 2 - bell.y);
  if (d > power.ringOut.radius) {
    state.events.push(`duchess-ring-far:${Math.round(d)}`);
    return;
  }
  g.mode = 'ringout';
  g.modeAt = g.clock;
  g.modeUntil = g.clock + power.ringOut.ticks;
  g.ringOutAt = g.clock;
  g.waltzStopped = true;
  g.dance = null;
  g.wail = null;
  g.self.facing = towardCentre(g.self.x, (state.level.width ?? 960) / 2);
  state.events.push(`duchess-ringout:${Math.round(g.self.x)}`);
  dropPartner(state, g, ctx);
};

/** Back to the act after a ring-out: the next cycle (a sweep) starts. */
const endRingOut = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef
): void => {
  g.mode = 'act';
  g.modeAt = g.clock;
  g.act = Math.ceil((g.act + 1) / def.cycleTicks) * def.cycleTicks;
  state.events.push('duchess-veil-mend');
};

/**
 * The Phase Duchess's turn, after every body, chain, bell and arrow moved
 * this tick: orbs fly, hooks are shaken off, her partner is carried, a
 * bell ring calls her out, the torn state holds or mends, and her act
 * (sweeps, orbs, wails, Last Dance, the brides) runs on its clock.
 */
export const stepDuchess = (
  state: SimulationState,
  ctx: DuchessContext
): void => {
  const g = state.duchess;
  const power = duchessPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = duchessPhase(state.level, g.phase);
  if (!def) return;
  if (g.broken || g.defeated) {
    state.shackles = [];
    g.orbs = [];
    g.clock += 1;
    return;
  }
  stepOrbs(state, g, power, ctx);
  if (state.status !== 'running') return;
  stepShake(state, g, power);
  if (g.mode === 'opening' && g.clock >= g.modeUntil) {
    g.mode = 'act';
    g.modeAt = g.clock;
    state.events.push('duchess-act');
  }
  stepRingOut(state, g, def, power, ctx);
  if (g.mode === 'torn') stepTorn(state, g, def);
  if (g.mode === 'ringout' && g.clock >= g.modeUntil) {
    endRingOut(state, g, def);
  }
  if (g.mode === 'act') {
    if (def.act === 'brides') stepBrides(state, g, def, power, ctx);
    else stepVeil(state, g, def, power, ctx);
    if (state.status !== 'running') return;
  }
  // A stagger cut the waltz short: the thread snaps.
  if (g.partner && g.waltzStopped) dropPartner(state, g, ctx);
  carryPartner(state, g, power);
  if (g.pending && g.clock - g.pending.at > power.strikeWindow) {
    g.pending = null;
  }
  if (g.passed.length > 16) g.passed = g.passed.slice(-16);
  publish(state, g, def, power);
  if (g.mode === 'act') g.act += 1;
  g.clock += 1;
};

// ── Arrows ────────────────────────────────────────────────────────────────

/** Distance from (cx, cy) to the arrow's path ahead of (x, y). */
const aheadMiss = (
  x: number,
  y: number,
  vx: number,
  vy: number,
  cx: number,
  cy: number
): number => {
  const v = Math.sqrt(vx * vx + vy * vy) || 1;
  const ux = vx / v;
  const uy = vy / v;
  const t = Math.max(0, (cx - x) * ux + (cy - y) * uy);
  return Math.sqrt((x + ux * t - cx) ** 2 + (y + uy * t - cy) ** 2);
};

/** The layer an arrow (or hook) belongs to: yours is now, an echo's echo. */
export const ownerLayer = (owner: number): DuchessLayer =>
  owner < 0 ? 'now' : 'echo';

/**
 * An arrow in one of the shot's sub-steps. Her pins and bodies take only
 * arrows of their own layer (a Stun or Heavy Arrow on an exposed pin is a
 * hit; weak point first through her body); arrows of the other layer pass
 * through with a shimmer. True when she stopped it.
 */
export const duchessShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.duchess;
  const power = state.level ? duchessPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = duchessPhase(state.level, g.phase);
  if (!def) return false;
  const mine = ownerLayer(shot.owner);
  const snap = (why: string): boolean => {
    state.events.push(`duchess-snap:${why}:${shot.owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const pass = (): false => {
    if (!g.passed.includes(shot.id)) {
      g.passed.push(shot.id);
      state.events.push(`duchess-pass:${shot.owner}`);
    }
    return false;
  };
  const figures = duchessFigures(g, def, power);
  const r = power.pin.radius;
  let crossed = false;
  for (const f of figures) {
    const pin = duchessPin(f, power);
    if ((x - pin.x) ** 2 + (y - pin.y) ** 2 > r * r) continue;
    if (f.layer !== mine) {
      // It would have landed in the other layer: shown, so a recording
      // knows what its replay will do.
      if (!crossed && duchessPinOpen(g, def, power, f.layer)) {
        if (!g.passed.includes(-shot.id - 1)) {
          g.passed.push(-shot.id - 1);
          state.events.push(`duchess-would-hit:${f.layer}:${shot.owner}`);
        }
      }
      crossed = true;
      continue;
    }
    if (!duchessPinOpen(g, def, power, f.layer)) {
      return snap(g.clock < g.armour[f.layer] ? 'armour' : 'veil');
    }
    if (shot.kind !== 'stun' && shot.kind !== 'heavy') return snap('kind');
    pinHit(state, g, def, power, f, shot.owner);
    return true;
  }
  for (const f of figures) {
    if (!boxHas(duchessBodyBox(f, power), x, y)) continue;
    if (f.layer !== mine) {
      crossed = true;
      continue;
    }
    // Weak point first: flying on into an exposed pin, it passes the body
    // (seen from her: she may be waltzing toward it).
    const drift = duchessWaltzing(g, def, power)
      ? -power.dance.pxPerTick * 60
      : 0;
    const open = figures.some(
      (o) =>
        o.layer === mine &&
        duchessPinOpen(g, def, power, o.layer) &&
        aheadMiss(
          x,
          y,
          shot.vx - drift,
          shot.vy,
          duchessPin(o, power).x,
          duchessPin(o, power).y
        ) <= r
    );
    if (open) return false;
    return snap('body');
  }
  return crossed ? pass() : false;
};

/** A pin hit: a stagger and its seal, half a paired strike, or the Break. */
const pinHit = (
  state: SimulationState,
  g: DuchessState,
  def: DuchessPhaseDef,
  power: PhaseLayersPower,
  f: DuchessFigure,
  owner: number
): void => {
  const layer = f.layer;
  g.hitAt = g.clock;
  state.events.push(`duchess-pin:${layer}${f.ghost ? ':ghost' : ''}:${owner}`);
  if (g.mode === 'ringout') {
    // Her veil torn away by the bell: your hit is the Break.
    takeBreak(state, g, 'ring-out', String(owner));
    g.mode = 'act';
    g.modeAt = g.clock;
    g.act = Math.ceil((g.act + 1) / def.cycleTicks) * def.cycleTicks;
    g.reelUntil = g.clock + power.reelTicks;
    if (phaseDone(g)) phaseBreak(state, g);
    return;
  }
  if (g.mode === 'torn' || def.act === 'brides') {
    const p = g.pending;
    if (!p || p.layer === layer || g.clock - p.at > power.strikeWindow) {
      g.pending = { layer, at: g.clock, owner };
      state.events.push(`duchess-half:${layer}:${owner}`);
      return;
    }
    g.pending = null;
    g.strikeAt = g.clock;
    g.reelUntil = g.clock + power.reelTicks;
    const who = `${p.owner}+${owner}`;
    if (g.mode === 'torn') {
      // The torn strike: phase 1's and phase 3's Break.
      takeBreak(state, g, 'torn', who);
      endTorn(state, g, def, 'struck');
    } else if (!g.sealNow || !g.sealEcho) {
      // P3's gaze strike: both ordinary seals.
      g.sealNow = true;
      g.sealEcho = true;
      g.armour = {
        now: g.clock + power.armourTicks,
        echo: g.clock + power.armourTicks,
      };
      state.events.push(
        `duchess-seal:ordinary:gaze:${who}:${sealCount(g) - 1}`
      );
      state.events.push(`duchess-seal:ordinary:gaze:${who}:${sealCount(g)}`);
      state.events.push(`duchess-strike:gaze:ordinary:${who}`);
    } else {
      state.events.push(`duchess-strike:gaze:none:${who}`);
    }
    if (phaseDone(g)) phaseBreak(state, g);
    return;
  }
  // P1–P2: a stagger. The veil drops, the waltz ends, the layer is armoured.
  g.armour[layer] = g.clock + power.armourTicks;
  g.reelUntil = g.clock + power.reelTicks;
  g.orbAim = null;
  if (def.act === 'waltz' && layer === 'echo') {
    g.waltzStopped = true;
    g.dance = null;
    state.events.push('duchess-waltz-stop');
  }
  const taken = layer === 'now' ? g.sealNow : g.sealEcho;
  if (!taken) {
    if (layer === 'now') g.sealNow = true;
    else g.sealEcho = true;
    state.events.push(
      `duchess-seal:ordinary:${layer}:${owner}:${sealCount(g)}`
    );
  } else {
    state.events.push(`duchess-stagger:${layer}:${owner}`);
  }
  if (phaseDone(g)) phaseBreak(state, g);
};

/** The exit opens once she is defeated (last phase). */
export const duchessExitOpen = (g: DuchessState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type DuchessWait = {
  until:
    | 'act'
    | 'now'
    | 'echo'
    | 'pin-now'
    | 'pin-echo'
    | 'hookable-now'
    | 'hookable-echo'
    | 'torn'
    | 'ringout'
    | 'waltz'
    | 'partner';
};

/** Whether a `waitForDuchess` waypoint is done. */
export const duchessWaitDone = (
  sim: SimulationState,
  w: DuchessWait
): boolean => {
  const g = sim.duchess;
  const def = g ? duchessPhase(sim.level, g.phase) : null;
  const power = duchessPower(sim.level);
  if (!g || !def || !power || g.broken || g.defeated) return true;
  const offered = ringsOffered(g, def);
  switch (w.until) {
    case 'act':
      return g.mode === 'act';
    case 'now':
    case 'echo':
      return duchessLayer(g, def) === w.until;
    case 'pin-now':
      return duchessPinOpen(g, def, power, 'now');
    case 'pin-echo':
      return duchessPinOpen(g, def, power, 'echo');
    case 'hookable-now':
      return (
        offered.now && (def.act === 'brides' || duchessLayer(g, def) === 'now')
      );
    case 'hookable-echo':
      return (
        offered.echo &&
        (def.act === 'brides' || duchessLayer(g, def) === 'echo')
      );
    case 'torn':
      return g.mode === 'torn';
    case 'ringout':
      return g.mode === 'ringout';
    case 'waltz':
      return duchessWaltzing(g, def, power);
    case 'partner':
      return g.partner !== null;
  }
};

// ── The boss bar ──────────────────────────────────────────────────────────

/** Seals across the whole fight (4 a phase). */
export const duchessSealCount = (level: LevelDef): number =>
  (level.duchess?.length ?? 0) * (DUCHESS_ORDINARY_SEALS + DUCHESS_BREAK_SEALS);

/** The boss bar's pips (true = still standing). */
export const duchessSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.duchess;
  if (!g) return [];
  const per = DUCHESS_ORDINARY_SEALS + DUCHESS_BREAK_SEALS;
  return (state.level.duchess ?? []).flatMap((_, i) =>
    Array.from({ length: per }, (__, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= sealCount(g);
    })
  );
};

/** The HUD layer chip: whose turn it is. */
export const duchessChip = (
  state: SimulationState
): 'now' | 'echo' | 'torn' | 'sweep' | 'both' | null => {
  const g = state.duchess;
  const def = g ? duchessPhase(state.level, g.phase) : null;
  if (!g || !def || g.broken || g.defeated) return null;
  if (def.act === 'brides') return g.mode === 'torn' ? 'torn' : 'both';
  return duchessLayer(g, def);
};

/** What the boss bar says: its state class and status line. */
export const duchessBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.duchess;
  const def = g ? duchessPhase(state.level, g.phase) : null;
  const power = duchessPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const secs = (ticks: number): string => (Math.max(0, ticks) / 60).toFixed(1);
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The veil falls')
      : say('vulnerable', 'One bride at last · to the vestry!');
  }
  if (state.status === 'escaped') return say('defeated', 'Phase broken');
  if (g.mode === 'opening') return say('calm', 'The moonblooms open…');
  if (g.mode === 'torn') {
    return say(
      'vulnerable',
      `Torn · ${secs(g.modeUntil - g.clock)}s · you: the solid pin; an echo: the ghost pin`
    );
  }
  if (g.mode === 'ringout') {
    return say(
      'vulnerable',
      `Rung out · veil torn · ${secs(g.modeUntil - g.clock)}s · your shot`
    );
  }
  if (g.pending) return say('windup', 'One pin hit · the other layer, quick!');
  const need: string[] = [];
  if (def.act === 'brides') {
    if (!g.sealNow) need.push('strike both brides in their gaze');
    if (g.breaks < 2) need.push('two echoes tie both brides at once');
  } else {
    if (!g.sealNow) need.push('your pin hit');
    if (!g.sealEcho) need.push('an echo’s pin hit');
    if (g.breaks < 2) {
      need.push(def.act === 'waltz' ? 'ring her out' : 'tie her train');
    }
  }
  const layer = duchessLayer(g, def);
  if (g.wail) return say('windup', `Wail · ${need.join(' + ')}`);
  if (g.dance && !g.partner)
    return say('windup', 'Last Dance · she reaches for an echo');
  if (duchessWaltzing(g, def, power)) {
    return say(
      'vulnerable',
      'The Waltz · echoes: her pin · ring the bell near her'
    );
  }
  if (duchessPinOpen(g, def, power, 'now') && def.act !== 'brides') {
    return say('vulnerable', `Veil up · NOW · ${need.join(' + ')}`);
  }
  if (duchessPinOpen(g, def, power, 'echo')) {
    return say(
      'vulnerable',
      `${def.act === 'brides' ? 'Their gaze' : 'Veil up · ECHO'} · ${need.join(' + ')}`
    );
  }
  if (layer === 'sweep') return say('calm', `Phasing · ${need.join(' + ')}`);
  return say('calm', need.join(' + '));
};
