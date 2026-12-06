import type { GhostRun } from './api';
import type { LevelDef, Point, SwitchDef } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * Strains beyond the rift fields (`plans/mechanics/corrupted_clones.md`
 * §3.2, §4.2): the paradox snag and the Loop strain's bookkeeping. Rift
 * fields, Stall as geometry and lamps live in `corruption.ts`; fracturing
 * and purifying live in `simulation.ts`. Every rule here reads positions
 * and recordings only, so the server replays it exactly.
 *
 * **Paradox snag** (stage 61, `LevelDef.corruption`): each tick a clean
 * echo is compared with where its recording had it at the same point of
 * its own recording clock (`ghostClocks[i]`, so a stall's pause is never
 * drift). That path is re-simulated from the recording's inputs (with the
 * echoes before it), never read from the submitted keyframes, which a
 * client could forge to stall an echo wherever it liked. Held more than 48 px off that keyframe for 60 consecutive ticks,
 * it snags: it fractures into Stall where it stands. Back within 48 px
 * empties the count. A spent echo (its recording over) snags against its
 * final keyframe. The runner is immune.
 *
 * **Loop** (stage 63): a Loop echo repeats the 120 ticks of input before
 * its fracture, forever, re-simulated from wherever it is (`ghostInputFor`
 * in `simulation.ts`). This module reads that window for the client and
 * reports each repeat.
 */

/** Drift beyond this (px, between box corners) shows the drift ghost. */
export const SNAG_DRIFT_PX = 48;
/** Consecutive ticks off the path before an echo snags into Stall. */
export const SNAG_TICKS = 60;

export type SnagState = {
  /** Consecutive ticks each clone has been more than 48 px off its path. */
  ticks: number[];
  /** Each clone's drift this tick, px (0 while dead or corrupted). */
  drift: number[];
  /**
   * Each clone's recorded path, re-simulated from its inputs: x, y (top
   * left) after 0, 1, 2, … inputs. Never the submitted keyframes.
   */
  paths: Float64Array[];
};

/** Whether paradox snags are live in this chamber (rift-touched). */
export const snagsLive = (level: LevelDef): boolean =>
  level.corruption === true;

/**
 * Re-simulates one recording as the live runner, with the echoes recorded
 * before it (`prior`) replaying, and returns its path (`SnagState.paths`).
 */
export type RecordPath = (prior: GhostRun[], run: GhostRun) => Float64Array;

/**
 * daily-086: the echoes echo i is re-recorded behind. In a chamber with
 * `LevelDef.recordedLineups`, the line-up it was recorded with (no more
 * than the chamber's slots); otherwise, or with none given, the slots
 * before it.
 */
const snagLineup = (
  level: LevelDef,
  ghostRuns: readonly GhostRun[],
  i: number
): GhostRun[] => {
  const own = level.recordedLineups ? ghostRuns[i]?.recordedWith : undefined;
  if (own && own.length <= level.maxClones) return own;
  return ghostRuns.slice(0, i);
};

/** A recording without keyframes or a line-up of its own. */
const bare = (run: GhostRun): GhostRun => ({
  id: run.id,
  author: run.author,
  levelId: run.levelId,
  attemptNumber: run.attemptNumber,
  inputs: run.inputs,
  keyframes: [],
  durationTicks: run.durationTicks,
  moves: run.moves,
  roleLabel: run.roleLabel,
  skinId: run.skinId,
});

/**
 * daily-086: the line-up a new recording keeps (`GhostRun.recordedWith`):
 * the echoes replaying now, each with its own line-up one level deep and
 * no keyframes (paths are re-simulated from inputs, never read from them).
 */
export const recordedLineup = (ghostRuns: readonly GhostRun[]): GhostRun[] =>
  ghostRuns.map((run) => ({
    ...bare(run),
    ...(run.recordedWith ? { recordedWith: run.recordedWith.map(bare) } : {}),
  }));

/**
 * The snag state, with every echo's path derived from its inputs in slot
 * order: echo i is re-recorded with echoes 0 … i − 1 present, exactly as
 * the game records it (daily-086: or behind its recorded line-up). Only
 * chambers with snags pay for this.
 */
export const createSnagState = (
  level: LevelDef,
  ghostRuns: readonly GhostRun[],
  record: RecordPath
): SnagState | null => {
  if (!snagsLive(level)) return null;
  const paths = ghostRuns.map((run, i) =>
    record(snagLineup(level, ghostRuns, i), run)
  );
  return {
    ticks: ghostRuns.map(() => 0),
    drift: ghostRuns.map(() => 0),
    paths,
  };
};

/** A recording's path cached by its exact inputs, chamber and options. */
type PathEntry = {
  level: LevelDef;
  prior: GhostRun[];
  options: readonly unknown[];
  path: Float64Array;
};
const PATHS = new WeakMap<GhostRun, PathEntry[]>();
/** Different echo line-ups a recording keeps cached paths for. */
const PATHS_PER_RUN = 6;

/**
 * Memoises `compute` for this recording replayed in this chamber behind
 * these earlier recordings (by identity) with these options (by identity).
 * The solver, rewinds and the server's clone checks rebuild the same
 * simulation many times; each recording is re-simulated once per line-up.
 */
