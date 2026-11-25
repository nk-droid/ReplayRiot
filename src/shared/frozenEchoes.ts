import { INPUT_LEFT, INPUT_NONE, INPUT_RIGHT, type InputBitmask } from './api';
import { moverTopLeft } from './fields';
import type { LevelDef, PlatformDef, Point, SwitchDef } from './levels';
import type { ActorState, ShotState, SimulationState } from './simulation';

/**
 * Frozen echoes (stage 148, the Kneeling Keeper): a scripted stage figure,
 * a discarded echo held in Stall with a short memory it never finished
 * (`plans/campaign/stages/stage_148.md`, Implementation Notes).
 *
 * - **Frozen** it is a Stall-state body: a 28 × 38 stone block in the
 *   platform list (`frozen-<id>`, like a stalled echo's `stall-<i>`), pinned
 *   to the mover deck it kneels on (`riding`), carrying whoever stands on
 *   it. It weighs a plate as one body.
 * - **Freed** once by what its `purifiedBy` lists: a Resonance arrow on its
 *   box, a sanctum bell's pulse reaching its centre, or 30 consecutive ticks
 *   with its centre in a lit clarity lamp cone (the echo rules). From the
 *   next tick it plays its recording once, from wherever it is, with the
 *   echo body's physics (`stepActorPhysics` through a hook), carried by any
 *   deck under its feet; then it stands for good. Walking it is intangible
 *   to bodies; standing its head is a one-way top like an echo's.
 * - It is **not an echo**: no slot, no `ghosts` entry, no recording clock,
 *   no strain, snag or hazard reads it, and it can't be re-frozen. Every
 *   rule reads the run's own state, so the server replays it exactly.
 */

/** The actor box (`simulation.ts` ACTOR_WIDTH / ACTOR_HEIGHT). */
const ACTOR_W = 28;
const ACTOR_H = 38;
/** Lit-cone ticks that free it (`simulation.ts` LAMP_PURIFY_TICKS). */
export const FROZEN_LAMP_TICKS = 30;
/** The one-way top a standing (freed) echo offers (px tall). */
const STANDING_TOP_H = 8;

export type FrozenEchoSource = 'resonance' | 'bell' | 'lamp';

/** What a frozen echo plays once freed: `ticks` of one held input. */
export type FrozenRecordingDef = {
  ticks: number;
  /** A direction to hold, or a raw `InputBitmask` (jump bits included). */
  input: 'right' | 'left' | 'none' | InputBitmask;
};

export type FrozenEchoDef = {
  id: string;
  /**
   * The mover it kneels on: centred on the deck at tick 0 (plus `offsetX`)
   * and pinned to it while frozen.
   */
  riding?: string;
  /** Where it kneels when not riding: left x, floor y (like `spawnOn`). */
  at?: Point;
  /** px from the deck's centre (riding only). */
  offsetX?: number;
  facing?: 1 | -1;
  recording: FrozenRecordingDef;
  purifiedBy: readonly FrozenEchoSource[];
  /** Weighs plates as one body in every phase (default true). */
  countsAsBody?: boolean;
};

export type FrozenEchoPhase = 'frozen' | 'walking' | 'standing';

export type FrozenEchoState = {
  id: string;
  /** Its echo body (stepped by the actor physics once freed). */
  body: ActorState;
  phase: FrozenEchoPhase;
  /** Recording ticks played since it was freed. */
  clock: number;
  /** Consecutive ticks its centre has been in a lit lamp cone. */
  lampTicks: number;
  /** The tick it was freed (-1 while frozen), and by what. */
  freedAt: number;
  freedBy: '' | FrozenEchoSource;
  /** Each mover's deck as it last saw them (it rides by the difference). */
  decks: Record<string, Point>;
};

export const frozenEchoDef = (
  level: LevelDef,
  id: string
): FrozenEchoDef | undefined => level.frozenEchoes?.find((d) => d.id === id);

