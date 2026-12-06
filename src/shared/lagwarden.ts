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
};

export type LagwardenState = {
  phase: number;
  /** This phase's seals all snapped together (a Phase Break). */
  broken: boolean;
  /** Last phase: he is defeated and the archive door stands open. */
  defeated: boolean;
  /** The tick he was defeated (-1 before). */
  defeatedAt: number;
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
  if (!def.seals.every((id) => sealHeld(state, def, id))) return;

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
