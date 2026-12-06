import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 12 · Short Circuit (Clockmaker's Workshop). Two security beams
 * with no plate or wire anywhere near them, 480 px (≈ 2 s of walking)
 * apart. An echo that walks into a beam shatters and kills it for 2 s.
 * Echo 1 walks into beam A; echo 2, a step behind, passes through that
 * opening, hops onto the step block and walks into beam B; you thread
 * both openings a step behind echo 2. The two natural deaths are the plan.
 */
export const STAGE_012: LevelDef = {
  id: 'workshop-short-circuit',
  dayLabel: 'Lv 12 • Clockmaker’s Workshop',
  title: 'Short Circuit',
  subtitle:
    'Nothing switches these beams off. Something has to walk into them.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 9000,
  parMoves: 4,
  echoVault: false,
  teaches: ['laser-short'],
  rewardSkinId: 'brass-hare',
  spawn: spawnOn(80, 420),
  platforms: [
    block('sc-floor-1', 25, 420, 855),
    // The near shelf: its east end keeps a standing runner clear of beam A.
    ledge('near-shelf', 440, 340, 80),
    // The perch beyond beam A (the doc's secret high road): reached only by
    // jumping off the near shelf across the beam while it's dark.
    block('sc-perch', 580, 260, 80, 24),
    block('sc-step', 880, 340, 480),
    block('sc-floor-2', 1360, 420, 535),
  ],
  switches: [],
  lasers: [
    {
      id: 'laser-a',
      x1: 560,
      y1: 140,
      x2: 560,
      y2: 420,
      controlledBySwitchIds: [],
    },
    {
      id: 'laser-b',
      x1: 1040,
      y1: 100,
      x2: 1040,
      y2: 340,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1480,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An echo that walks into a beam shorts it for two seconds.',
    'Keep the runs that die. They might be the answer.',
    'Send the second echo through the first one’s opening.',
  ],
};

export const STAGE_012_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Straight into beam A (the first death, kept).
      roleLabel: 'Shorts beam A',
      actions: [{ kind: 'runTo', x: 600 }],
    },
    {
      // A step behind: through A's opening, onto the step, into beam B.
      roleLabel: 'Shorts beam B',
      actions: [
        { kind: 'wait', ticks: 18 },
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 900 },
        { kind: 'runTo', x: 1100 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 36 },
    { kind: 'runTo', x: 860 },
    { kind: 'jumpTo', x: 900 },
    { kind: 'waitForLaser', laserId: 'laser-b', on: false, maxTicks: 200 },
    { kind: 'runTo', x: 1470, maxTicks: 400 },
  ],
};
