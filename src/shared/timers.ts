import type { LevelDef, PlatformDef, Point } from './levels';
import type { ShotState, SimulationState } from './simulation';

/**
 * Timer switches: hourglass buttons (`plans/mechanics/environment_objects.md`
 * §2, stage 52). A press turns the hourglass over and holds its circuit
 * (`activeSwitches[id]`) for `durationTicks` (300 = 5 s) while its sand
 * drains. Pure functions of the run's state, stepped once per 60 Hz tick.
 *
 * - A press sets the time left to the full duration: a second press while it
 *   runs refills it. A body resting on a floor button presses it every tick,
 *   so it stays full until the body steps off and then runs 5 s.
 * - Bodies: you, echoes, statues, resting crates, and an enemy only while
 *   it sleeps (a dozing or stunned sentinel, a stunned mite). An awake enemy
 *   never presses one.
 * - Arrows press wall and slit buttons, never floor buttons: a floor button
 *   sits flush in the floor and bow arrows only fly level or up, so a body
 *   has to land on it. A button in an **arrow slit** takes only arrows
 *   flying along the slit's line (within
 *   `SLIT_TOLERANCE` px of it, measured along the floor for a 45° slit): an
 *   arrow on any other line snaps on the stone, and so does every arrow
 *   while the slit's shutter (`shutterId`, a platform) is shut.
 */

/** Ticks a press holds the circuit unless the button sets its own (5 s). */
export const TIMER_TICKS = 300;
/** A floor button's width unless it sets its own. */
export const TIMER_BUTTON_WIDTH = 40;
/** Half size of a wall or slit button's face, for arrows. */
export const TIMER_HIT_HALF = 12;
/**
 * How far off a slit's line an arrow may fly and still go in. For a 45° slit
 * it's measured along the floor: a shooter standing within 10 px of the
 * painted mark hits it. For a level slit it's height.
 */
export const SLIT_TOLERANCE = 10;
/** A floor button's face, for bodies standing on it (px each side). */
const FLOOR_SLACK = 4;

const ACTOR_W = 28;
const ACTOR_H = 38;

/**
 * Which way a slit opens: `down-left` takes 45° arrows flying up and to the
 * right (shot from below on its left), `down-right` those flying up and to
 * the left, `left` level arrows flying right, `right` level arrows flying
 * left.
 */
export type SlitDir = 'down-left' | 'down-right' | 'left' | 'right';

export type TimerSwitchDef = {
  id: string;
  /** Floor buttons: left edge. Wall and slit buttons: the face's centre. */
  x: number;
  /** Floor buttons: the floor's top (it sits flush). Wall and slit: the centre. */
  y: number;
  /** Floor buttons only (default 40). */
  width?: number;
  /** Ticks each press holds the circuit (default 300). */
  durationTicks?: number;
  /**
   * `floor` (default): pressed by bodies standing on it (not arrows).
   * `wall`: pressed by any arrow. `slit`: only by arrows along `slitDir`.
   */
  mount?: 'floor' | 'wall' | 'slit';
  slitDir?: SlitDir;
  /** A platform shutting the slit: while it's solid, arrows snap on it. */
  shutterId?: string;
  /** Painted archer's marks (drawn only): a shooter's centre x on a floor y. */
  marks?: Point[];
};

/** Each timer's sand: ticks left, and whether a body held it last tick. */
export type TimerState = { left: number; held: boolean };

export const timerDuration = (def: TimerSwitchDef): number =>
  Math.max(1, Math.floor(def.durationTicks ?? TIMER_TICKS));

export const timerWidth = (def: TimerSwitchDef): number =>
  def.width ?? TIMER_BUTTON_WIDTH;

const timerStates = (state: SimulationState): Record<string, TimerState> => {
  if (!state.timers) {
    state.timers = {};
    for (const def of state.level.timerSwitches ?? []) {
      state.timers[def.id] = { left: 0, held: false };
    }
  }
  return state.timers;
};

/** Ticks of sand left in a timer (0 while it's off). */
export const timerLeft = (state: SimulationState, id: string): number =>
  state.timers?.[id]?.left ?? 0;

/** Whether a chamber has any timer switches. */
export const levelHasTimers = (level: LevelDef): boolean =>
  Boolean(level.timerSwitches?.length);

/** Where a shooter's centre stands on a floor at `floorY` to hit a slit (45° or level). */
export const slitMark = (def: TimerSwitchDef, floorY: number): Point => {
  const hand = floorY - ACTOR_H / 2;
  const rise = hand - def.y;
  if (def.slitDir === 'down-right') return { x: def.x + rise, y: floorY };
  if (def.slitDir === 'left') return { x: def.x - 40, y: floorY };
  if (def.slitDir === 'right') return { x: def.x + 40, y: floorY };
  return { x: def.x - rise, y: floorY };
};

const press = (
  state: SimulationState,
  def: TimerSwitchDef,
  st: TimerState
): void => {
  if (st.left === 0) state.events.push(`timer-on:${def.id}`);
  st.left = timerDuration(def);
  state.activeSwitches[def.id] = true;
};

