import type { ChainState } from './chain';
import { plateBodiesOf } from './heavyCrates';
import type { LevelDef, Point, SwitchDef } from './levels';
import type { CrateState, SimulationState } from './simulation';

/**
 * Crown points (daily-090, `plans/daily/challenges/daily_090.md`): named
 * circuits whose lamps tell what is **held** from what is **kept**, after
 * the beacon rule that a Sundial Beacon keeps the world, not your echoes
 * (`clone_system.md` §6, `vault.ts`).
 *
 * A point is lit while any of its circuits is on (a plate, a bullseye, a
 * lever) or any of its rift fields has its node smothered. It is **kept**
 * while the world alone holds it, with no actor's help:
 * - a plate: crates resting on it weigh it, and so does a counterweight
 *   drawn down onto it that a world-owned chain holds (tied to a post or
 *   ring, or bound to one). Bodies (you, echoes, statues, Stalls) and a
 *   chain still in someone's hand don't count;
 * - a bullseye: only a latched one (a timer runs out);
 * - a lever: its own state (nobody holds it);
 * - a smothered node never is (a Stall, a statue or an echo holds it).
 * Otherwise a lit point is **held**.
 *
 * A beacon may require points kept (`SegmentDef.requires.kept`); a segment
 * starts with the points its earlier beacons kept already kept, for good,
 * which is exact because the beacon can't light without them (the same
 * rule as `gateSeals.ts`). Each point publishes its id as a circuit (on
 * while held or kept), so a door can want several. Every rule reads the
 * run's state once a tick, after every other circuit is published, so a
 * recording matches its replay and the server verifies a clear by
 * replaying it.
 */

export type CrownPointDef = {
  /** Its circuit: on while the point is held or kept. */
  id: string;
  /** The name on its lamp ('Tide'). */
  label: string;
  /** Circuits that light it, any one on: plates, bullseyes, levers. */
  switchIds?: string[];
  /** Rift fields (`LevelDef.riftFields`) whose smothered node lights it. */
  smotheredIds?: string[];
  /** Where its lamp hangs (drawn only). */
  lamp: Point;
};

export type CrownLamp = 'dark' | 'held' | 'kept';

export type CrownState = {
  /** Each point's lamp this tick. */
  lamps: Record<string, CrownLamp>;
  /** Points an earlier beacon kept: kept from the start, for good. */
  carried: string[];
};

/** Tie kinds a world-owned chain ends at (never a body). */
const WORLD_ENDS: ReadonlySet<string> = new Set([
  'post',
  'ring',
  'socket',
  'winch',
]);
/** Half a counterweight block (`chain.ts` COUNTERWEIGHT_SIZE). */
const WEIGHT_HALF = 20;

export const levelUsesCrownPoints = (level: LevelDef): boolean =>
  (level.crownPoints?.length ?? 0) > 0;

/** The points earlier segments' beacons kept (kept from the start). */
export const crownPointsCarriedInto = (
  level: LevelDef,
  segment: number
): string[] => {
  const kept = new Set<string>();
  (level.segments ?? []).slice(0, Math.max(0, segment)).forEach((seg) => {
    for (const id of seg.requires?.kept ?? []) kept.add(id);
  });
  return [...kept];
};

export const createCrownState = (
  level: LevelDef,
  segment: number
): CrownState | null => {
  if (!levelUsesCrownPoints(level)) return null;
  const carried = crownPointsCarriedInto(level, segment);
  const lamps: Record<string, CrownLamp> = {};
  for (const def of level.crownPoints ?? []) {
    lamps[def.id] = carried.includes(def.id) ? 'kept' : 'dark';
  }
  return { lamps, carried };
};

/** A crate resting on a plate (the engine's rule in `simulation.ts`). */
const crateRestsOn = (crate: CrateState, sw: SwitchDef): boolean => {
  if (crate.hung) return false;
  const cx = crate.x + crate.size / 2;
  return (
    cx >= sw.x - 8 &&
    cx <= sw.x + sw.width + 8 &&
    Math.abs(crate.y + crate.size - sw.y) <= 16
  );
};

/** A tied chain whose holder end is the world: a post, ring or socket. */
const worldOwned = (c: ChainState): boolean => {
  if (c.phase !== 'tied' || !c.tie) return false;
  if (c.tie.kind !== 'bind') return WORLD_ENDS.has(c.tie.kind);
  return WORLD_ENDS.has(c.bind?.b.kind ?? '');
};

/** A counterweight drawn down onto the plate and held there by the world. */
const keptWeights = (state: SimulationState, sw: SwitchDef): number => {
  const w = state.chain;
  if (!w) return 0;
  let n = 0;
  for (const def of state.level.counterweights ?? []) {
    const st = w.weights[def.id];
    if (!st) continue;
    const x = st.x ?? def.x;
    const on =
      Math.abs(st.y + WEIGHT_HALF - sw.y) <= 4 &&
      x >= sw.x - 10 &&
      x <= sw.x + sw.width + 10;
    if (!on) continue;
    const held = w.chains.some(
      (c) =>
        c.target?.kind === 'weight' && c.target.id === def.id && worldOwned(c)
    );
    if (held) n += 1;
  }
  return n;
};

/** Whether the world alone keeps this circuit on. */
const circuitKept = (state: SimulationState, id: string): boolean => {
  const { level } = state;
  const sw = level.switches.find((s) => s.id === id);
  if (sw) {
    let load = keptWeights(state, sw);
    for (const c of state.crates) {
      if (crateRestsOn(c, sw)) load += plateBodiesOf(level, c.id);
    }
    return load >= Math.max(1, Math.floor(sw.weight ?? 1));
  }
  const target = (level.targets ?? []).find((t) => t.id === id);
  if (target) {
    return Boolean(target.latch) && (state.targetsLit[id] ?? 0) > 0;
  }
  if ((level.levers ?? []).some((l) => l.id === id)) {
    return Boolean(state.activeSwitches[id]);
  }
  return false;
};

const pointLit = (state: SimulationState, def: CrownPointDef): boolean =>
  (def.switchIds ?? []).some((id) => Boolean(state.activeSwitches[id])) ||
  (def.smotheredIds ?? []).some((id) =>
    Boolean(state.corruption?.smothered[id])
  );

/**
 * Once a tick, after every other circuit is published: each point's lamp
 * (dark, held or kept) and its circuit.
 */
export const stepCrownPoints = (state: SimulationState): void => {
  const cs = state.crown;
  if (!cs) return;
  for (const def of state.level.crownPoints ?? []) {
    const kept =
      cs.carried.includes(def.id) ||
      (def.switchIds ?? []).some((id) => circuitKept(state, id));
    const lamp: CrownLamp = kept
      ? 'kept'
      : pointLit(state, def)
        ? 'held'
        : 'dark';
    if (lamp !== cs.lamps[def.id]) {
      state.events.push(`crown-${lamp}:${def.id}`);
    }
    cs.lamps[def.id] = lamp;
    state.activeSwitches[def.id] = lamp !== 'dark';
  }
};

/** A point's lamp now. */
export const crownLamp = (state: SimulationState, id: string): CrownLamp =>
  state.crown?.lamps[id] ?? 'dark';

/** Whether this segment's beacon has the points it needs kept. */
export const crownBeaconReady = (state: SimulationState): boolean => {
  const ids = state.level.segments?.[state.segment]?.requires?.kept;
  if (!ids || ids.length === 0) return true;
  return ids.every((id) => crownLamp(state, id) === 'kept');
};
