import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily 5 · Short Fuse (plans/daily/challenges/daily_005.md). A low
 * corridor with two gates of two beams each: a static beam (only a short
 * stops it) and a pulsing one. Spikes between the gates mean one jump
 * crosses both, and the arc works only when P1's and P2's gaps line up
 * (a 32-tick departure band, once every 5 s). Echo 1 shorts S1 before P1's
 * gap; echo 2 crosses on that short and flies into S2 a beat ahead of you.
 * P3 runs on P1's clock, so a runner who keeps moving walks through its gap.
 */
export const DAILY_005: LevelDef = {
  id: 'daily-005-short-fuse',
  dayLabel: 'Daily 5 • Echo Drills',
  title: 'Short Fuse',
  subtitle: 'Two fuses burn. You get one jump.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 9500,
  parMoves: 6,
  echoVault: false,
  spawn: spawnOn(60, 460),
  platforms: [
    // A 160 px corridor (floor 460, ceiling 300) for the whole width.
    block('sf-floor-a', 25, 460, 415),
    block('sf-trench-a', 440, 480, 160, 60),
    // The west floor ends under P1: from S1 to the landing nobody can stand
    // (the doc's floor reached x 940, which left a 34 px pocket after gate
    // A where you could wait out P2 and cross the gates one at a time).
    block('sf-floor-w', 600, 460, 305),
    block('sf-spikebed', 905, 480, 163, 60),
    block('sf-floor-e', 1068, 460, 827),
    // Wall to wall, so nothing gets above it: a slab with the same underside.
    block('sf-ceiling', 25, 240, 1870, 60),
  ],
  switches: [],
  lasers: [
    // Gate A.
    { id: 'S1', x1: 880, y1: 300, x2: 880, y2: 460, controlledBySwitchIds: [] },
    {
      id: 'P1',
      x1: 900,
      y1: 300,
      x2: 900,
      y2: 460,
      controlledBySwitchIds: [],
      pulse: { onTicks: 90, offTicks: 60, offsetTicks: 90 },
    },
    // Gate B, over the spike strip.
    { id: 'S2', x1: 990, y1: 300, x2: 990, y2: 460, controlledBySwitchIds: [] },
    {
      id: 'P2',
      x1: 1010,
      y1: 300,
      x2: 1010,
      y2: 460,
      controlledBySwitchIds: [],
      pulse: { onTicks: 50, offTicks: 50, offsetTicks: 20 },
    },
    // The exit run, on P1's clock.
    {
      id: 'P3',
      x1: 1440,
      y1: 300,
      x2: 1440,
      y2: 460,
      controlledBySwitchIds: [],
      pulse: { onTicks: 90, offTicks: 60, offsetTicks: 90 },
    },
  ],
  spikes: [
    { id: 'sp-t0', x: 440, y: 480, width: 160, orientation: 'up' },
    { id: 'sp-gap', x: 905, y: 480, width: 163, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1780,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'You can’t stop between the gates: cross both in one jump.',
    'Lay each short before the pulse gap, not during it.',
    'The jump works only when both pulse gaps line up. Echo 2 flies ahead of you on the same arc.',
    'Keep moving after you land: the last beam keeps the first gate’s beat.',
  ],
};

export const DAILY_005_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Shorts S1 before P1’s gap',
      actions: [
        { kind: 'waitUntil', tick: 68 },
        { kind: 'runTo', x: 420 },
        { kind: 'jumpTo', x: 620 },
        { kind: 'runTo', x: 900 },
      ],
    },
    {
      roleLabel: 'Crosses on the short and flies into S2',
      actions: [
        { kind: 'waitUntil', tick: 100 },
        { kind: 'runTo', x: 420 },
        { kind: 'jumpTo', x: 620 },
        { kind: 'runTo', x: 892 },
        { kind: 'jumpTo', x: 1100 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 420 },
    { kind: 'jumpTo', x: 620 },
    { kind: 'runTo', x: 800 },
    { kind: 'waitUntil', tick: 307 },
    { kind: 'runTo', x: 892 },
    { kind: 'jumpTo', x: 1100 },
    { kind: 'runTo', x: 1800 },
  ],
};