/**
 * An arrow at (x, y) this substep: presses the button it reaches, or snaps
 * on a slit it doesn't line up with (or whose shutter is shut). Returns
 * whether the arrow is spent.
 */
export const timerShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  solidPlatforms: PlatformDef[]
): boolean => {
  const defs = state.level.timerSwitches;
  if (!defs?.length) return false;
  for (const def of defs) {
    const mount = def.mount ?? 'floor';
    if (mount === 'floor') continue;
    if (
      Math.abs(x - def.x) > TIMER_HIT_HALF ||
      Math.abs(y - def.y) > TIMER_HIT_HALF
    ) {
      continue;
    }
    const st = timerStates(state)[def.id];
    if (!st) continue;
    if (mount === 'slit' && !slitTakes(def, shot, x, y, solidPlatforms)) {
      state.events.push(`timer-snap:${def.id}`);
      state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
      return true;
    }
    press(state, def, st);
    state.events.push(`timer-shot:${def.id}`);
    return true;
  }
  return false;
};

/** Whether a slit lets this arrow in: open, the right way, on its line. */
const slitTakes = (
  def: TimerSwitchDef,
  shot: ShotState,
  x: number,
  y: number,
  solidPlatforms: PlatformDef[]
): boolean => {
  if (def.shutterId && solidPlatforms.some((p) => p.id === def.shutterId)) {
    return false;
  }
  const dx = x - def.x;
  const dy = y - def.y;
  switch (def.slitDir ?? 'down-left') {
    case 'down-left':
      return shot.vx > 0 && shot.vy < 0 && Math.abs(dx + dy) <= SLIT_TOLERANCE;
    case 'down-right':
      return shot.vx < 0 && shot.vy < 0 && Math.abs(dx - dy) <= SLIT_TOLERANCE;
    case 'left':
      return shot.vx > 0 && shot.vy === 0 && Math.abs(dy) <= SLIT_TOLERANCE;
    case 'right':
      return shot.vx < 0 && shot.vy === 0 && Math.abs(dy) <= SLIT_TOLERANCE;
    default:
      return false;
  }
};

/** Whether a box standing with its bottom at `bottom` rests on a floor button. */
const restsOn = (
  def: TimerSwitchDef,
  centerX: number,
  bottom: number
): boolean =>
  centerX >= def.x - FLOOR_SLACK &&
  centerX <= def.x + timerWidth(def) + FLOOR_SLACK &&
  Math.abs(bottom - def.y) <= 2;

/** Whether a body (or a sleeping enemy) rests on a floor button now. */
const bodyOn = (state: SimulationState, def: TimerSwitchDef): boolean => {
  for (const a of [state.player, ...state.ghosts]) {
    const standing = a.alive ? a.onGround : a.fate === 'petrified';
    if (standing && restsOn(def, a.x + ACTOR_W / 2, a.y + ACTOR_H)) {
      return true;
    }
  }
  for (const c of state.crates) {
    if (c.vy === 0 && restsOn(def, c.x + c.size / 2, c.y + c.size)) {
      return true;
    }
  }
  for (const sen of state.sentinels) {
    if (sen.stunTicks <= 0 || sen.leap || sen.chained?.gone) continue;
    if (
      sen.x >= def.x - FLOOR_SLACK &&
      sen.x <= def.x + timerWidth(def) + FLOOR_SLACK &&
      Math.abs(sen.y + sen.radius - def.y) <= 16
    ) {
      return true;
    }
  }
  for (const m of state.mites) {
    if (m.mode === 'stunned' && restsOn(def, m.x, m.y)) return true;
  }
  return false;
};

/**
 * Bodies resting on floor buttons press them, the sand runs down, and each
 * timer publishes its circuit. Runs once a tick after the plates.
 */
export const stepTimers = (state: SimulationState): void => {
  const defs = state.level.timerSwitches;
  if (!defs?.length) return;
  const states = timerStates(state);
  for (const def of defs) {
    const st = states[def.id];
    if (!st) continue;
    const held = (def.mount ?? 'floor') === 'floor' && bodyOn(state, def);
    if (held) {
      if (!st.held) state.events.push(`timer-pressed:${def.id}`);
      press(state, def, st);
    } else if (st.left > 0) {
      st.left -= 1;
      if (st.left === 0) state.events.push(`timer-out:${def.id}`);
    }
    st.held = held;
    state.activeSwitches[def.id] = st.left > 0;
  }
};

/**
 * What a scripted `waitForTimer` waits for (`presets.ts`): `on` (running,
 * and with `below`, with at most that many ticks left: a refill cue) or
 * `off` (run out, or never pressed).
 */
export type TimerWait = {
  id: string;
  until: 'on' | 'off';
  below?: number;
};

export const timerWaitDone = (
  state: SimulationState,
  w: TimerWait
): boolean => {
  const left = timerLeft(state, w.id);
  if (w.until === 'off') return left === 0;
  return left > 0 && (w.below === undefined || left <= w.below);
};
