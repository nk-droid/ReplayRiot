import type { ChainState } from './chain';
import type { LevelDef, Point, WaterDef } from './levels';
import type { SimulationState } from './simulation';
import { clearWaterTarget, setWaterTarget, waterSurfaceY } from './water';

/**
 * Sluices (`plans/campaign/stages/stage_089.md` "Sluice gate rules",
 * `stage_088.md` "Sluices", `mechanics/environment_objects.md` §3).
 *
 * A sluice is open or shut. Shut, it drives its water's surface toward
 * `levels[0]`; open, toward `levels[1]`, at a fixed speed. While open it is
 * a held switch (`activeSwitches[id]`), so interlocked lock gates are plain
 * switch-controlled platforms wired to it. The water itself is W81's
 * (`water.ts`): a sluice only ever sets its target level.
 *
 * Three drivers:
 * - **Chain-pulled** (`handle`): a brass ring in a slot is a chain target.
 *   It moves only under a reel strong enough for its `weight` (a Light
 *   handle 1, the heavy gate 2), sliding along the slot toward the reelers
 *   until it reaches the slot's end; to everything else it's a Fixed point.
 *   It's open while the ring sits at the end of its slot and a chain is on
 *   it (held or tied). A tied chain holds the ring where it is. With no
 *   chain, or only a slack held one, the ring slides home over
 *   `closeTicks`, stopping where a held chain goes taut, and the sluice
 *   shuts the moment the ring leaves its stop.
 * - **Lever** (`leverId`): open while the lever is 'right' (its circuit on).
 * - **Switch** (`switchId`): open while that circuit is on (a plate held).
 * `invert` flips the lever and switch forms.
 *
 * Pure function of the run state; + − × ÷ and Math.sqrt only.
 */

/** Default slot length (px). */
export const SLUICE_SLOT_PX = 40;
/** Default surface speed (px/s). */
export const SLUICE_RATE_PX_PER_SEC = 60;
/** A released ring slides home over this many ticks (the gate drops shut). */
export const SLUICE_CLOSE_TICKS = 30;
/** A reel never brings the ring closer than this to the hand (chain.ts `CHAIN_MIN_LENGTH`). */
const MIN_LENGTH = 24;
const ACTOR_W = 28;
const ACTOR_H = 38;
const HAND_Y = 19;

export type SluiceDef = {
  /** Also its circuit: `activeSwitches[id]` is on while it's open. */
  id: string;
  /** The water volume it drives (`LevelDef.water`, not time-sand). */
  waterId: string;
  /**
   * Surface y [shut, open]. Default [water.y, water.y + water.height]: full
   * while shut, dry while open (a drain).
   */
  levels?: [number, number];
  /** Surface speed (px/s), default 60. */
  ratePxPerSec?: number;
  /**
   * Ticks for a full swing between the two levels (wins over the rate). A
   * record is keyed by segment id (boss phases); a phase it doesn't name
   * uses its first value.
   */
  drainTicks?: number | Record<string, number>;
  /** Chain-pulled: the ring's rest position in its slot (hookable). */
  handle?: Point;
  /** Slot length (px), default 40. */
  slotPx?: number;
  /** Which way the ring travels as it's pulled: -1 (default) west or up. */
  slotDir?: 1 | -1;
  /** 'x' (default): a level slot; 'y': a vertical one. */
  slotAxis?: 'x' | 'y';
  /** Reel strength it needs: 1 (default, a Light handle), 2 (the heavy gate). */
  weight?: number;
  /** Drawn as a heavy iron gate panel with the ring on it. */
  heavyGate?: boolean;
  /** A released ring slides home over this many ticks (default 30). */
  closeTicks?: number;
  /** Lever form: open while this lever is 'right'. */
  leverId?: string;
  /** Switch form: open while this circuit is on. */
  switchId?: string;
  /** Lever and switch forms: open while it's off instead. */
  invert?: boolean;
  /**
   * Stage 95: a padlock at (x, y). The sluice stays shut whatever its
   * driver does until an actor carrying the chrono-key touches the padlock
   * (the key is used up). `segments`: the phases it's locked in (all).
   */
  requiresKey?: { x: number; y: number; segments?: number[] };
  /**
   * daily-056: a coupling sluice between two volumes. Open, it drives its
   * water toward this volume's live surface (at its rate), so its water
   * follows that one's tide; shut, its water keeps whatever level it has.
   * `levels` then only sets the gauge's range.
   */
  couples?: string;
  /**
   * daily-056: only a chain held in a hand keeps the ring pulled. A tie or
   * a bind on it doesn't: the ring slides home and the sluice shuts.
   */
  heldOnly?: boolean;
};

