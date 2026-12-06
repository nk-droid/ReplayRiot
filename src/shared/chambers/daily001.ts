import type { LaserDef, LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Walkway tops: 188 px over the floor. A two-echo tower on a 20 px plinth
 * reaches them; one on bare floor falls short, so it has to be the plinths.
 */
const WALK_Y = 272;

/**
 * A station's walkway: solid, starting at its plinth's east edge. You climb
 * onto it from the top of the tower, never up through it, so nobody reaches
 * its lever from below.
 */
const walkway = (id: string, x: number): PlatformDef =>
  block(id, x, WALK_Y, 80, 24);

/**
 * The gate on a walkway's west end, down while the previous station's lever
 * is armed (right): flipping that lever lifts it.
 */
const gate = (id: string, x: number, lever: string): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 20,
  height: WALK_Y,
  style: 'bridge',
  controlledBySwitchId: lever,
  behavior: 'extend',
});

/** A lock beam 20 px over a station's walkway: off 2.5 s of every 15 s. */
const lock = (
  id: string,
  x1: number,
  x2: number,
  offset: number
): LaserDef => ({
  id,
  x1,
  y1: WALK_Y - 20,
  x2,
  y2: WALK_Y - 20,
  controlledBySwitchIds: [],
  pulse: { onTicks: 750, offTicks: 150, offsetTicks: offset },
});

/**
 * Daily 1 · Perfect Stack (plans/daily/challenges/daily_001.md). Three
 * stations, each a plinth beside a high walkway under a pulse-beam lock.
 * Only you on a two-echo tower reach a walkway. The lever on walkway 1
 * lifts walkway 2's gate, the lever on walkway 2 lifts walkway 3's, and the
 * key waits on walkway 3. The top echo comes off whenever the base moves
 * on, so the tower walks and rebuilds twice, on a timetable read off the
 * three lock clocks (off windows at ticks 240, 540 and 840).
 */
export const DAILY_001: LevelDef = {
  id: 'daily-001-perfect-stack',
  dayLabel: 'Daily 13 • Echo Drills',
  title: 'Perfect Stack',
  subtitle: 'Three walls. One ladder. It has to walk.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 17500,
  parMoves: 18,
  echoVault: false,
  spawn: spawnOn(60, 460),
  platforms: [
    block('ps-floor', 25, 460, 1870),
    // Stack plinths: the tower's base stands on the east half.
    block('p1', 280, 440, 80, 20),
    block('p2', 840, 440, 80, 20),
    block('p3', 1400, 440, 80, 20),
    // Arch lintels down to y 400: a lone body fits under, a rider doesn't.
    block('arch-a', 600, 0, 80, 400),
    block('arch-b', 1160, 0, 80, 400),
    walkway('L1', 360),
    walkway('L2', 920),
    gate('G2', 920, 'v1'),
    walkway('L3', 1480),
    gate('G3', 1480, 'v2'),
  ],
  switches: [],
  lasers: [
    lock('lz-1', 240, 440, 510),
    lock('lz-2', 800, 1000, 210),
    lock('lz-3', 1360, 1560, 810),
  ],
  levers: [
    { id: 'v1', x: 410, y: WALK_Y, state: 'right', targets: ['G2'] },
    { id: 'v2', x: 970, y: WALK_Y, state: 'right', targets: ['G3'] },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: { id: 'k', x: 1520, y: WALK_Y - 30 },
  exit: {
    x: 1780,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'The base must be your first echo: a newer echo can stand on an older one, never the reverse.',
    'Plan the base’s departures from the three lock clocks before you record it.',
    'The top echo falls off when the base moves on. It has to climb back on.',
    'Wait on top of the tower for the beam to drop, then flip the lever and leave in one motion.',
  ],
};

/**
 * Echo 1 is the base at p1, p2 and p3 (leaving at 330 and 660); echo 2 is
 * the top, scraped off at each arch and remounting. You climb each tower,
 * jump in the lock's window, walk through the lever and drop off east.
 */
export const DAILY_001_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Tower base at all three plinths',
      actions: [
        { kind: 'runTo', x: 250 },
        { kind: 'jumpTo', x: 326 },
        { kind: 'waitUntil', tick: 330 },
        { kind: 'runTo', x: 780 },
        { kind: 'jumpTo', x: 886 },
        { kind: 'waitUntil', tick: 660 },
        { kind: 'runTo', x: 1340 },
        { kind: 'jumpTo', x: 1446 },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Tower top: falls off when the base moves on, climbs back on',
      actions: [
        { kind: 'runTo', x: 250 },
        { kind: 'waitUntil', tick: 80 },
        { kind: 'jumpTo', x: 326 },
        // Rides the base off p1 (it drops off as the base steps down).
        { kind: 'waitUntil', tick: 365 },
        { kind: 'runTo', x: 780 },
        { kind: 'waitUntil', tick: 480 },
        { kind: 'jumpTo', x: 886 },
        { kind: 'waitUntil', tick: 695 },
        { kind: 'runTo', x: 1340 },
        { kind: 'waitUntil', tick: 812 },
        { kind: 'jumpTo', x: 1446 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    // Station 1: onto L1 in lz-1's window, through V1, off east.
    { kind: 'runTo', x: 250 },
    { kind: 'jumpTo', x: 284 },
    { kind: 'waitUntil', tick: 100 },
    { kind: 'jumpTo', x: 326 },
    { kind: 'waitForLaser', laserId: 'lz-1', on: false },
    { kind: 'jumpTo', x: 390 },
    { kind: 'runTo', x: 450 },
    // Station 2: onto L2 (its gate is up) in lz-2's window, through V2.
    { kind: 'runTo', x: 780 },
    { kind: 'jumpTo', x: 844 },
    { kind: 'waitUntil', tick: 520 },
    { kind: 'jumpTo', x: 886 },
    { kind: 'waitForLaser', laserId: 'lz-2', on: false },
    { kind: 'jumpTo', x: 950 },
    { kind: 'runTo', x: 1010 },
    // Station 3: onto L3 in lz-3's window, take the key, out.
    { kind: 'runTo', x: 1340 },
    { kind: 'jumpTo', x: 1404 },
    { kind: 'waitUntil', tick: 845 },
    { kind: 'jumpTo', x: 1446 },
    { kind: 'waitForLaser', laserId: 'lz-3', on: false },
    { kind: 'jumpTo', x: 1520 },
    { kind: 'runTo', x: 1570 },
    { kind: 'runTo', x: 1800 },
  ],
};
