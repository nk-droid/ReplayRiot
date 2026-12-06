import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 460;
/** The freight belt runs in a channel this far down. */
const CHANNEL = FLOOR + 20;
/** The lift plate's pit at the belt's end. */
const PIT = FLOOR + 50;
/** The lift's deck at the top of its run. */
const LIFT_TOP = 280;

/**
 * Daily N04 · Night Shift (plans/daily/challenges/new_n04.md), Echo Works,
 * Master. The exit hangs 155 px over the lift's top stop: only you on a
 * two-echo tower riding the lift reach it. The lift rises only while its
 * plate is held, and that plate lies at the bottom of a pit at the end of
 * the freight belt. Both echoes are in the tower, so the crate has to hold
 * it: but the crate sits on a shelf three bodies high, over the belt.
 *
 * So the tower works two shifts. It stands by the shelf while you climb it
 * and shove the crate off into the belt's channel, then it walks home onto
 * the lift with you aboard. The belt takes the crate to the plate about
 * 3 s after it lands, by which time everyone must be on the lift, and the
 * lift carries the tower up. The channel's 20 px walls keep the crate in
 * it (it can't be shoved out to ride the lift as a step instead).
 */
export const DAILY_N04: LevelDef = {
  id: 'daily-n04-night-shift',
  dayLabel: 'Daily 70 • Echo Works',
  title: 'Night Shift',
  subtitle: 'Everyone aboard. Let the belt press the button.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 1200,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 13000,
  parMoves: 30,
  echoVault: false,
  spawn: spawnOn(340, FLOOR),
  platforms: [
    block('ns-floor-w', 25, FLOOR, 135),
    // The lift shaft's floor, under the deck.
    block('ns-shaft', 160, FLOOR + 20, 80),
    block('ns-floor', 240, FLOOR, 320),
    // The belt's channel, and the plate pit at its end.
    block('ns-channel', 560, CHANNEL, 500),
    block('ns-pit', 1060, PIT, 80),
    block('ns-floor-far', 1140, FLOOR, 35),
    // The crate shelf over the channel: 170 px up, three bodies high.
    block('ns-shelf', 600, 290, 120, 20),
    // The exit ledge, 155 px over the lift's top stop.
    block('ns-exit-ledge', 25, LIFT_TOP - 155, 125, 20),
  ],
  switches: [
    {
      id: 'PL',
      x: 1060,
      y: PIT,
      width: 80,
      color: 'amber',
      label: 'Lift',
      wirePoints: [
        { x: 1100, y: PIT },
        { x: 1100, y: PIT + 16 },
        { x: 200, y: PIT + 16 },
        { x: 200, y: FLOOR + 20 },
      ],
    },
  ],
  lifts: [
    {
      id: 'lift',
      x: 160,
      width: 80,
      bottomY: FLOOR,
      topY: LIFT_TOP,
      speed: 90,
      switchId: 'PL',
    },
  ],
  conveyors: [{ id: 'belt', x: 560, y: CHANNEL, width: 500, speed: 110 }],
  lasers: [],
  spikes: [],
  crates: [{ id: 'crate', x: 660, y: 250, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 84,
    y: LIFT_TOP - 155,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Only you on a two-echo tower on the raised lift reach the exit.',
    'Both echoes are in the tower, so the crate must hold the lift plate.',
    'The tower stands by the shelf first. Climb it and shove the crate down to the belt.',
    'Then the tower walks onto the lift, and you climb on before the crate arrives.',
  ],
};

/**
 * Echo 1 is the tower's base: by the shelf, then home onto the lift.
 * Echo 2 climbs it and rides. You climb both, shove the crate off the
 * shelf into the channel, hop back onto the tower and ride it home and up.
 */
export const DAILY_N04_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Tower base: by the shelf, then home onto the lift',
      actions: [
        { kind: 'runTo', x: 500 },
        { kind: 'waitUntil', tick: 290 },
        { kind: 'runTo', x: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Tower top: climbs echo 1 and rides it home',
      actions: [
        { kind: 'runTo', x: 440 },
        { kind: 'waitUntil', tick: 60 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'waitUntil', tick: 400 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 440 },
    { kind: 'waitUntil', tick: 95 },
    { kind: 'jumpTo', x: 500 },
    { kind: 'jumpTo', x: 618 },
    { kind: 'runTo', x: 709 },
    { kind: 'runTo', x: 625 },
    { kind: 'jumpTo', x: 500 },
    { kind: 'waitForSwitch', switchId: 'PL', maxTicks: 600 },
    { kind: 'wait', ticks: 110 },
    { kind: 'jumpTo', x: 90 },
    { kind: 'runTo', x: 84 },
  ],
};
