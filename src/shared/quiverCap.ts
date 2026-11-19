import { ARROW_CYCLE } from './anchorArrow';
import type { LevelDef } from './levels';
import type { ArrowKind, BowState, SimulationState } from './simulation';

/**
 * The single-arrow quiver cap (stage 145, `plans/campaign/stages/
 * stage_145.md`): `quiver: { ..., total: 1, types: 'any-owned' }`. Each
 * actor holds at most `total` arrows at once, of no fixed kind: SWAP picks
 * the kind among the kinds the chamber owns (count > 0 in its `quiver`),
 * and FIRE spends one. You and every echo alike (recording = replay).
 *
 * - **Spawn:** exactly `total` arrows, nocked on the first owned kind. A
 *   Satchel `spare-quiver` can't raise it (`capBow` clamps `freshBow`).
 * - **State:** `bow.capLeft` holds the arrows left, and every owned kind's
 *   count mirrors it (unowned kinds are 0), so `bow[kind] > 0` still means
 *   "can fire this kind": `nextArrowKind`, `stepBow` and the presets `fire`
 *   waypoint work unchanged.
 * - **Never above the cap:** whatever changes a count (a shot, a pickup, a
 *   rack, an altar, a pickpocket) moves `capLeft` by the net change, clamped
 *   to 0..total, and the counts are mirrored again (`syncQuiverCap`, run
 *   after every `stepBow` and once a tick after racks). A capped actor with
 *   a full quiver leaves a pickup lying (`quiverHasRoom`); a rack refills it
 *   to `total` once per peg (`racks.ts`).
 *
 * Pure state on each actor's bow, so the server replays it exactly.
 */

/** The chamber's cap (arrows held at once), or null when it has none. */
export const quiverCap = (level: Pick<LevelDef, 'quiver'>): number | null => {
  const t = level.quiver?.total;
  return typeof t === 'number' ? Math.max(0, Math.floor(t)) : null;
};

export const quiverCapped = (level: Pick<LevelDef, 'quiver'>): boolean =>
  quiverCap(level) !== null;

/** The kinds SWAP may nock under a cap, in SWAP order. */
export const ownedArrowKinds = (
  level: Pick<LevelDef, 'quiver'>
): ArrowKind[] => {
  const q = level.quiver;
  return q ? ARROW_CYCLE.filter((k) => (q[k] ?? 0) > 0) : [];
};

/** A capped bow's arrows after any unsynced change to its counts. */
const capHeld = (cap: number, owned: ArrowKind[], bow: BowState): number => {
  const before = bow.capLeft ?? cap;
  let delta = 0;
  for (const k of ARROW_CYCLE)
    delta += bow[k] - (owned.includes(k) ? before : 0);
  return Math.max(0, Math.min(cap, before + delta));
};

/** Arrows an actor holds (all kinds together; capped or not). */
export const quiverHeld = (
  level: Pick<LevelDef, 'quiver'>,
  bow: BowState
): number => {
  const cap = quiverCap(level);
  if (cap === null) {
    return ARROW_CYCLE.reduce((sum, k) => sum + bow[k], 0);
  }
  return capHeld(cap, ownedArrowKinds(level), bow);
};

/** Whether a bow may take one more arrow (always, without a cap). */
export const quiverHasRoom = (
  level: Pick<LevelDef, 'quiver'>,
  bow: BowState
): boolean => {
  const cap = quiverCap(level);
  return cap === null || quiverHeld(level, bow) < cap;
};

/** Mirrors `left` arrows onto every owned kind (a capped bow only). */
const setCapLeft = (owned: ArrowKind[], bow: BowState, left: number): void => {
  for (const k of ARROW_CYCLE) bow[k] = owned.includes(k) ? left : 0;
  bow.capLeft = left;
  if (!owned.includes(bow.nocked)) bow.nocked = owned[0] ?? 'stun';
};

/**
 * Re-balances a capped bow after anything changed its counts: `capLeft`
 * moves by the net change (clamped to the cap) and every owned kind
 * mirrors it. No-op without a cap.
 */
export const syncQuiverCap = (
  level: Pick<LevelDef, 'quiver'>,
  bow: BowState
): void => {
  const cap = quiverCap(level);
  if (cap === null) return;
  const owned = ownedArrowKinds(level);
  setCapLeft(owned, bow, capHeld(cap, owned, bow));
};

/** A fresh bow under the cap: exactly `total` arrows (spawn). */
export const capBow = (
  level: Pick<LevelDef, 'quiver'>,
  bow: BowState
): BowState => {
  const cap = quiverCap(level);
  if (cap === null) return bow;
  const owned = ownedArrowKinds(level);
  bow.nocked = owned[0] ?? 'stun';
  setCapLeft(owned, bow, cap);
  return bow;
};

/** Refills a capped bow to `to` (at most the cap). True if it gained. */
export const refillQuiverCap = (
  level: Pick<LevelDef, 'quiver'>,
  bow: BowState,
  to: number
): boolean => {
  const cap = quiverCap(level);
  if (cap === null) return false;
  const owned = ownedArrowKinds(level);
  const held = capHeld(cap, owned, bow);
  const want = Math.min(cap, Math.max(0, to));
  if (held >= want) {
    setCapLeft(owned, bow, held);
    return false;
  }
  setCapLeft(owned, bow, want);
  return true;
};

/** Once a tick (after racks): every actor's capped bow is re-balanced. */
export const stepQuiverCaps = (state: SimulationState): void => {
  if (!quiverCapped(state.level)) return;
  for (const a of [state.player, ...state.ghosts]) {
    if (a.bow) syncQuiverCap(state.level, a.bow);
  }
};