export const frozenEchoById = (
  state: SimulationState,
  id: string
): FrozenEchoState | undefined =>
  state.frozenEchoes?.find((fe) => fe.id === id);

/** The platform id of a frozen echo's block (or a standing one's top). */
export const frozenPlatformId = (id: string): string => `frozen-${id}`;

/**
 * The frozen echoes of a level, kneeling where they start: on their deck's
 * centre at tick 0, or at `at`. `makeBody` builds the echo body (the
 * simulation's own actor factory).
 */
export const createFrozenEchoes = (
  level: LevelDef,
  makeBody: (id: string, at: Point) => ActorState
): FrozenEchoState[] | null => {
  const defs = level.frozenEchoes ?? [];
  if (defs.length === 0) return null;
  const decks: Record<string, Point> = {};
  for (const m of level.movers ?? []) decks[m.id] = moverTopLeft(m, 0);
  return defs.map((def) => {
    const mover = (level.movers ?? []).find((m) => m.id === def.riding);
    const deck = mover ? decks[mover.id] : undefined;
    const at: Point =
      mover && deck
        ? {
            x: deck.x + mover.width / 2 - ACTOR_W / 2 + (def.offsetX ?? 0),
            y: deck.y - ACTOR_H,
          }
        : { x: def.at?.x ?? 0, y: (def.at?.y ?? 0) - ACTOR_H };
    const body = makeBody(frozenPlatformId(def.id), at);
    body.facing = def.facing ?? 1;
    body.onGround = true;
    body.groundId = mover ? mover.id : '';
    return {
      id: def.id,
      body,
      phase: 'frozen',
      clock: 0,
      lampTicks: 0,
      freedAt: -1,
      freedBy: '',
      decks: { ...decks },
    };
  });
};

/** The input it plays on a recording tick. */
const recordingInput = (rec: FrozenRecordingDef): InputBitmask =>
  rec.input === 'right'
    ? INPUT_RIGHT
    : rec.input === 'left'
      ? INPUT_LEFT
      : rec.input === 'none'
        ? INPUT_NONE
        : rec.input;

/**
 * Frees a frozen echo (once): it plays its recording from the next tick,
 * resuming as a purified Stall does (a kneeling one has no fall to finish).
 */
export const freeFrozenEcho = (
  state: SimulationState,
  fe: FrozenEchoState,
  by: FrozenEchoSource
): void => {
  if (fe.phase !== 'frozen') return;
  const def = frozenEchoDef(state.level, fe.id);
  fe.phase = (def?.recording.ticks ?? 0) > 0 ? 'walking' : 'standing';
  fe.clock = 0;
  fe.lampTicks = 0;
  fe.freedAt = state.tick;
  fe.freedBy = by;
  fe.body.vx = 0;
  fe.body.vy = 0;
  state.events.push(`frozen-freed:${fe.id}:${by}`);
};

/** Whether a source can free this one. */
const freedBy = (
  state: SimulationState,
  fe: FrozenEchoState,
  by: FrozenEchoSource
): boolean =>
  fe.phase === 'frozen' &&
  Boolean(frozenEchoDef(state.level, fe.id)?.purifiedBy.includes(by));

/**
 * The frozen echoes' turn, once the movers have moved and before anyone
 * else steps: each rides the deck under it (pinned to `riding` while
 * frozen), a freed one plays a tick of its recording (or stands) through
 * `stepBody` (the echo body's physics against the echoes' platforms), and
 * whoever stands on a frozen or standing one moves with it.
 */
