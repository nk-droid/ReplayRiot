import type { LevelDef, WaterDef } from './levels';
import type { ActorState, SimulationState } from './simulation';
import { waterBedY, waterSurfaceY } from './water';

/**
 * The slow field (stage 88, `plans/campaign/stages/stage_088.md`
 * "Mechanics", `bosses/slowtide-abbot.md` §6): a water volume with
 * `slow: 0.5` runs every echo inside it on a half clock. The runner is the
 * present and is immune; only echoes, which are memories, slow down.
 *
 * - **Integer half-step.** An echo inside slow water takes its whole turn
 *   (its next recorded input, its physics, its bow and chain) on one world
 *   tick in two, and holds exactly still on the other. `slow: 1/3` would be
 *   one tick in three. Nothing is integrated at a fractional dt, so a replay
 *   is exact and the server verifies with the same rule.
 * - **Memory runs on.** On a resting tick the echo's recording clock
 *   (`ghostClocks`, the drift ghost's clock) still advances, while the input
 *   it plays next stays put: the echo falls `lag` ticks behind its own
 *   memory (`slowInputClock`). Moving, that gap is drift; past 48 px for 60
 *   ticks it snags into Stall (stage 61, `strains.ts`). An echo standing
 *   still has no drift: its memory stands still too.
 * - **Leaving the water** keeps the lag: an echo that waded and walks on
 *   stays behind its memory (and snags) unless both come to rest together.
 * - **A fracture settles the debt** (`slowFieldSettle`): the memory clock
 *   is wound back to the input the echo really reached, so a snagged echo
 *   that a lamp or a Resonance Arrow wakes resumes late, on its own
 *   timeline, and only drifts again if it wades again.
 *
 * "Inside" is the body overlapping the water by more than 4 px below its
 * surface (the same shape as the engine's `inWater`), read at the start of
 * the echo's turn from where it stands, so the server sees what you saw.
 */

/** An echo in slow water: one turn per this many world ticks. */
export const slowPeriod = (w: WaterDef): number =>
  w.slow !== undefined && w.slow > 0 && w.slow < 1
    ? Math.max(1, Math.round(1 / w.slow))
    : 1;

export type SlowFieldState = {
  /** Each echo's place in its half-step: 0 = its turn is due. */
  phase: number[];
  /** World ticks each echo has fallen behind its memory (`ghostClocks`). */
  lag: number[];
  /** The slow water each echo stands in this tick, or '' (client, tests). */
  inside: string[];
};

/** Whether this chamber has any slow water. */
export const slowFieldsIn = (level: LevelDef): boolean =>
  (level.water ?? []).some((w) => slowPeriod(w) > 1);

export const createSlowFieldState = (
  level: LevelDef,
  ghostCount: number
): SlowFieldState | null =>
  slowFieldsIn(level)
    ? {
        phase: Array.from({ length: ghostCount }, () => 0),
        lag: Array.from({ length: ghostCount }, () => 0),
        inside: Array.from({ length: ghostCount }, () => ''),
      }
    : null;

const ACTOR_W = 28;
const ACTOR_H = 38;

/**
 * Where this water is right now: from its live surface (`water.ts`: tides,
 * sluices, drained basins) down to its bed, or null while it is dry.
 */
const waterBox = (
  state: SimulationState,
  w: WaterDef
): { x: number; y: number; width: number; height: number } | null => {
  const top = waterSurfaceY(state, w.id) ?? w.y;
  const bed = waterBedY(w);
  return top < bed
    ? { x: w.x, y: top, width: w.width, height: bed - top }
    : null;
};

const overlaps = (
  a: ActorState,
  box: { x: number; y: number; width: number; height: number }
): boolean =>
  a.x + ACTOR_W > box.x &&
  a.x < box.x + box.width &&
  a.y + ACTOR_H > box.y + 4 &&
  a.y < box.y + box.height;

/** The slowest slow water this body is in now, or null. */
export const slowWaterAt = (
  state: SimulationState,
  a: ActorState
): WaterDef | null => {
  let best: WaterDef | null = null;
  for (const w of state.level.water ?? []) {
    const period = slowPeriod(w);
    if (period <= 1) continue;
    const box = waterBox(state, w);
    if (!box || !overlaps(a, box)) continue;
    if (!best || period > slowPeriod(best)) best = w;
  }
  return best;
};

/** Whether an echo's memory clock runs (clean, or Mirror; as `ghostClocks`). */
const memoryRuns = (g: ActorState): boolean =>
  (g.strain === 'none' && !g.hijack) || g.strain === 'mirror';

/**
 * Echo `i`'s half-step, at the start of its turn (`simulation.ts`): true
 * when it rests this tick (its memory clock still runs, its input waits).
 * Events: `slow-enter:<i>:<water>` and `slow-leave:<i>`.
 */
export const slowFieldRests = (state: SimulationState, i: number): boolean => {
  const sf = state.slowField;
  const g = state.ghosts[i];
  if (!sf || !g?.alive) return false;
  const w = slowWaterAt(state, g);
  const was = sf.inside[i] ?? '';
  if (!w) {
    if (was) state.events.push(`slow-leave:${i}`);
    sf.inside[i] = '';
    sf.phase[i] = 0;
    return false;
  }
  if (was !== w.id) state.events.push(`slow-enter:${i}:${w.id}`);
  sf.inside[i] = w.id;
  const k = sf.phase[i] ?? 0;
  sf.phase[i] = (k + 1) % slowPeriod(w);
  if (k === 0) return false;
  if (memoryRuns(g)) {
    state.ghostClocks[i] = (state.ghostClocks[i] ?? 0) + 1;
    sf.lag[i] = (sf.lag[i] ?? 0) + 1;
  }
  return true;
};

/** The recorded input echo `i` plays next: its memory clock less its lag. */
export const slowInputClock = (
  state: SimulationState,
  i: number,
  clock: number
): number => clock - (state.slowField?.lag[i] ?? 0);

/** How far (ticks) echo `i` has fallen behind its memory. */
export const slowLag = (state: SimulationState, i: number): number =>
  state.slowField?.lag[i] ?? 0;

/**
 * A fracture settles the debt: echo `i`'s memory clock goes back to the
 * input it really reached, so once woken it plays on late, on its own
 * timeline (`fractureClone`, before the strain clock is read).
 */
export const slowFieldSettle = (state: SimulationState, i: number): void => {
  const sf = state.slowField;
  const lag = sf?.lag[i] ?? 0;
  if (!sf || lag === 0) return;
  state.ghostClocks[i] = (state.ghostClocks[i] ?? 0) - lag;
  sf.lag[i] = 0;
};

/** Whether echo `i` stands in slow water this tick (client). */
export const echoSlowed = (state: SimulationState, i: number): boolean =>
  Boolean(state.slowField?.inside[i]);
