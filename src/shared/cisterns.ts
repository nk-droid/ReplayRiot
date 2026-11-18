import { stepElectricWater, type ElectricWaterContext } from './electricWater';
import type { LevelDef, WaterDef } from './levels';
import type { SimulationState } from './simulation';
import { setWaterTarget, waterBedY, waterSurfaceY } from './water';

/**
 * Linked cisterns (`plans/campaign/stages/stage_094.md`, "Proposed new
 * object: linked cisterns"; `mechanics/engine_dependencies.md`).
 *
 * - A **cistern** is a water volume with two levels: full while it holds a
 *   load, empty while it doesn't.
 * - A **load** is one cistern's worth of water, clean or live
 *   (`lethal: 'electric'`). Loads are never made or destroyed, only moved.
 * - A **valve** joins two cisterns and is worked by a persistent lever.
 *   Every flip of its lever (a body walking through, an arrow, a chain
 *   reel, a turn-back undo: any change of the lever's state) moves a load
 *   through it if exactly one side holds one; otherwise the pipe gurgles.
 *   The move is logical and instant (the target takes on the load's nature
 *   on the flip tick); the surfaces then drain and fill at the valve's
 *   rate through W81's `setWaterTarget`.
 * - **Live water:** a cistern holding a live load, or still draining one
 *   (until it's dry), is live: W84's rule table (`stepElectricWater`)
 *   applies to it exactly, for the runner and echoes alike.
 *
 * Flips are resolved in `level.levers` order within a tick. A pure function
 * of the run's state: + − × ÷ only.
 */

/** Default surface speed while a load moves through a valve (px/s). */
export const VALVE_RATE_PX_PER_SEC = 120;

export type CisternDef = {
  id: string;
  /** Its water volume (`LevelDef.water`; no tide, rise or sluice on it). */
  waterId: string;
  /** Surface while it holds a load (default: the water rect's top). */
  fullY?: number;
  /** Surface while it doesn't (default: the bed). */
  emptyY?: number;
};

export type CisternLoadDef = {
  id: string;
  /** The cistern it starts in (set that water's `startY` to match). */
  at: string;
  /** A live load: whoever touches its water is electrocuted. */
  lethal?: 'electric';
};

export type ValveDef = {
  id: string;
  /** The two cisterns it joins. */
  a: string;
  b: string;
  /** The persistent lever that works it (`LevelDef.levers`). */
  leverId: string;
  /** Surface speed while a load moves through it (px/s), default 120. */
  ratePxPerSec?: number;
};

export type CisternWorldState = {
  /** The load each cistern holds (by cistern id), or null. */
  holds: Record<string, string | null>;
  /** The load still draining out of a cistern that no longer holds one. */
  draining: Record<string, string | null>;
  /** Each cistern's surface speed (px per tick): its last valve's rate. */
  rate: Record<string, number>;
  /** Each valve lever's state as last seen (a change is a flip). */
  lever: Record<string, 'right' | 'left'>;
};

/** What a cistern's water is now. */
export type CisternNature = 'clean' | 'live' | 'empty';

const waterOf = (level: LevelDef, def: CisternDef): WaterDef | undefined =>
  (level.water ?? []).find((w) => w.id === def.waterId);

const cisternDef = (level: LevelDef, id: string): CisternDef | undefined =>
  (level.cisterns ?? []).find((c) => c.id === id);

/** The cistern on a water volume, if any. */
export const cisternForWater = (
  level: LevelDef,
  waterId: string
): CisternDef | undefined =>
  (level.cisterns ?? []).find((c) => c.waterId === waterId);

/** `[fullY, emptyY]`, defaults filled in. */
export const cisternLevels = (
  level: LevelDef,
  def: CisternDef
): [number, number] => {
  const w = waterOf(level, def);
  const full = def.fullY ?? w?.y ?? 0;
  const empty = def.emptyY ?? (w ? waterBedY(w) : 0);
  return [full, empty];
};

/** A valve's surface speed in px per tick. */
export const valveRate = (def: ValveDef): number =>
  (def.ratePxPerSec ?? VALVE_RATE_PX_PER_SEC) / 60;

const loadIsLive = (level: LevelDef, loadId: string): boolean =>
  (level.loads ?? []).find((l) => l.id === loadId)?.lethal === 'electric';

/** The cistern state (null without cisterns). */
export const createCisternState = (
  level: LevelDef,
  levers: Record<string, { state: 'right' | 'left' }>
): CisternWorldState | null => {
  if (!level.cisterns?.length) return null;
  const holds: Record<string, string | null> = {};
  const draining: Record<string, string | null> = {};
  const rate: Record<string, number> = {};
  for (const c of level.cisterns) {
    holds[c.id] = null;
    draining[c.id] = null;
    const v = (level.valves ?? []).find((x) => x.a === c.id || x.b === c.id);
    rate[c.id] = v ? valveRate(v) : VALVE_RATE_PX_PER_SEC / 60;
  }
  for (const l of level.loads ?? []) {
    if (holds[l.at] === null) holds[l.at] = l.id;
  }
  const lever: Record<string, 'right' | 'left'> = {};
  for (const v of level.valves ?? []) {
    const st = levers[v.leverId]?.state;
    if (st) lever[v.leverId] = st;
  }
  return { holds, draining, rate, lever };
};

