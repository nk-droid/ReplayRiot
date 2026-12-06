import { LAGWARDEN } from '../bosses';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Every floor in the archive has its top here (the shafts run below). */
const FLOOR = 380;
/**
 * The launch well's floor (phase 1). 150 px down, not the doc's 120: from
 * y 500 an echo standing at the well's east edge was a grounded step that
 * reached the far shelf with no freeze at all. From here only an echo
 * frozen near the top of its jump is high enough.
 */
const WELL_Y = 530;

/** A 40 px crumbling slab over the clock shaft (phase 3). */
const slab = (id: string, x: number): PlatformDef => ({
  id,
  x,
  y: FLOOR,
  width: 40,
  height: 24,
  style: 'stone',
  crumble: true,
});

/** `count` slabs side by side from x, ids `<prefix>-0…`. */
const span = (prefix: string, x: number, count: number): PlatformDef[] =>
  Array.from({ length: count }, (_, i) => slab(`${prefix}-${i}`, x + i * 40));

const CRUMBLE_B1 = span('lw-cb', 680, 10);
const CRUMBLE_B2 = span('lw-cc', 1160, 9);

/**
 * Stage 16 · The Lagwarden (plans/campaign/stages/stage_016.md), the
 * Clockmaker's Workshop's finale and Region 1's boss. A two-screen archive
 * whose floor layer changes with each phase; the Lagwarden stands on his
 * dais behind it at x 960, holds your echoes 1.5 s at the start of every
 * phase and stops them for 1 s every 5 s (the engine's `clone-freeze`).
 * His seals are plates chained to him; a phase breaks when all its seals
 * are held on one tick. Rules: `lagwarden.ts`.
 * - P1 Late Hands: a frozen echo hangs in the air over the launch well, a
 *   step only you can use.
 * - P2 Rewired: levers wire the seals to their plates and every time-stop
 *   resets them, so all four must hold inside one freeze-to-freeze block.
 * - P3 Collapse: crumbling spans; never crumble the floor ahead of echoes
 *   that are 1.5 s late, and keep them off crumble at their freeze marks.
 */
