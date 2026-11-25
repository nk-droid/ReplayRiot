import { bossPhaseAt, type BossPlacement } from './bosses';
import type { LevelDef } from './levels';
import type { SimulationState } from './simulation';

/**
 * Stage 16 · The Lagwarden (Region 1's boss). His time power is the
 * engine's `clone-freeze` (`bosses.ts`): echoes are held 90 ticks, then
 * frozen 60 ticks every 300, and their recordings pause with them. This
 * module adds his chamber's rules on top:
 * - each phase (a segment) has its own floor layer (`layer`);
 * - its seals are plates chained to him, and the phase breaks on the first
 *   tick every seal is held at once (the last phase's break defeats him and
 *   opens the archive door);
 * - a wired seal is live only while its lever is pushed over;
 * - Lever Reset: in phases that have it, every time-stop snaps flipped
 *   levers back to rest.
 * Every rule is a pure function of the phase tick, plates and levers, so
 * the server can verify a clear by replaying it. Spec:
 * plans/campaign/bosses/lagwarden.md and stages/stage_016.md.
 */

/** One phase of the Lagwarden's fight (one segment of the chamber). */
export type LagwardenPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Seal plates: the phase breaks on the first tick all are held (and live). */
  seals: string[];
  /**
   * Platforms, plates and levers that exist only in this phase. Pieces in
   * no phase's layer exist in every phase.
   */
  layer: string[];
  /** A wired seal counts only while its lever is pushed over (off its rest). */
  sealWiring?: Record<string, string>;
  /** Lever Reset: at each time-stop, flipped levers snap back to rest. */
  leverReset?: boolean;
  /**
   * Daily 44 (the metronome): the seals are caged lanterns on his chains,
   * broken by arrows, not plates (`seals` lists the cages' ids and the
   * face's, for the boss bar). Every rule is in `lagwardenShotHit`.
   */
  cages?: LagwardenCageDef[];
  /** Time-stops before a cage opens again (default: one per cage). */
  cageCycle?: number;
  /**
   * Daily 44: his watch-face, armoured until a time-stop begins with every
   * cage broken. An arrow into it then is the Phase Break.
   */
  face?: { id: string; x: number; y: number };
};

/**
 * Daily 44: a caged lantern seal. Its cage is open only through its own
 * time-stops: stop `beat` (1 = the first after the opening hold), then
 * every `cageCycle` stops. An arrow that reaches it open breaks it (the
 * arrow is spent); shut, the arrow snaps on the cage.
 */
export type LagwardenCageDef = {
  id: string;
  x: number;
  y: number;
  beat: number;
};

export type LagwardenState = {
  phase: number;
  /** This phase's seals all snapped together (a Phase Break). */
  broken: boolean;
  /** Last phase: he is defeated and the archive door stands open. */
  defeated: boolean;
  /** The tick he was defeated (-1 before). */
  defeatedAt: number;
  /** Daily 44: the tick each broken cage broke, by id. */
  cagesBroken?: Record<string, number>;
  /** Daily 44: the tick an arrow struck the open watch-face (-1 before). */
  faceStruckAt?: number;
};

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's floor layer, plates
 * and levers (plus everything that belongs to no layer). Ordinary chambers
 * come back unchanged.
 */
export const lagwardenPhaseLevel = (
  level: LevelDef,
  segment: number
): LevelDef => {
  const phases = level.lagwarden;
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
  const keep = (id: string): boolean => !layered.has(id) || mine.has(id);
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter((p) => keep(p.id)),
    switches: level.switches.filter((s) => keep(s.id)),
    ...(level.levers ? { levers: level.levers.filter((l) => keep(l.id)) } : {}),
  };
  cache.set(segment, out);
  return out;
};

export const createLagwardenState = (
  level: LevelDef,
  segment: number
): LagwardenState | null =>
  level.lagwarden?.length
    ? {
        phase: segment,
        broken: false,
        defeated: false,
        defeatedAt: -1,
        // Daily 44: a phase of caged lanterns keeps its own tally.
        ...(level.lagwarden[segment]?.cages
          ? { cagesBroken: {}, faceStruckAt: -1 }
          : {}),
      }
    : null;

/** The phase being played (its seals, wiring and rules). */
export const lagwardenPhase = (
  level: LevelDef,
  phase: number
): LagwardenPhaseDef | null => level.lagwarden?.[phase] ?? null;

/** Whether this is the fight's last phase (its break defeats him). */
export const isFinalLagwardenPhase = (
  level: LevelDef,
  phase: number
): boolean => phase >= (level.lagwarden?.length ?? 1) - 1;

/** The first tick of a time-stop (when Lever Reset lands). */
export const timeStopStarts = (boss: BossPlacement, tick: number): boolean =>
  bossPhaseAt(boss, tick).kind === 'stop' &&
  (tick === 0 || bossPhaseAt(boss, tick - 1).kind !== 'stop');