export type SluiceState = {
  /** How far the ring has been pulled along its slot (0 at rest). */
  pull: number;
  open: boolean;
  /** Tick a reel last moved the ring (it doesn't slide home that tick). */
  reeledTick: number;
  /** Its padlock (`requiresKey`) has been opened with the key. */
  unlocked?: boolean;
};

export type SluiceWorldState = Record<string, SluiceState>;

const waterOf = (level: LevelDef, def: SluiceDef): WaterDef | undefined =>
  (level.water ?? []).find((w) => w.id === def.waterId);

/** `[shut, open]` surface levels, defaults filled in. */
export const sluiceLevels = (
  level: LevelDef,
  def: SluiceDef
): [number, number] => {
  if (def.levels) return def.levels;
  const w = waterOf(level, def);
  return w ? [w.y, w.y + w.height] : [0, 0];
};

/** The surface speed in px per tick (in this segment, for a phased drain). */
export const sluiceRate = (
  level: LevelDef,
  def: SluiceDef,
  segment = 0
): number => {
  const d = def.drainTicks;
  if (d !== undefined) {
    let ticks: number | undefined;
    if (typeof d === 'number') ticks = d;
    else {
      const segId = level.segments?.[segment]?.id ?? '';
      ticks = d[segId] ?? Object.values(d)[0];
    }
    if (ticks !== undefined && ticks > 0) {
      const [shut, open] = sluiceLevels(level, def);
      return Math.abs(open - shut) / ticks;
    }
  }
  return (def.ratePxPerSec ?? SLUICE_RATE_PX_PER_SEC) / 60;
};

const slotLength = (def: SluiceDef): number => def.slotPx ?? SLUICE_SLOT_PX;

/** The unit vector a ring travels as it's pulled. */
const slotUnit = (def: SluiceDef): Point => {
  const dir = def.slotDir ?? -1;
  return def.slotAxis === 'y' ? { x: 0, y: dir } : { x: dir, y: 0 };
};

const ringAt = (def: SluiceDef, pull: number): Point | null => {
  if (!def.handle) return null;
  const u = slotUnit(def);
  return { x: def.handle.x + u.x * pull, y: def.handle.y + u.y * pull };
};

const sluiceDef = (state: SimulationState, id: string): SluiceDef | undefined =>
  (state.level.sluices ?? []).find((s) => s.id === id);

/** A padlocked sluice (`requiresKey`) still locked in this phase. */
export const sluiceLocked = (state: SimulationState, id: string): boolean => {
  const def = sluiceDef(state, id);
  const lock = def?.requiresKey;
  if (!lock || state.sluices?.[id]?.unlocked) return false;
  return !lock.segments || lock.segments.includes(state.segment);
};

/** How near (x, y from your centre) a key carrier opens a padlock. */
const PADLOCK_REACH = { x: 24, y: 30 };

/** The key's carrier touches the padlock: it opens and the key is used up. */
const tryPadlock = (state: SimulationState, def: SluiceDef): void => {
  const lock = def.requiresKey;
  const owner = state.keyCarrier;
  if (!lock || !state.keyCollected || owner === null || owner === undefined) {
    return;
  }
  const a = owner === -1 ? state.player : state.ghosts[owner];
  if (!a?.alive) return;
  const cx = a.x + ACTOR_W / 2;
  const cy = a.y + ACTOR_H / 2;
  if (
    Math.abs(cx - lock.x) > PADLOCK_REACH.x ||
    Math.abs(cy - lock.y) > PADLOCK_REACH.y
  ) {
    return;
  }
  const st = state.sluices?.[def.id];
  if (st) st.unlocked = true;
  state.keyCollected = false;
  state.keyCarrier = null;
  state.keyPosition = null;
  state.events.push(`sluice-unlocked:${def.id}:${owner}`);
};

