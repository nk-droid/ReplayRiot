import type { LevelDef, Point } from './levels';
import type { SimulationState } from './simulation';

/**
 * Gate seals (stage 138, `plans/campaign/stages/stage_138.md`): the boss
 * seal chains of the Lagwarden and the Gaoler, put on a door. Each seal is
 * a chain-sigil from a mechanism to the door that snaps only to the input
 * it was forged against: a plate, an AND of circuits, a count of presses,
 * a bullseye (optionally only a turret bolt's), or a hold of N ticks. A
 * seal latches broken the first tick its input holds; the door (a
 * `retract` platform on `'gate-seals'`) opens once every seal is broken.
 *
 * Beacons may require seals (`SegmentDef.requires.seals`); a segment starts
 * with the seals its earlier beacons named already broken, which is exact
 * because a beacon can't light without them. Every rule reads the run's
 * circuits (`activeSwitches`) once a tick, so recording matches replay and
 * the server verifies a clear by replaying it. See `SEALS_API.md`.
 */

export type GateSealInput =
  /** A circuit is on (plate, timer, socket, lever, bullseye…). */
  | { switch: string }
  /** Every circuit on at the same tick. */
  | { all: string[] }
  /** That many rising edges (off → on) of a circuit. */
  | { edges: string; count: number }
  /** A bullseye lit; `by: 'bolt'`: only a turret bolt counts. */
  | { target: string; by?: 'bolt' }
  /** A circuit held on this many consecutive ticks. */
  | { hold: string; ticks: number };

export type GateSealDef = {
  /** Also the numeral drawn on its sigil ('I' … 'VII'). */
  id: string;
  input: GateSealInput;
  /** Where its sigil starts (default: the input object's position). */
  from?: Point;
};

export type GateSealsState = {
  /** The tick each broken seal snapped (−1: carried across a beacon). */
  broken: Record<string, number>;
  /** Counted rising edges (`edges` seals). */
  count: Record<string, number>;
  /** Consecutive ticks held (`hold` seals). */
  hold: Record<string, number>;
  /** Each watched circuit's value last tick. */
  prev: Record<string, boolean>;
};

/** The door's circuit: on once every seal is broken. */
export const GATE_SEALS_CIRCUIT = 'gate-seals';
/** A broken seal's own circuit. */
export const sealCircuit = (id: string): string => `seal:${id}`;

export const levelUsesGateSeals = (level: LevelDef): boolean =>
  (level.gateSeals?.length ?? 0) > 0;

/** The seals earlier segments' beacons named (broken from the start). */
export const sealsCarriedInto = (
  level: LevelDef,
  segment: number
): Set<string> => {
  const held = new Set<string>();
  (level.segments ?? []).slice(0, Math.max(0, segment)).forEach((seg) => {
    for (const id of seg.requires?.seals ?? []) held.add(id);
  });
  return held;
};

export const createGateSealsState = (
  level: LevelDef,
  segment: number
): GateSealsState | null => {
  if (!levelUsesGateSeals(level)) return null;
  const broken: Record<string, number> = {};
  for (const id of sealsCarriedInto(level, segment)) broken[id] = -1;
  return { broken, count: {}, hold: {}, prev: {} };
};

const on = (state: SimulationState, id: string): boolean =>
  Boolean(state.activeSwitches[id]);

/** Whether a seal's input holds this tick (counts edges and holds). */
const inputHolds = (
  state: SimulationState,
  gs: GateSealsState,
  def: GateSealDef
): boolean => {
  const inp = def.input;
  if ('switch' in inp) return on(state, inp.switch);
  if ('all' in inp) return inp.all.every((id) => on(state, id));
  if ('edges' in inp) {
    const now = on(state, inp.edges);
    if (now && !gs.prev[inp.edges]) {
      gs.count[def.id] = (gs.count[def.id] ?? 0) + 1;
      state.events.push(`seal-count:${def.id}:${gs.count[def.id]}`);
    }
    return (gs.count[def.id] ?? 0) >= Math.max(1, inp.count);
  }
  if ('target' in inp) {
    if (inp.by === 'bolt') {
      return state.turrets?.boltLit?.[inp.target] !== undefined;
    }
    return (state.targetsLit[inp.target] ?? 0) > 0;
  }
  const held = on(state, inp.hold) ? (gs.hold[def.id] ?? 0) + 1 : 0;
  gs.hold[def.id] = held;
  return held >= Math.max(1, inp.ticks);
};

/** The circuits whose edges are watched (their last value is kept). */
const edgeCircuits = (level: LevelDef): string[] =>
  (level.gateSeals ?? []).flatMap((s) =>
    'edges' in s.input ? [s.input.edges] : []
  );

