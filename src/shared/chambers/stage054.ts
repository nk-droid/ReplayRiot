import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A glass pane on the upper gallery (`glass.ts`). */
const pane = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: 260,
  width,
  height: 20,
  style: 'glass',
});

/** One leaf of the exit door: open while its hourglass runs. */
const leaf = (id: string, x: number, timer: string): PlatformDef => ({
  id,
  x,
  y: 280,
  width: 20,
  height: 140,
  style: 'bridge',
  controlledBySwitchId: timer,
  behavior: 'retract',
});

/**
 * Stage 54 · Breach the Glass (plans/campaign/stages/stage_054.md). Two
 * sentinels roll along a glass-paned gallery, and under each pane is a
 * sealed cell whose floor is an hourglass button. The exit door's two
 * leaves open only while both buttons run. Echo 1 walks up to pane GA and
 * lets sentinel A eat it there: A dozes on the pane, its weight breaks it
 * after 2.5 s, and it drops onto button TA. Echo 2 waits outside A's patrol
 * until A dozes, walks past it, and feeds sentinel B on pane GB2 a couple
 * of seconds later. You follow echo 2 past both dozing sentinels, drop
 * through the hole into the exit room and walk out while both hourglasses
 * run (their windows overlap for 3.4 s).
 *
 * Engine pieces: timer switches (`timers.ts`, stage 52) and a fed sentinel
 * on glass (`vault.ts`): a sentinel dozing after a meal weighs the pane
 * under its centre, a sentinel over a broken pane falls, lands on the floor
 * below and keeps to it. A button counts a sleeping sentinel on it.
 *
 * Changes from the doc:
 * - Only a fed (dozing) sentinel weighs glass. A rolling one doesn't, so
 *   the panes don't crack and heal on every pass; an arrow-stunned one
 *   doesn't either, which drops the doc's double-stun alternative. With it
 *   you could drop both sentinels yourself, and no echo was needed.
 * - Door D is two leaves (x 1690 on TA, x 1710 on TB): no `switchGroups`.
 *   The exit portal is at x 1800 (doc 1780).
 * - The scripted run crosses each pane while its sentinel dozes on it (a
 *   sleeping sentinel is harmless) instead of jumping the broken panes;
 *   both work.
 * - Left out: bomb BB and brazier Z (the doc's alternative for sentinel B:
 *   you could light the barrel yourself, blast GB2 and free echo 2), the
 *   keepers' chain secret (a world-owned pre-tied chain isn't in the
 *   engine: post Q-s, pulley P-s, crate K-s, pane GS, plate P-s, door D-s,
 *   the alcove and its gold fragment; GS is stone), the Leech silhouette,
 *   the hourglass crack and the door's sand lamps.
 */
export const STAGE_054: LevelDef = {
  id: 'breach-the-glass',
  dayLabel: 'Lv 54 • Hourglass Vault',
  title: 'Breach the Glass',
  subtitle: 'The floor is the puzzle. Let the guards fall through it.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  hourglassCrackStage: 3,
  width: 1920,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 13000,
  parMoves: 16,
  echoVault: false,
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 260),
  platforms: [
    block('ceiling', 25, 0, 1870, 40),
    // Screen 1: the glass bridge over the pit, corridor A over cell A.
    block('u-1', 25, 260, 175),
    pane('gb', 200, 160),
    block('u-2', 360, 260, 180),
    pane('gs', 540, 40),
    block('u-3', 580, 260, 180),
    block('room-s', 520, 420, 80),
    block('alcove-floor', 620, 170, 110, 20),
    block('alcove-top', 620, 40, 110, 50),
    block('alcove-r', 710, 90, 20, 80),
    {
      id: 'd-s',
      x: 620,
      y: 90,
      width: 20,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'p-s',
      behavior: 'retract',
    },
    pane('ga', 760, 120),
    block('cell-a', 760, 420, 120),
    // Screen 2: corridor B over cell B, the drop hole, the exit room.
    block('u-4', 880, 260, 280),
    pane('gb2', 1160, 120),
    block('cell-b', 1160, 420, 120),
    block('u-5', 1280, 260, 160),
    block('room-roof', 1440, 260, 80, 20),
    block('u-6', 1560, 260, 335, 20),
    block('exit-room', 1440, 420, 455),
    leaf('door-a', 1690, 'ta'),
    leaf('door-b', 1710, 'tb'),
  ],
  switches: [
    {
      id: 'p-s',
      x: 540,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Keepers seal',
      wirePoints: [
        { x: 560, y: 420 },
        { x: 630, y: 420 },
        { x: 630, y: 170 },
      ],
    },
  ],
  timerSwitches: [
    { id: 'ta', x: 760, y: 420, width: 120, durationTicks: 300 },
    { id: 'tb', x: 1160, y: 420, width: 120, durationTicks: 300 },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'k-s', x: 544, y: 150, size: 32 }],
  posts: [{ id: 'q-s', x: 420, y: 260 }],
  pulleys: [
    {
      id: 'p-s-wheel',
      x: 560,
      y: 120,
      load: { kind: 'crate', id: 'k-s' },
      preTied: 'q-s',
    },
  ],
  goldFragment: { region: 3, x: 675, y: 146 },
  sentinels: [
    { id: 'sa', x: 810, y: 234, minX: 700, maxX: 920, speed: 100, radius: 22 },
    {
      id: 'sb',
      x: 1220,
      y: 234,
      minX: 1100,
      maxX: 1340,
      speed: 100,
      radius: 22,
    },
  ],
  key: null,
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Don’t stop on the glass bridge: it breaks under you.',
    'A sentinel that eats an echo dozes where it ate. On glass, its weight breaks the pane.',
    'Both hourglasses must run at once. Feed the second sentinel soon after the first.',
  ],
};

export const STAGE_054_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Feeds itself to sentinel A on pane GA',
      actions: [
        { kind: 'runTo', x: 740 },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Crosses past the dozing A, feeds itself to sentinel B on GB2',
      actions: [
        { kind: 'runTo', x: 640 },
        { kind: 'waitForSentinel', sentinelId: 'sa', asleep: true },
        { kind: 'runTo', x: 1060 },
        { kind: 'runTo', x: 1140 },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 620 },
    { kind: 'waitForSentinel', sentinelId: 'sa', asleep: true },
    { kind: 'runTo', x: 1040 },
    { kind: 'waitForSentinel', sentinelId: 'sb', asleep: true },
    { kind: 'runTo', x: 1540 },
    { kind: 'runTo', x: 1670 },
    { kind: 'waitForTimer', id: 'tb', until: 'on' },
    { kind: 'runTo', x: 1800, maxTicks: 200 },
  ],
};