export const STAGE_016: LevelDef = {
  id: 'lagwarden',
  dayLabel: 'Lv 16 • Clockmaker’s Workshop',
  title: 'The Lagwarden',
  subtitle: 'Your echoes run late. Every 5 s, they stop.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 9,
  parTimeMs: 30000,
  parMoves: 35,
  rewardRelicId: 'clockwork-key',
  echoVault: false,
  teaches: [],
  // His 512 px cells hold a ~460 px figure: 220 world px keeps him ≤ 0.5×.
  boss: { boss: LAGWARDEN, x: 960, y: FLOOR, height: 220, faceLeft: true },
  rewardSkinId: 'pumpkin-trickster',
  spawn: spawnOn(40, FLOOR),
  segments: [
    {
      id: 'late-hands',
      title: 'Late Hands',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
    {
      id: 'rewired',
      title: 'Rewired',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
    {
      id: 'collapse',
      title: 'Collapse',
      spawn: spawnOn(40, FLOOR),
      maxClones: 2,
    },
  ],
  lagwarden: [
    {
      rule: 'Every echo freezes on his time-stop, even in mid-air, and only you keep moving. Freeze an echo at the top of a jump in the well and step off it across the shaft.',
      seals: ['seal-1', 'seal-2'],
      layer: [
        'lw-a',
        'lw-well',
        'lw-well-out',
        'lw-far',
        'lw-wall',
        'lw-east-1',
        'seal-1',
        'seal-2',
      ],
    },
    {
      rule: 'A seal reaches its plate only while its lever is pushed over, and every time-stop snaps the levers back. Flip both and hold both plates between two stops.',
      seals: ['seal-3', 'seal-4'],
      sealWiring: { 'seal-3': 'lever-a', 'seal-4': 'lever-b' },
      leverReset: true,
      layer: [
        'lw-deck-w',
        'lw-deck-e',
        'lw-shelf',
        'lever-a',
        'lever-b',
        'seal-3',
        'seal-4',
      ],
    },
    {
      rule: 'The floor crumbles. Your echoes are 1.5 s behind you: never break a slab ahead of them, and keep them off the slabs when they freeze.',
      seals: ['seal-5', 'seal-6'],
      layer: [
        'lw-c-floor',
        'lw-pillar',
        ...CRUMBLE_B1.map((p) => p.id),
        'lw-island',
        ...CRUMBLE_B2.map((p) => p.id),
        'lw-east',
        'seal-5',
        'seal-6',
      ],
    },
  ],
  platforms: [
    // Phase 1: floor A, the launch well (and its climb-out ledge), the
    // clock shaft (open), the far shelf and the wall that closes it (the
    // archive door's floor behind it is out of reach until phase 2).
    block('lw-a', 25, FLOOR, 575),
    block('lw-well', 600, WELL_Y, 160),
    ledge('lw-well-out', 600, 440, 40),
    block('lw-far', 920, FLOOR, 440),
    block('lw-wall', 1360, 0, 40, 540),
    block('lw-east-1', 1400, FLOOR, 495),
    // Phase 2: an iron deck over the well; the clock shaft stays open.
    block('lw-deck-w', 25, FLOOR, 735),
    block('lw-deck-e', 920, FLOOR, 975),
    block('lw-shelf', 1200, 260, 80, 24),
    // Phase 3: the deck cracked into crumbling spans past the pillar. The
    // doc's span A (x 400–600) stays solid: both echoes cross it, and while
    // you recorded the second one the first (still in its opening hold)
    // fell through the slabs you broke, only to survive in the final run.
    block('lw-c-floor', 25, FLOOR, 575),
    block('lw-pillar', 600, FLOOR, 80),
    ...CRUMBLE_B1,
    block('lw-island', 1080, FLOOR, 80),
    ...CRUMBLE_B2,
    block('lw-east', 1520, FLOOR, 375),
  ],
  switches: [
    {
      id: 'seal-1',
      x: 240,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Seal I',
      wirePoints: [],
    },
    {
      id: 'seal-2',
      x: 1200,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Seal II',
      wirePoints: [],
    },
    {
      id: 'seal-3',
      x: 280,
      y: FLOOR,
      width: 80,
      color: 'amber',
      label: 'Seal III',
      wirePoints: [],
    },
    {
      id: 'seal-4',
      x: 1400,
      y: FLOOR,
      width: 80,
      color: 'cyan',
      label: 'Seal IV',
      wirePoints: [],
    },
    {
      id: 'seal-5',
      x: 610,
      y: FLOOR,
      width: 60,
      color: 'amber',
      label: 'Seal V',
      wirePoints: [],
    },
    {
      id: 'seal-6',
      x: 1520,
      y: FLOOR,
      width: 120,
      color: 'cyan',
      label: 'Seal VI',
      weight: 2,
      wirePoints: [],
    },
  ],
  // Armed right (handle leaning toward the entrance): walking right through
  // one pushes it over, which swings its seal chain onto the plate.
  levers: [
    { id: 'lever-a', x: 180, y: FLOOR, state: 'right', targets: ['seal-3'] },
    { id: 'lever-b', x: 1240, y: 260, state: 'right', targets: ['seal-4'] },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // The archive door opens once he is defeated (`lagwarden.ts`).
  exit: {
    x: 1840,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Phase 1: an echo jumps at the far end of the well so it is at the top when he stops time. Step off it across the shaft before it thaws.',
    'Your echoes run on a late clock: they freeze at 4 s, 8 s, 12 s of their own recording. Listen for the freeze mark.',
    'Phase 2: every time-stop resets the levers. Flip both and hold both plates between two stops; an echo under the shelf is your step.',
    'Phase 3: wait for your echoes, then stay right on their heels (or ride one). A slab you break first is gone when they arrive.',
  ],
};

/**
 * P1: echo 1 walks into the well and jumps so its apex lands on its freeze
 *     mark (recording tick 240 = world 330); echo 2 holds S1; you step off
 *     the frozen echo across the clock shaft and hold S2.
 * P2: echo 1 (the step) jumps the shaft and waits under the shelf; echo 2
 *     waits out its freeze mark, then flips LA and holds M1; you jump the
 *     shaft, climb echo 1 onto the shelf, flip LB and hold M2, all between
 *     the stops at world 330 and 630.
 * P3: echo 1 holds S5; echo 2 waits on the pillar through its freeze mark,
 *     then crosses to S6 in one block; you follow it close and make S6's
 *     second weight, then walk out of the archive door.
 */
export const STAGE_016_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Freezes mid-jump: your step',
          actions: [
            { kind: 'runTo', x: 750 },
            { kind: 'waitUntil', tick: 214 },
            { kind: 'jump', holdJumpTicks: 26 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Holds Seal I',
          actions: [
            { kind: 'runTo', x: 266 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 572 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'jumpTo', x: 744, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1240, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Waits under the shelf: your step',
          actions: [
            { kind: 'runTo', x: 726 },
            { kind: 'jumpTo', x: 980, holdJumpTicks: 26 },
            { kind: 'runTo', x: 1170 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Flips Lever A, holds Seal III',
          actions: [
            { kind: 'waitUntil', tick: 240 },
            { kind: 'runTo', x: 320 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 726 },
        { kind: 'jumpTo', x: 980, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1120 },
        { kind: 'waitUntil', tick: 440 },
        { kind: 'jumpTo', x: 1170, holdJumpTicks: 26 },
        { kind: 'jumpTo', x: 1220, holdJumpTicks: 26 },
        { kind: 'runTo', x: 1300, maxTicks: 120 },
        { kind: 'runTo', x: 1440, maxTicks: 120 },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Holds Seal V on the pillar',
          actions: [
            { kind: 'runTo', x: 626 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Crosses in one block: half of Seal VI',
          actions: [
            { kind: 'runTo', x: 650 },
            { kind: 'waitUntil', tick: 241 },
            { kind: 'runTo', x: 1560 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 620 },
        { kind: 'waitUntil', tick: 395 },
        { kind: 'runTo', x: 1540, maxTicks: 400 },
        { kind: 'wait', ticks: 4 },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    },
  ],
};