/**
 * Once a tick, after every circuit is published: each intact seal whose
 * input holds snaps (for good); the seal and door circuits follow.
 */
export const stepGateSeals = (state: SimulationState): void => {
  const gs = state.gateSeals;
  const defs = state.level.gateSeals ?? [];
  if (!gs || defs.length === 0) return;
  let snapped = false;
  for (const def of defs) {
    if (gs.broken[def.id] !== undefined) continue;
    if (!inputHolds(state, gs, def)) continue;
    gs.broken[def.id] = state.tick;
    state.events.push(`seal-snap:${def.id}`);
    snapped = true;
  }
  for (const id of edgeCircuits(state.level)) gs.prev[id] = on(state, id);
  for (const def of defs) {
    state.activeSwitches[sealCircuit(def.id)] = gs.broken[def.id] !== undefined;
  }
  const open = defs.every((d) => gs.broken[d.id] !== undefined);
  state.activeSwitches[GATE_SEALS_CIRCUIT] = open;
  if (open && snapped) state.events.push('gate-seals-open');
};

export const sealBroken = (state: SimulationState, id: string): boolean =>
  state.gateSeals?.broken[id] !== undefined;

/** Every seal is broken (the door's circuit). */
export const gateSealsOpen = (state: SimulationState): boolean =>
  (state.level.gateSeals ?? []).every((d) => sealBroken(state, d.id));

/** Whether this segment's beacon has the seals it names. */
export const gateSealsBeaconReady = (state: SimulationState): boolean => {
  const ids = state.level.segments?.[state.segment]?.requires?.seals;
  if (!ids || ids.length === 0) return true;
  return ids.every((id) => sealBroken(state, id));
};

/** How far an intact seal has got (0–1), for its pip; 1 once broken. */
export const sealProgress = (
  state: SimulationState,
  def: GateSealDef
): number => {
  if (sealBroken(state, def.id)) return 1;
  const gs = state.gateSeals;
  const inp = def.input;
  if (!gs) return 0;
  if ('edges' in inp) {
    return Math.min(1, (gs.count[def.id] ?? 0) / Math.max(1, inp.count));
  }
  if ('hold' in inp) {
    return Math.min(1, (gs.hold[def.id] ?? 0) / Math.max(1, inp.ticks));
  }
  if ('all' in inp) {
    const n = inp.all.filter((id) => on(state, id)).length;
    return n / Math.max(1, inp.all.length);
  }
  return 0;
};

/** The circuits a seal listens to. */
export const sealInputIds = (def: GateSealDef): string[] => {
  const inp = def.input;
  if ('switch' in inp) return [inp.switch];
  if ('all' in inp) return [...inp.all];
  if ('edges' in inp) return [inp.edges];
  if ('target' in inp) return [inp.target];
  return [inp.hold];
};

/** Where a circuit's object sits (plate top centre, button, socket…). */
export const circuitPoint = (level: LevelDef, id: string): Point | null => {
  const sw = level.switches.find((s) => s.id === id);
  if (sw) return { x: sw.x + sw.width / 2, y: sw.y };
  const tb = level.timerSwitches?.find((t) => t.id === id);
  if (tb) {
    return tb.mount && tb.mount !== 'floor'
      ? { x: tb.x, y: tb.y }
      : { x: tb.x + (tb.width ?? 40) / 2, y: tb.y };
  }
  const sk = level.sockets?.find((s) => s.id === id);
  if (sk) return { x: sk.x, y: sk.y };
  const t = level.targets?.find((s) => s.id === id);
  if (t) return { x: t.x, y: t.y };
  const lv = level.levers?.find((s) => s.id === id);
  if (lv) return { x: lv.x, y: lv.y };
  return null;
};

/** Where a seal's sigil starts: `from`, else its (first) input's object. */
export const sealSource = (level: LevelDef, def: GateSealDef): Point => {
  if (def.from) return def.from;
  const pts = sealInputIds(def)
    .map((id) => circuitPoint(level, id))
    .filter((p): p is Point => p !== null);
  if (pts.length === 0) return { x: 0, y: 0 };
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const y = Math.min(...pts.map((p) => p.y));
  return { x, y };
};

/**
 * The seal door: the platform on the `'gate-seals'` circuit, or one held
 * by seal circuits only (`controlledBySwitchIds: ['seal:I', …]`), if any.
 */
export const sealDoor = (level: LevelDef) =>
  level.platforms.find((p) => {
    if (p.controlledBySwitchId === GATE_SEALS_CIRCUIT) return true;
    const ids = p.controlledBySwitchIds ?? [];
    return (
      !p.controlledBySwitchId &&
      ids.length > 0 &&
      ids.every((id) => id.startsWith('seal:'))
    );
  }) ?? null;
