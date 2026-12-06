import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Quay and pier tops, the races' full line and their beds. */
const TOP = 240;
const FULL = 260;
const BED = 500;
/** The cellar floor under the hatch. */
const CELLAR = 400;

/** Both echoes let go of their rings on this tick. */
const T_RELEASE = 420;

/**
 * Daily N10 · Backwash (plans/daily/challenges/new_n10.md), Iron & Tide,
 * Adept. A mill with two races, one each side of the mill-house pier, and
 * a great wheel over each (`flywheels.ts`). Each race has a drain sluice
 * worked by a ring on the far quay (`sluices.ts`): pulled, the race drains;
 * let go, it fills back up. A wheel turns while its race's water moves:
 * backward while it drains, forward while it fills, and for one second
 * after. The hatch in the pier over the cellar (and the exit) opens only
 * while both wheels turn forward.
 *
 * So the door opens when the rings are let go, not pulled, and both races
 * must be filling at once. A race fills in 1.5 s and its wheel coasts 1 s:
 * a 2.5 s window from each release. From the far quays the hatch is a swim
 * of 4 s and more, so nobody lets go of a ring and makes it in time.
 *
 * - Echo 1 swims the west race to its quay, pulls ring S-A and holds it
 *   (the race drains), and lets go at 7 s.
 * - Echo 2 does the same on the east side with S-B and lets go with it.
 * - You wait on the hatch. Both races fill, both wheels turn forward, the
 *   hatch drops you into the cellar and you walk to the exit.
 */
export const DAILY_N10: LevelDef = {
  id: 'daily-n10-backwash',
  dayLabel: 'Daily 25 • Iron & Tide',
  title: 'Backwash',
  subtitle: 'The wheels turn when you let go.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 9000,
  parMoves: 12,
  echoVault: false,
  chain: { tier: 1, showArc: true },
  spawn: spawnOn(840, TOP),
  platforms: [
    block('bw-wall-w', 0, 0, 25),
    block('bw-quay-w', 25, TOP, 295),
    block('bw-bed-a', 320, BED, 480),
    // The mill-house pier: a cellar under a hatch in its deck.
    block('bw-pier-w', 800, TOP, 100),
    block('bw-lip-w', 900, TOP, 40, 20),
    block('bw-lip-e', 1000, TOP, 40, 20),
    block('bw-cellar', 900, CELLAR, 140),
    block('bw-pier-e', 1040, TOP, 80),
    {
      id: 'bw-hatch',
      x: 940,
      y: TOP,
      width: 60,
      height: 20,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'bw-wheel-a',
      controlledBySwitchIds: ['bw-wheel-a', 'bw-wheel-b'],
    },
    block('bw-bed-b', 1120, BED, 480),
    block('bw-quay-e', 1600, TOP, 295),
    block('bw-wall-e', 1895, 0, 25),
  ],
  water: [
    {
      id: 'bw-race-a',
      x: 320,
      y: FULL,
      width: 480,
      height: BED - FULL,
      startY: FULL,
    },
    {
      id: 'bw-race-b',
      x: 1120,
      y: FULL,
      width: 480,
      height: BED - FULL,
      startY: FULL,
    },
  ],
  sluices: [
    {
      id: 'bw-s-a',
      waterId: 'bw-race-a',
      levels: [FULL, BED],
      ratePxPerSec: 160,
      handle: { x: 150, y: TOP - 19 },
      slotDir: -1,
    },
    {
      id: 'bw-s-b',
      waterId: 'bw-race-b',
      levels: [FULL, BED],
      ratePxPerSec: 160,
      handle: { x: 1770, y: TOP - 19 },
      slotDir: 1,
    },
  ],
  flywheels: [
    {
      id: 'bw-wheel-a',
      sluiceId: 'bw-s-a',
      x: 720,
      y: 190,
      radius: 60,
      spinDownTicks: 60,
    },
    {
      id: 'bw-wheel-b',
      sluiceId: 'bw-s-b',
      x: 1200,
      y: 190,
      radius: 60,
      spinDownTicks: 60,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 990,
    y: CELLAR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Pull a ring and its race drains: the wheel turns backward. Let go and it fills: forward.',
    'The hatch opens only while both wheels turn forward, and a wheel stops a second after its race is full.',
    'Nobody lets go of a ring and swims back in time. Let go together.',
  ],
};

/** Swim a race to its far quay and hold its drain ring until T_RELEASE. */
const keeper = (
  swimX: number,
  standX: number,
  face: -1 | 1
): WaypointAction[] => [
  { kind: 'swimTo', x: swimX, maxTicks: 500 },
  { kind: 'runTo', x: standX },
  { kind: 'face', dir: face },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 12 },
  { kind: 'waitUntil', tick: T_RELEASE },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 200 },
];

export const DAILY_N10_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'West keeper: drains race A, lets go',
      actions: keeper(280, 60, 1),
    },
    {
      roleLabel: 'East keeper: drains race B, lets go with it',
      actions: keeper(1640, 1860, -1),
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 970 },
    { kind: 'waitForSwitch', switchId: 'bw-wheel-a', maxTicks: 900 },
    { kind: 'wait', ticks: 30 },
    { kind: 'runTo', x: 990, maxTicks: 200 },
  ],
};
