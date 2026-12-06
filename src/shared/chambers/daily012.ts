import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 12 · Bullseye Clock (plans/daily/challenges/daily_012.md). Six 4 s
 * timer bullseyes, all of which must burn as you walk into the clock gate.
 * T1 and T2 also hold the bridges over the two pits, which you cross more
 * than 4 s before the gate, so each is lit twice: eight hits for nine
 * arrows. Echo 1 (toe-marks M1/M3) lights T1 for your crossing, then
 * relights it and lights T3; echo 2 (gallery G) lights T2 for your crossing
 * with the 600 px level shot, relights it and lights T4. You light T5 from
 * M5 on the run and T6 from the shelf, and enter while all six burn
 * (entry ticks 564–625 here, the doc has 557–630).
 *
 * Changes from the doc:
 * - Both pits are 260 px (doc 240; section B and pit 2 move 20 px right): a
 *   240 px pit takes a running jump with coyote time.
 * - A stone stop hangs from the ceiling at the pit edge (x 300–320, y
 *   40–130, above the gallery's level line): jumps off L-c or the gallery
 *   otherwise clear pit 1.
 * - The exit is centred on the doc's portal box (x 1814, door 1780–1848).
 *   With one echo as a step over pit 1, a single T2 light shot mid-jump
 *   from section B could carry you over pit 2 and into the gate; centred at
 *   1780 that misses by only 2 ticks, at 1814 by 10.
 */
export const DAILY_012: LevelDef = {
  id: 'daily-012-bullseye-clock',
  dayLabel: 'Daily 29 • Volley',
  title: 'Bullseye Clock',
  subtitle: 'Six lights. One moment.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 11000,
  parMoves: 26,
  echoVault: false,
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(80, 440),
  platforms: [
    block('ceiling', 0, 0, 1920, 40),
    block('wall-w', 0, 40, 40, 500),
    block('wall-e', 1880, 40, 40, 500),
    // Sections A, B, C; pits 1 (x 300–560) and 2 (x 720–980) are open.
    block('a', 40, 440, 260),
    block('b', 560, 440, 160),
    block('c', 980, 440, 900),
    // The tower up to gallery G (an archer there fires level at y 141).
    ledge('la', 180, 360, 80),
    ledge('lb', 100, 290, 80),
    ledge('lc', 180, 220, 80),
    ledge('g', 120, 160, 180),
    // The stop over the pit's edge: no launching off the tower across pit 1.
    block('stop', 300, 40, 20, 90),
    // The gate stair and the gate shelf.
    ledge('l1', 1480, 360, 80),
    ledge('l2', 1560, 280, 80),
    block('shelf', 1640, 200, 240, 20),
    {
      id: 'b1',
      x: 300,
      y: 440,
      width: 260,
      height: 20,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't1',
    },
    {
      id: 'b2',
      x: 720,
      y: 440,
      width: 260,
      height: 20,
      style: 'bridge',
      behavior: 'extend',
      controlledBySwitchId: 't2',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // Lines: T1 45° from M1 (x 280), T3 45° from M3 (240), T2 level from G
  // (600 px), T4 level left from G, T5 45° from M5 (1220), T6 level from the
  // shelf.
  targets: [
    { id: 't1', x: 520, y: 181, ticks: 240 },
    { id: 't2', x: 880, y: 141, ticks: 240 },
    { id: 't3', x: 440, y: 221, ticks: 240 },
    { id: 't4', x: 50, y: 141, ticks: 240 },
    { id: 't5', x: 1500, y: 141, ticks: 240 },
    { id: 't6', x: 1870, y: 181, ticks: 240 },
  ],
  exit: {
    x: 1814,
    y: 200,
    width: 68,
    height: 86,
    requiredSwitchIds: ['t1', 't2', 't3', 't4', 't5', 't6'],
    requiresKey: false,
  },
  hints: [
    'All six bullseyes must burn as you walk into the gate. Each burns 4 s.',
    'The bullseyes over the two bridges hold them up, and must burn again at the gate: light each twice.',
    'Your echoes stay behind for the late lights. You light the two by the exit on the way.',
  ],
};

/**
 * Lit: T1 96 (crossing), T2 167 (crossing), T2 387, T5 387, T1 392, T3 416,
 * T4 420, T6 558; T2 and T5 go out at 627.
 */
export const DAILY_012_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Lights T1 for your crossing, relights it, lights T3',
      actions: [
        { kind: 'runTo', x: 280 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 4 },
        { kind: 'fire', up: true },
        { kind: 'waitUntil', tick: 344 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 240 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 374 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Lights T2 from the gallery twice, then T4',
      actions: [
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 220, holdJumpTicks: 8 },
        { kind: 'jumpTo', x: 140, holdJumpTicks: 7 },
        { kind: 'jumpTo', x: 220, holdJumpTicks: 7 },
        { kind: 'jumpTo', x: 280, holdJumpTicks: 6 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 328 },
        { kind: 'fire' },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 398 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    // Cross both bridges on the echoes' early lights.
    { kind: 'runTo', x: 290 },
    { kind: 'waitForSwitch', switchId: 't1' },
    { kind: 'runTo', x: 710, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 't2', maxTicks: 400 },
    // T5 from M5, then up the stair, T6 from the shelf, into the gate.
    { kind: 'runTo', x: 1220, maxTicks: 400 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 1500 },
    { kind: 'jumpTo', x: 1520 },
    { kind: 'jumpTo', x: 1600 },
    { kind: 'jumpTo', x: 1680 },
    { kind: 'runTo', x: 1700 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'runTo', x: 1800 },
  ],
};