export const stepFrozenEchoes = (
  state: SimulationState,
  stepBody: (body: ActorState, input: InputBitmask) => void
): void => {
  for (const fe of state.frozenEchoes ?? []) {
    const def = frozenEchoDef(state.level, fe.id);
    if (!def) continue;
    const b = fe.body;
    const x0 = b.x;
    const y0 = b.y;
    const deckId = fe.phase === 'frozen' ? (def.riding ?? '') : b.groundId;
    const was = fe.decks[deckId];
    const now = state.movers[deckId];
    if (was && now) {
      b.x += now.x - was.x;
      b.y += now.y - was.y;
    }
    for (const id of Object.keys(fe.decks)) {
      const p = state.movers[id];
      if (p) fe.decks[id] = { x: p.x, y: p.y };
    }
    b.prevX = x0;
    if (fe.phase !== 'frozen') {
      const walking = fe.phase === 'walking';
      stepBody(b, walking ? recordingInput(def.recording) : INPUT_NONE);
      if (walking) {
        fe.clock += 1;
        if (fe.clock >= def.recording.ticks) {
          fe.phase = 'standing';
          state.events.push(`frozen-stood:${fe.id}`);
        }
      }
    }
    // Riders move with a frozen block or a standing top (not a walker).
    if (fe.phase === 'walking') continue;
    const dx = b.x - x0;
    const dy = b.y - y0;
    if (dx === 0 && dy === 0) continue;
    const pid = frozenPlatformId(fe.id);
    for (const a of [state.player, ...state.ghosts]) {
      if (a.alive && a.groundId === pid) {
        a.x += dx;
        a.y += dy;
      }
    }
  }
};

/**
 * Its place in the world this tick: a frozen one is a stone block (solid
 * on every side, like a stall), a standing one a one-way top over its head,
 * a walking one nothing.
 */
export const frozenEchoPlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (const fe of state.frozenEchoes ?? []) {
    if (fe.phase === 'walking') continue;
    const frozen = fe.phase === 'frozen';
    out.push({
      id: frozenPlatformId(fe.id),
      x: fe.body.x,
      y: fe.body.y,
      width: ACTOR_W,
      height: frozen ? ACTOR_H : STANDING_TOP_H,
      style: frozen ? 'stone' : 'ledge',
    });
  }
  return out;
};

/** The actor plate rule (`simulation.ts` `onSwitchGeometry`). */
const onPlate = (b: ActorState, sw: SwitchDef): boolean => {
  const cx = b.x + ACTOR_W / 2;
  return (
    cx >= sw.x - 10 &&
    cx <= sw.x + sw.width + 10 &&
    Math.abs(b.y + ACTOR_H - sw.y) <= 18
  );
};

/**
 * Bodies it adds to a plate: one each (`countsAsBody`, default on). Not on
 * block, feral or tether plates; on a stone-only press plate only frozen.
 */
export const frozenEchoLoad = (
  state: SimulationState,
  sw: SwitchDef,
  stoneOnly: boolean
): number => {
  if (
    sw.blocksOnly ||
    sw.feralOnly ||
    sw.loopOnly ||
    sw.mirrorOnly ||
    sw.tetherPlate
  ) {
    return 0;
  }
  let load = 0;
  for (const fe of state.frozenEchoes ?? []) {
    const def = frozenEchoDef(state.level, fe.id);
    if (def?.countsAsBody === false) continue;
    if (stoneOnly && fe.phase !== 'frozen') continue;
    if (sw.bellows && fe.phase !== 'frozen' && !fe.body.onGround) continue;
    if (onPlate(fe.body, sw)) load += 1;
  }
  return load;
};

/**
 * A bow arrow at (x, y) meeting a frozen one: Resonance frees it (if it
 * lists `resonance`); any other arrow is spent on it, as on a corrupted
 * echo. A freed one lets arrows pass. True when the arrow is done.
 */
export const frozenEchoShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  for (const fe of state.frozenEchoes ?? []) {
    if (fe.phase !== 'frozen') continue;
    const b = fe.body;
    if (x <= b.x || x >= b.x + ACTOR_W || y <= b.y || y >= b.y + ACTOR_H) {
      continue;
    }
    if (shot.kind === 'resonance' && freedBy(state, fe, 'resonance')) {
      freeFrozenEcho(state, fe, 'resonance');
    } else {
      state.events.push(`frozen-shot:${fe.id}:${shot.kind}`);
    }
    return true;
  }
  return false;
};