/**
 * Which time-stop cycle a tick belongs to (0: the wind-up and stop after the
 * opening hold, 1: the next, …), or -1 during the opening hold. Stage 146
 * (`wardensReprise.ts`) cancels and rebounds stops by cycle.
 */
export const timeStopCycle = (boss: BossPlacement, tick: number): number => {
  const p = boss.boss.power;
  if (p.kind !== 'clone-freeze' || tick < p.openingHoldTicks) return -1;
  return Math.floor((tick - p.openingHoldTicks) / p.pulseEveryTicks);
};

/** A lever pushed over, off its resting state. */
export const leverFlipped = (
  state: SimulationState,
  leverId: string
): boolean => {
  const def = state.level.levers?.find((l) => l.id === leverId);
  const st = state.levers[leverId];
  return Boolean(def && st && st.state !== def.state);
};

/**
 * A seal's chain reaches its plate: always, unless it is wired to a lever
 * that is at rest (then the chain runs to an iron ring and can't snap).
 */
export const sealLive = (
  state: SimulationState,
  phase: LagwardenPhaseDef,
  sealId: string
): boolean => {
  const lever = phase.sealWiring?.[sealId];
  return !lever || leverFlipped(state, lever);
};

/** A seal is snapping: its plate is held and its chain is live. */
export const sealHeld = (
  state: SimulationState,
  phase: LagwardenPhaseDef,
  sealId: string
): boolean =>
  Boolean(state.activeSwitches[sealId]) && sealLive(state, phase, sealId);

/** Lever Reset: every flipped lever snaps back to rest. */
const resetLevers = (state: SimulationState): void => {
  for (const lv of state.level.levers ?? []) {
    const st = state.levers[lv.id];
    if (!st || st.state === lv.state) continue;
    st.state = lv.state;
    // Whoever is still in its zone pushed a lever that is gone: no undo.
    st.inside = st.inside.map((v) => ({ ...v, set: null }));
    state.activeSwitches[lv.id] = st.state === 'right';
    state.events.push(`lever-reset:${lv.id}`);
  }
};

/**
 * The Lagwarden's turn, after every body, plate and lever has moved this
 * tick: Lever Reset on a time-stop's first tick, then the seal check.
 */
