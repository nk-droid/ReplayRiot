import { gateSealsBeaconReady } from './gateSeals';
import type { KeyPartDef, LevelDef, Point } from './levels';
import type { ActorState, SimulationState } from './simulation';

/**
 * Key parts (stage 85, `plans/campaign/stages/stage_085.md`): a chrono-key
 * split into shards. Each part works like the chamber's `key`: any actor
 * (the runner or an echo) who touches it collects it for everyone. There
 * can be several, and the exit opens once `exit.requiresKeyParts` of them
 * are held.
 *
 * - **Attached parts** (`attachedTo`): a part tied to a crate (a hanging
 *   cage) keeps its offset from that crate, so it falls, sinks or slides
 *   with it. It is locked in its cage while the crate falls or sinks
 *   (unhung, `vy` ≠ 0): nobody snatches it mid-drop, only once the cage
 *   hangs or rests. A part whose crate is gone stays where it last was.
 * - **Beacons** (`SegmentDef.requires.keyParts`): a Sundial Beacon lights
 *   only once the parts it names are held. Each segment starts with the
 *   parts its earlier beacons named already held: that is the beacon's
 *   snapshot, and since a beacon can't light without them, it's exact.
 *   A part taken early (in a segment whose beacon doesn't name it) isn't
 *   carried; it waits in its place for its own segment.
 * - Pure functions of the run's state, so replays and the server match.
 */

/** An actor collects a part when its centre comes this close (as the key). */
export const KEY_PART_REACH = 34;
const ACTOR_W = 28;
const ACTOR_H = 38;

export type KeyPartState = {
  id: string;
  /** The part's centre (it follows its crate while `offset` is set). */
  x: number;
  y: number;
  taken: boolean;
  /** The crate it rides (`KeyPartDef.attachedTo`). */
  crateId?: string;
  /** Its centre's offset from that crate's top-left. */
  offset?: Point;
};

export type KeyPartsState = { parts: KeyPartState[] };

/** Whether this chamber has key parts at all. */
export const levelUsesKeyParts = (level: LevelDef): boolean =>
  (level.keyParts?.length ?? 0) > 0;

/** The parts an earlier segment's beacon required (held from the start). */
export const keyPartsCarriedInto = (
  level: LevelDef,
  segment: number
): Set<string> => {
  const held = new Set<string>();
  (level.segments ?? []).slice(0, Math.max(0, segment)).forEach((seg) => {
    for (const id of seg.requires?.keyParts ?? []) held.add(id);
  });
  return held;
};

const partState = (
  level: LevelDef,
  def: KeyPartDef,
  held: Set<string>
): KeyPartState => {
  const crate = def.attachedTo
    ? level.crates.find((c) => c.id === def.attachedTo)
    : undefined;
  return {
    id: def.id,
    x: def.x,
    y: def.y,
    taken: held.has(def.id),
    ...(crate
      ? {
          crateId: crate.id,
          offset: { x: def.x - crate.x, y: def.y - crate.y },
        }
      : {}),
  };
};

/** The run's key parts, or null in a chamber without them. */
export const createKeyPartsState = (
  level: LevelDef,
  segment: number
): KeyPartsState | null => {
  if (!levelUsesKeyParts(level)) return null;
  const held = keyPartsCarriedInto(level, segment);
  return {
    parts: (level.keyParts ?? []).map((def) => partState(level, def, held)),
  };
};

/**
 * One tick: attached parts follow their crates, then any living body that
 * reaches a part collects it (`key-part-collected:<id>`).
 */
export const stepKeyParts = (
  state: SimulationState,
  bodies: readonly ActorState[]
): void => {
  const kp = state.keyParts;
  if (!kp) return;
  for (const part of kp.parts) {
    if (part.taken) continue;
    if (part.crateId && part.offset) {
      const crate = state.crates.find((c) => c.id === part.crateId);
      if (crate) {
        part.x = crate.x + part.offset.x;
        part.y = crate.y + part.offset.y;
        // Locked in its falling (or sinking) cage until the cage stops.
        if (!crate.hung && crate.vy !== 0) continue;
      }
    }
    for (const actor of bodies) {
      if (!actor.alive) continue;
      const dx = actor.x + ACTOR_W / 2 - part.x;
      const dy = actor.y + ACTOR_H / 2 - part.y;
      if (dx * dx + dy * dy <= KEY_PART_REACH * KEY_PART_REACH) {
        part.taken = true;
        state.events.push(`key-part-collected:${part.id}`);
        break;
      }
    }
  }
};

/** How many parts are held. */
export const keyPartsTaken = (state: SimulationState): number =>
  state.keyParts?.parts.filter((p) => p.taken).length ?? 0;

/** How many parts the exit wants (0: it doesn't). */
export const keyPartsNeeded = (level: LevelDef): number =>
  Math.max(0, level.exit.requiresKeyParts ?? 0);

/** Whether the exit's key-part lock is satisfied. */
export const keyPartsExitReady = (state: SimulationState): boolean =>
  keyPartsTaken(state) >= keyPartsNeeded(state.level);

/**
 * Whether this segment's beacon has the parts it names (and the gate seals
 * it names are broken, `gateSeals.ts`).
 */
export const keyPartsBeaconReady = (state: SimulationState): boolean => {
  if (!gateSealsBeaconReady(state)) return false;
  const ids = state.level.segments?.[state.segment]?.requires?.keyParts;
  if (!ids || ids.length === 0) return true;
  return ids.every(
    (id) => state.keyParts?.parts.find((p) => p.id === id)?.taken ?? false
  );
};