/** A sanctum bell's pulse from (x, y), radius r, frees those it reaches. */
export const frozenEchoBellPulse = (
  state: SimulationState,
  x: number,
  y: number,
  r: number
): void => {
  for (const fe of state.frozenEchoes ?? []) {
    if (!freedBy(state, fe, 'bell')) continue;
    const dx = fe.body.x + ACTOR_W / 2 - x;
    const dy = fe.body.y + ACTOR_H / 2 - y;
    if (dx * dx + dy * dy <= r * r) freeFrozenEcho(state, fe, 'bell');
  }
};

/**
 * Lamps: 30 consecutive ticks with its centre in a lit cone free it (the
 * echoes' count rule). `lit` says whether a point is in any lit cone.
 */
export const frozenEchoLamps = (
  state: SimulationState,
  lit: (x: number, y: number) => boolean
): void => {
  for (const fe of state.frozenEchoes ?? []) {
    if (!freedBy(state, fe, 'lamp')) {
      fe.lampTicks = 0;
      continue;
    }
    const inside = lit(fe.body.x + ACTOR_W / 2, fe.body.y + ACTOR_H / 2);
    fe.lampTicks = inside ? fe.lampTicks + 1 : 0;
    if (fe.lampTicks >= FROZEN_LAMP_TICKS) freeFrozenEcho(state, fe, 'lamp');
  }
};

/** The plate whose rule a body standing at (x, feetY) would meet, if any. */
export const plateUnder = (
  level: LevelDef,
  x: number,
  feetY: number
): SwitchDef | undefined =>
  level.switches.find(
    (sw) =>
      x + ACTOR_W / 2 >= sw.x - 10 &&
      x + ACTOR_W / 2 <= sw.x + sw.width + 10 &&
      Math.abs(feetY - sw.y) <= 18
  );

export type FrozenEchoPreview = {
  /** Its feet (centre x, bottom y) after each tick of the walk. */
  path: Point[];
  end: Point;
  /** The plate it would stop on, if any. */
  onPlate: string | null;
};

/**
 * The memory-line: where a frozen echo would walk if an arrow freed it on
 * the next tick. A copy of the world (you idle) is stepped a tick, the copy
 * of it freed, then stepped through its recording, so the line is exactly
 * what the rules will do unless something else changes meanwhile. `step`
 * is `stepSimulation` with no input (passed in: this module can't import
 * the simulation). Display and tests only; no rule reads it.
 */
export const frozenEchoPreview = (
  state: SimulationState,
  id: string,
  step: (sim: SimulationState) => void
): FrozenEchoPreview | null => {
  const def = frozenEchoDef(state.level, id);
  const live = frozenEchoById(state, id);
  if (!def || live?.phase !== 'frozen' || state.status !== 'running') {
    return null;
  }
  let ahead: SimulationState;
  try {
    ahead = structuredClone(state);
  } catch {
    return null;
  }
  step(ahead);
  const fe = frozenEchoById(ahead, id);
  // Freed by that very step (an arrow already in flight): the same walk.
  if (!fe || (fe.phase !== 'frozen' && fe.clock > 0)) return null;
  freeFrozenEcho(ahead, fe, 'resonance');
  const feet = (): Point => ({
    x: fe.body.x + ACTOR_W / 2,
    y: fe.body.y + ACTOR_H,
  });
  const path: Point[] = [feet()];
  for (let k = 0; k < def.recording.ticks; k += 1) {
    if (ahead.status !== 'running') break;
    step(ahead);
    path.push(feet());
  }
  const end = path[path.length - 1]!;
  const plate = plateUnder(ahead.level, fe.body.x, end.y);
  return { path, end, onPlate: plate?.id ?? null };
};