/** Whether a sluice is open this tick. */
export const sluiceOpen = (state: SimulationState, id: string): boolean =>
  Boolean(state.sluices?.[id]?.open);

/** The ring's point now (a chain target), or null for lever/switch forms. */
export const sluiceRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const def = sluiceDef(state, id);
  const st = state.sluices?.[id];
  return def && st ? ringAt(def, st.pull) : null;
};

/** Every hookable sluice ring this tick. */
export const sluiceRings = (
  state: SimulationState
): Array<{ id: string; x: number; y: number }> => {
  const out: Array<{ id: string; x: number; y: number }> = [];
  for (const def of state.level.sluices ?? []) {
    const p = sluiceRingPoint(state, def.id);
    if (p) out.push({ id: def.id, x: p.x, y: p.y });
  }
  return out;
};

/** The level a sluice's water is heading for now. */
export const sluiceTargetY = (state: SimulationState, id: string): number => {
  const def = sluiceDef(state, id);
  if (!def) return 0;
  // daily-056: an open coupling sluice heads for the other volume's surface;
  // a shut one holds its own.
  if (def.couples !== undefined) {
    const id2 = sluiceOpen(state, id) ? def.couples : def.waterId;
    return waterSurfaceY(state, id2) ?? 0;
  }
  return sluiceLevels(state.level, def)[sluiceOpen(state, id) ? 1 : 0];
};

const driverOn = (state: SimulationState, def: SluiceDef): boolean => {
  if (def.leverId) {
    const on = state.levers[def.leverId]?.state === 'right';
    return def.invert ? !on : on;
  }
  if (def.switchId) {
    const on = Boolean(state.activeSwitches[def.switchId]);
    return def.invert ? !on : on;
  }
  return false;
};

/** Sluice state (null without sluices); publishes each one's circuit. */
export const createSluiceState = (
  level: LevelDef,
  activeSwitches: Record<string, boolean>,
  levers: Record<string, { state: 'right' | 'left' }>
): SluiceWorldState | null => {
  if (!level.sluices?.length) return null;
  const out: SluiceWorldState = {};
  for (const def of level.sluices) {
    let open = false;
    if (def.leverId) {
      const on = levers[def.leverId]?.state === 'right';
      open = def.invert ? !on : on;
    } else if (def.switchId) {
      const on = Boolean(activeSwitches[def.switchId]);
      open = def.invert ? !on : on;
    }
    out[def.id] = { pull: 0, open, reeledTick: -1 };
    activeSwitches[def.id] = open;
  }
  return out;
};

const dist = (a: Point, b: Point): number =>
  Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

/** A chain's holder end: its knot once tied, else its owner's hand. */
const holderPoint = (state: SimulationState, c: ChainState): Point | null => {
  if (c.tie) return { x: c.tie.x, y: c.tie.y };
  const a = c.owner === -1 ? state.player : state.ghosts[c.owner];
  return a ? { x: a.x + ACTOR_W / 2, y: a.y + HAND_Y } : null;
};

const chainsOn = (state: SimulationState, id: string): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.target?.kind === 'sluice' &&
      c.target.id === id
  );

/**
 * The reel on a sluice ring (`chain.ts` `resolveReels`): if the reelers'
 * summed strength reaches its weight and they pull along the slot, the ring
 * slides toward them (at most `stepPx`, never past the slot's end or within
 * 24 px of a hand) and their chains shorten with it. Returns false when it
 * can't move, so the reelers are hauled toward it as to any Fixed point.
 */