export const memoPath = (
  run: GhostRun,
  level: LevelDef,
  prior: readonly GhostRun[],
  options: readonly unknown[],
  compute: () => Float64Array
): Float64Array => {
  const list = PATHS.get(run) ?? [];
  const hit = list.find(
    (e) =>
      e.level === level &&
      e.prior.length === prior.length &&
      e.prior.every((r, k) => r === prior[k]) &&
      e.options.length === options.length &&
      e.options.every((o, k) => o === options[k])
  );
  if (hit) return hit.path;
  const path = compute();
  list.unshift({ level, prior: [...prior], options: [...options], path });
  if (list.length > PATHS_PER_RUN) list.length = PATHS_PER_RUN;
  PATHS.set(run, list);
  return path;
};

/**
 * Where a path had its body (top-left) after `clock` inputs. Past the end
 * of the recording it stays at the final point. Null without a path.
 */
export const pathPosition = (
  path: Float64Array | undefined,
  clock: number
): Point | null => {
  if (!path || path.length < 2) return null;
  const last = path.length / 2 - 1;
  const k = Math.max(0, Math.min(last, Math.floor(clock)));
  return { x: path[2 * k]!, y: path[2 * k + 1]! };
};

/** Where clone `i`'s recording says it should be now (its drift ghost). */
export const snagKeyframe = (state: SimulationState, i: number): Point | null =>
  pathPosition(state.snag?.paths[i], state.ghostClocks[i] ?? state.ghostClock);

/**
 * Paradox snags: measure each clean echo's drift from its recording, count
 * the ticks it stays over 48 px and stall it at 60. The count holds still
 * while a boss freezes the clones; dead and corrupted echoes have none (so
 * a purified echo starts from zero). Events: `snag-drift:<i>` as the drift
 * ghost appears, `snag-clear:<i>` if it closes again, and `paradox-snag:<i>`
 * just before `clone-fractured:<i>:stall`.
 */
export const stepSnags = (
  state: SimulationState,
  fracture: (ghostIndex: number) => void,
  clonesFrozen: boolean
): void => {
  const snag = state.snag;
  if (!snag) return;
  state.ghosts.forEach((g, i) => {
    // A hijacked echo (stage 80) is corrupted: no snag count.
    if (!g.alive || g.strain !== 'none' || g.hijack) {
      snag.ticks[i] = 0;
      snag.drift[i] = 0;
      return;
    }
    const at = snagKeyframe(state, i);
    if (!at) {
      snag.ticks[i] = 0;
      snag.drift[i] = 0;
      return;
    }
    const dx = g.x - at.x;
    const dy = g.y - at.y;
    const d2 = dx * dx + dy * dy;
    snag.drift[i] = Math.sqrt(d2);
    if (clonesFrozen) return;
    const was = snag.ticks[i] ?? 0;
    if (d2 <= SNAG_DRIFT_PX * SNAG_DRIFT_PX) {
      if (was > 0) state.events.push(`snag-clear:${i}`);
      snag.ticks[i] = 0;
      return;
    }
    snag.ticks[i] = was + 1;
    if (was === 0) state.events.push(`snag-drift:${i}`);
    if (was + 1 >= SNAG_TICKS) {
      snag.ticks[i] = 0;
      state.events.push(`paradox-snag:${i}`);
      fracture(i);
    }
  });
};

/** A Loop echo's window: where it starts in the recording, its length, and
 * how far through the current repeat the echo is. Null if not looping. */
export const loopWindow = (
  state: SimulationState,
  i: number,
  windowTicks: number
): { start: number; length: number; at: number } | null => {
  const g = state.ghosts[i];
  if (!g?.alive || g.strain !== 'loop') return null;
  const start = Math.max(0, g.strainClock - windowTicks);
  const length = g.strainClock - start;
  return { start, length, at: length > 0 ? g.strainTicks % length : 0 };
};

/**
 * Reports each Loop echo starting its window over (`loop-repeat:<i>`, at
 * the end of the tick that finished a pass).
 */
export const stepLoops = (
  state: SimulationState,
  windowTicks: number
): void => {
  state.ghosts.forEach((g, i) => {
    if (!g.alive || g.strain !== 'loop' || g.strainTicks === 0) return;
    const w = loopWindow(state, i, windowTicks);
    if (w && w.length > 0 && w.at === 0) {
      state.events.push(`loop-repeat:${i}`);
    }
  });
};

/**
 * A press plate (`SwitchDef.stoneOnly`, under a crusher): only stone holds
 * it down. A statue, a stalled echo, an iron or stone crate; never a live
 * body or a wooden crate, which the press would flatten anyway.
 */
export const actorIsStone = (a: ActorState): boolean =>
  a.fate === 'petrified' || (a.alive && a.strain === 'stall');

export const crateIsStone = (level: LevelDef, crateId: string): boolean => {
  const mat = level.crates.find((c) => c.id === crateId)?.material;
  return mat === 'iron' || mat === 'stone';
};

export const plateTakesOnlyStone = (sw: SwitchDef): boolean =>
  sw.stoneOnly === true;
