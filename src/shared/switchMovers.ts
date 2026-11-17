import type { MoverDef, Point } from './levels';

/**
 * Switch-driven movers (`MoverDef.mode: 'onSwitch'`, stage 32): a gear
 * platform that advances along its `path` at `speed` px/s while its circuit
 * `switchId` is on (a held plate, a lever armed right, a lit bullseye),
 * holds at the path's end, and runs back toward the start at the same speed
 * the moment the circuit drops. It reads last tick's switches, like a lift.
 *
 * Unlike `orbit` and `pingpong` movers its position isn't a function of the
 * tick: how far it has travelled is run state (`SimulationState.moverTravel`),
 * stepped once a tick in a fixed order, so replays land on the same frames.
 * Path points are the deck's centre, as for `pingpong`.
 */

/** One switch-driven mover's progress along its path (px from the start). */
export type SwitchMoverState = {
  travel: number;
  /** Where it was at the start of this tick (carts carry crates by the difference). */
  prevTravel: number;
};

/** Total length of a path (px). */
export const moverPathLength = (path: readonly Point[]): number => {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    total += Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
  }
  return total;
};

/** The point `d` px along a path, clamped to its ends. */
export const pointAlongPath = (path: readonly Point[], d: number): Point => {
  const first = path[0] ?? { x: 0, y: 0 };
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = Math.sqrt(
      (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)
    );
    if (left <= len || i === path.length - 1) {
      const f = len > 0 ? Math.min(1, left / len) : 1;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    left -= len;
  }
  return first;
};

/** The stretch of a path from its start to `d` px along it (for drawing). */
export const pathUpTo = (path: readonly Point[], d: number): Point[] => {
  const out: Point[] = path.length > 0 ? [path[0]!] : [];
  let left = d;
  for (let i = 1; i < path.length && left > 0; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = Math.sqrt(
      (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)
    );
    if (left >= len) {
      out.push(b);
    } else if (len > 0) {
      out.push({
        x: a.x + ((b.x - a.x) * left) / len,
        y: a.y + ((b.y - a.y) * left) / len,
      });
    }
    left -= len;
  }
  return out;
};

/** A switch-driven mover's deck (top-left) after `travel` px. */
export const switchMoverTopLeft = (def: MoverDef, travel: number): Point => {
  const c = pointAlongPath(def.path ?? [], travel);
  return { x: c.x - def.width / 2, y: c.y - def.height / 2 };
};

/** Its travel a tick later: out toward the end while on, home while off. */
export const nextSwitchTravel = (
  def: MoverDef,
  travel: number,
  active: boolean
): number => {
  const total = moverPathLength(def.path ?? []);
  const step = Math.max(0, def.speed ?? 0) / 60;
  return active ? Math.min(total, travel + step) : Math.max(0, travel - step);
};

/** The run state a switch-driven mover reads and writes. */
type MoverRunState = {
  activeSwitches: Record<string, boolean>;
  events: string[];
  moverTravel?: Record<string, SwitchMoverState>;
};

/**
 * Advances one switch-driven mover a tick and returns its new deck. Events:
 * `mover-out` (leaves home), `mover-end` (reaches the end), `mover-home`.
 */
export const stepSwitchMover = (state: MoverRunState, def: MoverDef): Point => {
  const all = (state.moverTravel ??= {});
  const st = (all[def.id] ??= { travel: 0, prevTravel: 0 });
  const was = st.travel;
  const active = Boolean(state.activeSwitches[def.switchId ?? '']);
  const now = nextSwitchTravel(def, was, active);
  st.prevTravel = was;
  st.travel = now;
  if (now !== was) {
    if (was === 0) state.events.push(`mover-out:${def.id}`);
    if (now === 0) state.events.push(`mover-home:${def.id}`);
    else if (now >= moverPathLength(def.path ?? []))
      state.events.push(`mover-end:${def.id}`);
  }
  return switchMoverTopLeft(def, now);
};

/** Its deck at the start and the end of this tick (for carts). */
export const switchMoverDecks = (
  def: MoverDef,
  st: SwitchMoverState | undefined
): { from: Point; to: Point } => ({
  from: switchMoverTopLeft(def, st?.prevTravel ?? 0),
  to: switchMoverTopLeft(def, st?.travel ?? 0),
});

/** How far out it is (0 home … 1 at the end), for drawing. */
export const switchMoverProgress = (
  def: MoverDef,
  st: SwitchMoverState | undefined
): number => {
  const total = moverPathLength(def.path ?? []);
  return total > 0 ? Math.min(1, (st?.travel ?? 0) / total) : 0;
};
