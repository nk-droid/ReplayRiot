import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 10 · Batfall Staircase (plans/daily/challenges/daily_010.md). A
 * tall bell shaft: five iron brackets, each 120 px over the last (out of
 * reach), and a chime bat flying a sine band over each. A stunned bat drops
 * straight down onto the bracket under it and lies there as a 20 px step
 * for 3 s (from the hit), the height you were missing. You drop B1 from the
 * left perch; the echoes climb the gunners' column behind the slitted wall
 * and drop B2–B5 through the slits (echo 1: B2 and B4, echo 2: B3 and B5),
 * so the five steps lie in a cascade you climb bat, bracket, bat, bracket.
 * The bats' cycle (360 ticks) makes the tick-520 pass the first one the
 * echoes can reach, so everyone waits for it.
 */
export const DAILY_010: LevelDef = {
  id: 'daily-010-batfall-staircase',
  dayLabel: 'Daily 31 • Volley',
  title: 'Batfall Staircase',
  subtitle: 'A ladder made of falling bats.',
  bgKey: 'bg-the-long-way-round',
  bgAssetUrl: 'assets/backgrounds/the-long-way-round.jpg',
  width: 960,
  height: 1080,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 19000,
  parMoves: 30,
  echoVault: false,
  spawn: spawnOn(100, 1040),
  // Two arrows each and no recovery: five bats need both echoes' volleys.
  quiver: { stun: 2, resonance: 0, recover: false },
  platforms: [
    // The shaft: walls, ceiling and floor.
    block('wall-w', 0, 0, 40, 1080),
    block('wall-e', 920, 0, 40, 1080),
    block('ceiling', 40, 0, 880, 40),
    block('floor', 40, 1040, 880, 40),
    // The left nook: a step and the runner's firing perch (B1's body stops
    // 36 px short of it).
    ledge('ls', 80, 960, 80),
    ledge('perch', 160, 893, 80),
    // The brackets, 120 px apart: a bat lying on one adds the missing 20.
    ledge('l1', 400, 960, 100),
    ledge('l2', 480, 840, 100),
    ledge('l3', 400, 720, 100),
    ledge('l4', 480, 600, 100),
    ledge('l5', 400, 480, 100),
    // The belfry shelf (stone: no climbing through it) and the exit on it.
    block('es', 480, 360, 440, 12),
    // The slitted wall: a 20 px slit on each band's centre line (y 786,
    // 666, 546, 426), open below y 960 so you can walk in from the floor.
    block('slit-wall-5', 680, 372, 20, 44),
    block('slit-wall-4', 680, 436, 20, 100),
    block('slit-wall-3', 680, 556, 20, 100),
    block('slit-wall-2', 680, 676, 20, 100),
    block('slit-wall-1', 680, 796, 20, 164),
    // The gunners' column: perch Pk puts an archer's level line on slit k.
    ledge('ra', 820, 960, 80),
    ledge('rb', 720, 885, 80),
    ledge('p2', 700, 805, 80),
    ledge('rc', 820, 745, 80),
    ledge('p3', 700, 685, 80),
    ledge('rd', 820, 625, 80),
    ledge('p4', 700, 565, 80),
    ledge('re', 820, 505, 80),
    ledge('p5', 700, 445, 80),
  ],
  // One bat per gap. A bat's band (centre ± 40, ± 14 for its body) sits
  // between its bracket and the next, so standing on bracket k (or bat k)
  // puts you in band k only.
  bats: [
    {
      id: 'b1',
      minX: 290,
      maxX: 650,
      y: 906,
      startX: 610,
      dir: -1,
      phaseDeg: 210,
    },
    {
      id: 'b2',
      minX: 250,
      maxX: 610,
      y: 786,
      startX: 310,
      dir: -1,
      phaseDeg: 0,
    },
    {
      id: 'b3',
      minX: 250,
      maxX: 610,
      y: 666,
      startX: 310,
      dir: 1,
      phaseDeg: 120,
    },
    {
      id: 'b4',
      minX: 250,
      maxX: 610,
      y: 546,
      startX: 590,
      dir: -1,
      phaseDeg: 160,
    },
    {
      id: 'b5',
      minX: 250,
      maxX: 610,
      y: 426,
      startX: 470,
      dir: -1,
      phaseDeg: 280,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 820,
    y: 360,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A stunned bat drops straight down and lies there 3 s: the bit of height you were missing.',
    'Each slit sits on a band centre line. Hit the bat while it is over its bracket.',
    'Get all five down in one cascade, then climb before the low ones wake.',
  ],
};

/**
 * Release windows (waitUntil; the arrow leaves 3 ticks later): echo 1 B2
 * 512–528 and B4 651–667, echo 2 B3 563–574 and B5 703–714, you B1
 * 562–577 (any landing on L1 up to 590). The climb leaves each bat with
 * 45–95 ticks to spare; stall 70 ticks on L2 and B2 wakes under you.
 */
export const DAILY_010_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops B2 onto L2, then B4 onto L4, through the slits',
      actions: [
        { kind: 'runTo', x: 800 },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 10 },
        { kind: 'jumpTo', x: 785, holdJumpTicks: 9 },
        { kind: 'jumpTo', x: 740, holdJumpTicks: 10 },
        { kind: 'waitUntil', tick: 520 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 770, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 740, holdJumpTicks: 6 },
        { kind: 'waitUntil', tick: 659 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
      ],
    },
    {
      roleLabel: 'Drops B3 onto L3, then B5 onto L5, through the slits',
      actions: [
        { kind: 'runTo', x: 800 },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 10 },
        { kind: 'jumpTo', x: 785, holdJumpTicks: 9 },
        { kind: 'jumpTo', x: 775, holdJumpTicks: 10 },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 725, holdJumpTicks: 6 },
        { kind: 'waitUntil', tick: 568 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 775, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 845, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 725, holdJumpTicks: 6 },
        { kind: 'waitUntil', tick: 708 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 120 },
    { kind: 'jumpTo', x: 120, holdJumpTicks: 10 },
    { kind: 'jumpTo', x: 225, holdJumpTicks: 8 },
    { kind: 'waitUntil', tick: 568 },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
    { kind: 'jumpTo', x: 425 },
    { kind: 'jumpTo', x: 500 },
    { kind: 'jumpTo', x: 550, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'jumpTo', x: 430, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 500 },
    { kind: 'jumpTo', x: 550, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'jumpTo', x: 430, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 500 },
    { kind: 'runTo', x: 850 },
  ],
};