export const reelSluice = (
  state: SimulationState,
  id: string,
  reelers: ReadonlyArray<{ c: ChainState; hand: Point }>,
  strength: number,
  stepPx: number
): boolean => {
  const def = sluiceDef(state, id);
  const st = state.sluices?.[id];
  const T = def && st ? ringAt(def, st.pull) : null;
  if (!def || !st || !T) return false;
  const u = slotUnit(def);
  let fx = 0;
  let fy = 0;
  let step = Math.min(stepPx, slotLength(def) - st.pull);
  for (const r of reelers) {
    const d = dist(r.hand, T);
    if (d <= 0) continue;
    fx += (strength * (r.hand.x - T.x)) / d;
    fy += (strength * (r.hand.y - T.y)) / d;
    step = Math.min(step, d - MIN_LENGTH);
    // It stops level with the hand along its slot.
    step = Math.min(step, (r.hand.x - T.x) * u.x + (r.hand.y - T.y) * u.y);
  }
  const net = Math.sqrt(fx * fx + fy * fy);
  const along = fx * u.x + fy * u.y;
  const weight = def.weight ?? 1;
  if (net + 1e-9 < weight) {
    for (const r of reelers) {
      if (r.c.heavyShown) continue;
      r.c.heavyShown = true;
      state.events.push(`chain-heavy:${r.c.owner}:sluice:${id}`);
    }
    return false;
  }
  if (along <= 1e-9 || step <= 1e-9) return false;
  st.pull = Math.min(slotLength(def), st.pull + step);
  st.reeledTick = state.tick;
  if (st.pull >= slotLength(def) - 1e-6) {
    st.pull = slotLength(def);
    state.events.push(`sluice-stop:${id}`);
  }
  const T1 = ringAt(def, st.pull)!;
  for (const r of reelers) {
    r.c.length = Math.max(MIN_LENGTH, Math.min(r.c.length, dist(r.hand, T1)));
  }
  return true;
};

/**
 * The lowest pull a chain on the ring allows (it can't slide home past the
 * point where the chain goes taut), or the current pull if it's already
 * stretched.
 */
const tautPull = (
  def: SluiceDef,
  pull: number,
  H: Point,
  length: number
): number => {
  const R0 = ringAt(def, 0)!;
  const u = slotUnit(def);
  const Dx = R0.x - H.x;
  const Dy = R0.y - H.y;
  const b = Dx * u.x + Dy * u.y;
  const disc = b * b - (Dx * Dx + Dy * Dy) + length * length;
  if (disc < 0) return pull;
  const lo = -b - Math.sqrt(disc);
  return Math.min(pull, lo);
};

/**
 * Once a tick, after the levers: released rings slide home, each sluice
 * decides open or shut, publishes its circuit and sets its water's target.
 */
export const stepSluices = (state: SimulationState): void => {
  const world = state.sluices;
  if (!world) return;
  const { level } = state;
  for (const def of level.sluices ?? []) {
    const st = world[def.id];
    if (!st) continue;
    let open: boolean;
    if (sluiceLocked(state, def.id)) tryPadlock(state, def);
    if (sluiceLocked(state, def.id)) {
      // Padlocked: shut whatever drives it.
      open = false;
    } else if (def.handle) {
      // daily-056: a hand-held sluice ignores ties and binds on its ring.
      const chains = chainsOn(state, def.id).filter(
        (c) => !def.heldOnly || c.phase === 'attached'
      );
      // A tie is a promise: a tied chain holds the ring where it is, even
      // when its knot is a little nearer the ring than the hand was.
      const tied = chains.some((c) => c.phase === 'tied');
      if (st.reeledTick !== state.tick && st.pull > 0 && !tied) {
        const back = slotLength(def) / (def.closeTicks ?? SLUICE_CLOSE_TICKS);
        let next = Math.max(0, st.pull - back);
        for (const c of chains) {
          const H = holderPoint(state, c);
          if (H) next = Math.max(next, tautPull(def, st.pull, H, c.length));
        }
        st.pull = next;
      }
      open = chains.length > 0 && st.pull >= slotLength(def) - 1e-6;
    } else {
      open = driverOn(state, def);
    }
    if (open !== st.open) {
      st.open = open;
      state.events.push(`sluice-${open ? 'open' : 'shut'}:${def.id}`);
    }
    state.activeSwitches[def.id] = open;
    // daily-056: a coupling sluice: open, follow the other volume; shut, hold.
    if (def.couples !== undefined) {
      const source = waterSurfaceY(state, def.couples);
      if (open && source !== null) {
        setWaterTarget(
          state,
          def.waterId,
          source,
          sluiceRate(level, def, state.segment)
        );
      } else {
        clearWaterTarget(state, def.waterId);
      }
      continue;
    }
    const levels = sluiceLevels(level, def);
    setWaterTarget(
      state,
      def.waterId,
      levels[open ? 1 : 0],
      sluiceRate(level, def, state.segment)
    );
  }
};
