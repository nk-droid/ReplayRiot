import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Daily 7 · Final Exam (plans/daily/challenges/daily_007.md), the Week 1
 * capstone. A two-echo tower reaches the key shelf; the tower walks on as a
 * carrier to the step spot, where echo 2 crumbles shelf C and drops the
 * crate onto heavy plate H. Echo 1 is fed to S on H, and the dozing S is
 * H's second body, so bridge B stands for the 3 s doze. Echo 2 leads you
 * across and shorts the ward-beam; you bounce once on stone c to the door.
 *
 * Uses the sleeping-sentinel plate rule (`sentinelOnSwitch`): a dozing S
 * over H counts as one body.
 *
 * H is a narrow pan (x 1214–1226, the doc has 1160–1280) right under where
 * the crate lands, so the doze is the only time B stands. With the doc's
 * wide plate, echo 1 standing on it alive plus the crate was already 2/2:
 * B stood before the bite, and echo 2 and you could hop the awake S and
 * cross early (it cleared even without the rule). Now no live body can
 * press the pan while the crate counts (a body beside the crate is off the
 * pan, and pushing the crate far enough to stand on the pan pushes it off),
 * so H reads 2 only as crate + dozing S. Echo 1 walks up to the crate
 * (centre 1181–1199) and S eats it there, dozing over the pan.
 */
export const DAILY_007: LevelDef = {
  id: 'daily-007-final-exam',
  dayLabel: 'Daily 41 • Echo Drills',
  title: 'Final Exam',
  subtitle: 'Six jobs. Two echoes. One mine that naps on the scale.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 18500,
  parMoves: 18,
  echoVault: false,
  spawn: spawnOn(60, 460),
  platforms: [
    // One floor, broken by kill gaps G1 (760–920), the bridge pit
    // (1400–1640), G2 (1840–2000) and P3 (2440–2660).
    block('fe-floor-a', 25, 460, 735),
    block('fe-floor-w', 920, 460, 480),
    block('fe-floor-e', 1640, 460, 200),
    block('fe-floor-f', 2000, 460, 440),
    block('fe-floor-g', 2660, 460, 235),
    // Screen 1: the plinth and the key shelf.
    block('p', 400, 440, 80, 20),
    ledge('shelf', 380, 280, 140),
    // Screen 2: crumble shelf C (the crate stands on its east half) and the
    // weighbridge.
    {
      id: 'C',
      x: 1160,
      y: 340,
      width: 80,
      height: 24,
      style: 'stone',
      crumble: true,
    },
    {
      id: 'B',
      x: 1400,
      y: 460,
      width: 240,
      height: 24,
      style: 'bridge',
      controlledBySwitchId: 'H',
      behavior: 'extend',
    },
    // Screen 3: the ward arch (the beam fills the opening under it) and the
    // crumble stone in pit P3.
    block('arch', 2180, 0, 40, 200),
    {
      id: 'c',
      x: 2530,
      y: 460,
      width: 40,
      height: 24,
      style: 'stone',
      crumble: true,
    },
  ],
  switches: [
    // The scale's pan: only the crate and a dozing S fit on it together.
    {
      id: 'H',
      x: 1214,
      y: 460,
      width: 12,
      color: 'magenta',
      label: 'Scale',
      weight: 2,
      wirePoints: [
        { x: 1220, y: 460 },
        { x: 1220, y: 480 },
        { x: 1400, y: 480 },
      ],
    },
  ],
  lasers: [
    {
      id: 'L',
      x1: 2200,
      y1: 200,
      x2: 2200,
      y2: 460,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [{ id: 'K', x: 1200, y: 300, size: 40 }],
  sentinels: [
    { id: 'S', x: 1360, y: 442, minX: 1180, maxX: 1360, speed: 80, radius: 18 },
  ],
  key: { id: 'k', x: 480, y: 250 },
  exit: {
    x: 2780,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'The key shelf needs a two-echo tower, and the tower can walk.',
    'The crumble shelf’s job is the crate, not a path.',
    'The scale wants two bodies. A dozing mine counts.',
    'Stay one step behind echo 2: it burns the ward-beam for you.',
  ],
};

export const DAILY_007_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Tower base, carrier, then S’s meal on the scale',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'jumpTo', x: 446, holdJumpTicks: 6 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'runTo', x: 740 },
        { kind: 'jumpTo', x: 940 },
        { kind: 'runTo', x: 1124 },
        { kind: 'waitUntil', tick: 560 },
        // Up against the crate on the pan: S eats it there and dozes on H.
        { kind: 'runTo', x: 1189 },
      ],
    },
    {
      roleLabel:
        'Tower top, drops the crate, leads you across, shorts the beam',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'waitUntil', tick: 100 },
        { kind: 'jumpTo', x: 446 },
        // Ride: the tower walks off the plinth (253) and jumps G1 (apex
        // 341); hold right while it drops away under you, then stand.
        { kind: 'waitUntil', tick: 253 },
        { kind: 'runTo', x: 2000, maxTicks: 11 },
        { kind: 'waitUntil', tick: 342 },
        { kind: 'runTo', x: 2000, maxTicks: 25 },
        { kind: 'waitUntil', tick: 425 },
        { kind: 'jumpTo', x: 1170 },
        { kind: 'jumpTo', x: 1095 },
        {
          kind: 'waitForSentinel',
          sentinelId: 'S',
          asleep: true,
          maxTicks: 400,
        },
        { kind: 'runTo', x: 1160 },
        { kind: 'jumpTo', x: 1360 },
        { kind: 'runTo', x: 1820 },
        { kind: 'jumpTo', x: 2020 },
        { kind: 'runTo', x: 2210 },
      ],
    },
  ],
  finalPlayer: [
    // Climb the tower once it stands: plinth, echo 2's head, the shelf.
    { kind: 'runTo', x: 370 },
    { kind: 'waitUntil', tick: 120 },
    { kind: 'jumpTo', x: 404, holdJumpTicks: 6 },
    { kind: 'jumpTo', x: 446 },
    { kind: 'jumpTo', x: 470 },
    { kind: 'runTo', x: 530 },
    { kind: 'runTo', x: 740 },
    { kind: 'jumpTo', x: 940 },
    { kind: 'runTo', x: 1080 },
    { kind: 'waitForSentinel', sentinelId: 'S', asleep: true, maxTicks: 600 },
    { kind: 'wait', ticks: 10 },
    { kind: 'runTo', x: 1160 },
    { kind: 'jumpTo', x: 1360 },
    { kind: 'runTo', x: 1820 },
    { kind: 'jumpTo', x: 2020 },
    { kind: 'runTo', x: 2150 },
    { kind: 'waitForLaser', laserId: 'L', on: false },
    { kind: 'runTo', x: 2425 },
    { kind: 'jumpTo', x: 2550, holdJumpTicks: 6 },
    { kind: 'jumpTo', x: 2690, holdJumpTicks: 8 },
    { kind: 'runTo', x: 2800 },
  ],
};