export const stepLagwarden = (state: SimulationState): void => {
  const lw = state.lagwarden;
  const boss = state.level.boss;
  if (!lw || !boss || state.status !== 'running') return;
  const def = lagwardenPhase(state.level, lw.phase);
  if (!def) return;
  if (def.leverReset && timeStopStarts(boss, state.tick)) resetLevers(state);
  if (lw.broken || lw.defeated) return;
  if (def.cages) {
    // Daily 44: arrows break the cages one by one (`lagwardenShotHit`);
    // the struck watch-face is the break.
    if ((lw.faceStruckAt ?? -1) < 0) return;
  } else if (!def.seals.every((id) => sealHeld(state, def, id))) return;

  // Every seal of the phase snaps on the same tick.
  for (const id of def.seals) state.events.push(`lagwarden-snap:${id}`);
  if (!isFinalLagwardenPhase(state.level, lw.phase)) {
    // A Phase Break: the phase is cleared and committed.
    lw.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${lw.phase}`);
    state.events.push('level-escaped');
    return;
  }
  // Defeated: he crumbles to sand and the archive door opens.
  lw.defeated = true;
  lw.defeatedAt = state.tick;
  state.events.push('lagwarden-defeated');
};

/** The archive door opens only once he is defeated (last phase). */
export const lagwardenExitOpen = (lw: LagwardenState): boolean => lw.defeated;

/** Seals across the whole fight. */
export const lagwardenSealCount = (level: LevelDef): number =>
  (level.lagwarden ?? []).reduce((n, p) => n + p.seals.length, 0);

/**
 * The boss bar's pips (true = still standing): earlier phases' seals are
 * gone, this phase's snap while held and live (for good once it breaks).
 */
export const lagwardenSealsIntact = (state: SimulationState): boolean[] => {
  const lw = state.lagwarden;
  const phases = state.level.lagwarden ?? [];
  if (!lw) return [];
  return phases.flatMap((p, i) =>
    p.seals.map((id) => {
      if (i < lw.phase) return false;
      if (i > lw.phase) return true;
      if (lw.broken || lw.defeated) return false;
      // Daily 44: a cage stands until it breaks, the face until struck.
      if (p.cages) return !cageSealDown(lw, id);
      return !sealHeld(state, p, id);
    })
  );
};

/** Recording ticks at which an echo will freeze (240, 480, …): the freeze mark. */
export const isFreezeMark = (
  boss: BossPlacement,
  recordingTick: number
): boolean => {
  const p = boss.boss.power;
  if (p.kind !== 'clone-freeze') return false;
  const block = p.pulseEveryTicks - p.pulseHoldTicks;
  return recordingTick > 0 && block > 0 && recordingTick % block === 0;
};

/**
 * When an echo's recording tick `r` plays in the world: the opening hold,
 * plus one freeze per finished block (W(r) = r + 90 + 60·⌊r/240⌋).
 */
export const echoWorldTick = (
  boss: BossPlacement,
  recordingTick: number
): number => {
  const p = boss.boss.power;
  if (p.kind !== 'clone-freeze') return recordingTick;
  const block = p.pulseEveryTicks - p.pulseHoldTicks;
  return (
    recordingTick +
    p.openingHoldTicks +
    p.pulseHoldTicks * Math.floor(recordingTick / Math.max(1, block))
  );
};

// ── Daily 44 · Lagwarden's Metronome: caged lanterns and the watch-face ──

/** A cage's hit radius, and the watch-face's. */
export const CAGE_RADIUS = 16;
export const FACE_RADIUS = 20;

/** The time-stop a tick is in (1 = the first after the opening hold), or 0. */
export const timeStopIndex = (boss: BossPlacement, tick: number): number =>
  bossPhaseAt(boss, tick).kind === 'stop' ? timeStopCycle(boss, tick) + 1 : 0;

/** The first tick of the time-stop in the cycle `tick` belongs to. */
const stopStartTick = (boss: BossPlacement, tick: number): number => {
  const p = boss.boss.power;
  if (p.kind !== 'clone-freeze') return tick;
  return (
    p.openingHoldTicks +
    timeStopCycle(boss, tick) * p.pulseEveryTicks +
    p.pulseEveryTicks -
    p.pulseHoldTicks
  );
};

/** Whether time-stop `stop` (1-based) is one of this cage's own. */
export const cageBeatOf = (
  phase: LagwardenPhaseDef,
  cage: LagwardenCageDef,
  stop: number
): boolean => {
  const cycle = Math.max(1, phase.cageCycle ?? phase.cages?.length ?? 1);
  return stop >= cage.beat && (stop - cage.beat) % cycle === 0;
};

/** A cage is open: this tick is in one of its own time-stops. */
export const cageOpen = (
  state: SimulationState,
  phase: LagwardenPhaseDef,
  cage: LagwardenCageDef
): boolean => {
  const boss = state.level.boss;
  if (!boss) return false;
  const stop = timeStopIndex(boss, state.tick);
  return stop > 0 && cageBeatOf(phase, cage, stop);
};

/** The tick a cage broke, or -1 while it stands. */
export const cageBrokenAt = (lw: LagwardenState, id: string): number =>
  lw.cagesBroken?.[id] ?? -1;

/** A cage-phase seal is down: its cage broken, or (the face) struck. */
const cageSealDown = (lw: LagwardenState, id: string): boolean =>
  cageBrokenAt(lw, id) >= 0 || (lw.faceStruckAt ?? -1) >= 0;

/**
 * The watch-face is open: this tick is in a time-stop that began with
 * every cage already broken (a cage broken mid-stop opens it next stop).
 */
export const faceOpen = (
  state: SimulationState,
  phase: LagwardenPhaseDef
): boolean => {
  const lw = state.lagwarden;
  const boss = state.level.boss;
  if (!lw || !boss || !phase.cages || !phase.face) return false;
  if (timeStopIndex(boss, state.tick) === 0) return false;
  const start = stopStartTick(boss, state.tick);
  return phase.cages.every((c) => {
    const at = cageBrokenAt(lw, c.id);
    return at >= 0 && at < start;
  });
};

/**
 * An arrow at (x, y) meets a standing cage or the watch-face: open, it
 * breaks the cage (or strikes the face, the break `stepLagwarden` then
 * takes); shut, the arrow snaps. Either way the arrow is spent.
 */
export const lagwardenShotHit = (
  state: SimulationState,
  x: number,
  y: number
): boolean => {
  const lw = state.lagwarden;
  if (!lw?.cagesBroken || lw.broken || lw.defeated) return false;
  const def = lagwardenPhase(state.level, lw.phase);
  if (!def?.cages) return false;
  const snap = (): true => {
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  for (const cage of def.cages) {
    if (cageBrokenAt(lw, cage.id) >= 0) continue;
    if (Math.hypot(x - cage.x, y - cage.y) > CAGE_RADIUS) continue;
    if (!cageOpen(state, def, cage)) return snap();
    lw.cagesBroken[cage.id] = state.tick;
    state.events.push(`lagwarden-cage:${cage.id}`);
    return true;
  }
  const face = def.face;
  if (!face || (lw.faceStruckAt ?? -1) >= 0) return false;
  if (Math.hypot(x - face.x, y - face.y) > FACE_RADIUS) return false;
  if (!faceOpen(state, def)) return snap();
  lw.faceStruckAt = state.tick;
  state.events.push(`lagwarden-face:${face.id}`);
  return true;
};