/** The load a cistern holds, or null. */
export const cisternHolds = (
  state: SimulationState,
  id: string
): string | null => state.cisterns?.holds[id] ?? null;

/**
 * What a cistern's water is now: the nature of the load it holds, else of
 * the load still draining out of it, else empty once it's dry.
 */
export const cisternNature = (
  state: SimulationState,
  id: string
): CisternNature => {
  const w = state.cisterns;
  const def = cisternDef(state.level, id);
  if (!w || !def) return 'empty';
  let load = w.holds[id] ?? null;
  if (load === null) {
    const y = waterSurfaceY(state, def.waterId);
    const empty = cisternLevels(state.level, def)[1];
    if (y === null || y >= empty - 1e-6) return 'empty';
    load = w.draining[id] ?? null;
    if (load === null) return 'clean';
  }
  return loadIsLive(state.level, load) ? 'live' : 'clean';
};

/** Whether a cistern's water is live this tick. */
export const cisternLive = (state: SimulationState, id: string): boolean =>
  cisternNature(state, id) === 'live';

/** One flip of a valve's lever: move a load if exactly one side holds one. */
const workValve = (
  state: SimulationState,
  w: CisternWorldState,
  v: ValveDef
): void => {
  if (!(v.a in w.holds) || !(v.b in w.holds)) return;
  const ha = w.holds[v.a] ?? null;
  const hb = w.holds[v.b] ?? null;
  const load = ha ?? hb;
  if (load === null || (ha !== null && hb !== null)) {
    state.events.push(`valve-gurgle:${v.id}`);
    return;
  }
  const from = ha !== null ? v.a : v.b;
  const to = ha !== null ? v.b : v.a;
  w.holds[to] = load;
  w.holds[from] = null;
  // The target takes on the load's nature at once; the source keeps it
  // until it's dry.
  w.draining[to] = null;
  w.draining[from] = load;
  w.rate[from] = valveRate(v);
  w.rate[to] = valveRate(v);
  state.events.push(`valve-flow:${v.id}:${load}:${from}:${to}`);
};

/**
 * Once a tick, right after the levers and sluices: every valve lever that
 * changed state since last tick works its valve (in `level.levers` order),
 * then each cistern's water heads for its full or empty level.
 */
export const stepCisterns = (state: SimulationState): void => {
  const w = state.cisterns;
  if (!w) return;
  const { level } = state;
  const valves = level.valves ?? [];
  for (const lv of level.levers ?? []) {
    const now = state.levers[lv.id]?.state;
    const was = w.lever[lv.id];
    if (!now || was === undefined) continue;
    w.lever[lv.id] = now;
    if (was === now) continue;
    for (const v of valves) if (v.leverId === lv.id) workValve(state, w, v);
  }
  for (const c of level.cisterns ?? []) {
    const [full, empty] = cisternLevels(level, c);
    const held = w.holds[c.id] != null;
    if (!held && w.draining[c.id] != null) {
      const y = waterSurfaceY(state, c.waterId);
      if (y === null || y >= empty - 1e-6) w.draining[c.id] = null;
    }
    setWaterTarget(
      state,
      c.waterId,
      held ? full : empty,
      w.rate[c.id] ?? VALVE_RATE_PX_PER_SEC / 60
    );
  }
};

/**
 * Live cisterns take their toll (right after W84's `stepElectricWater`, with
 * the same context): W84's own step, run on a view of the run in which the
 * live cisterns are the only water and are electric. Anything the step
 * reassigns on the view (`mites`) is copied back.
 */
export const stepCisternCharge = (
  state: SimulationState,
  ctx: ElectricWaterContext
): void => {
  if (!state.cisterns) return;
  const live: WaterDef[] = [];
  for (const c of state.level.cisterns ?? []) {
    if (!cisternLive(state, c.id)) continue;
    const water = waterOf(state.level, c);
    if (!water) continue;
    const { id, x, y, width, height } = water;
    live.push({ id, x, y, width, height, lethal: 'electric' });
  }
  if (live.length === 0) return;
  const view: SimulationState = Object.create(state);
  Object.defineProperty(view, 'level', {
    value: { ...state.level, water: live },
  });
  stepElectricWater(view, ctx);
  // Own enumerable props only: `level` (defined above) stays behind.
  Object.assign(state, view);
};
