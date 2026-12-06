import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** A 40 px crumbling stone (or a wider one on the climb). */
const stone = (id: string, x: number, y: number, width = 40): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 24,
  style: 'stone',
  crumble: true,
});

/**
 * Daily 3 · Crumble Clockwork (plans/daily/challenges/daily_003.md). Five
 * crumbling stones cross a death pit; a climb of three more leads to the
 * exit shelf. Trapdoor stone S4 drops echo 1 into the cup onto plate A, and
 * its head then fills S4's footprint, so S4 never regrows: echo 1 becomes
 * the stone. Echo 2 crosses once the stones regrow and holds plate B on the
 * climb. You cross last, on the regrow timetable both echoes set.
 */
export const DAILY_003: LevelDef = {
  id: 'daily-003-crumble-clockwork',
  dayLabel: 'Daily 10 • Echo Drills',
  title: 'Crumble Clockwork',
  subtitle: 'The floor keeps time. Your echoes keep breaking it.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 22000,
  parMoves: 20,
  echoVault: false,
  spawn: spawnOn(60, 400),
  platforms: [
    // Screen 1: the chasm (x 360–1160 is a death pit).
    block('cc-spawn', 25, 400, 335),
    stone('S1', 480, 400),
    stone('S2', 620, 400),
    stone('S3', 760, 400),
    // The trapdoor, and the cup one body-height under it.
    stone('S4', 900, 400),
    block('cc-cup', 900, 440, 40, 20),
    // S5 sits 260 px past S3, so a running jump can't skip the trapdoor.
    stone('S5', 1060, 400),
    // Screen 2: the landing and the crumble climb.
    block('cc-landing', 1160, 400, 735),
    stone('C1', 1360, 320, 80),
    stone('C2', 1480, 240, 80),
    stone('C3', 1600, 160, 80),
    block('sh-b', 1240, 240, 120, 24),
    block('exit-shelf', 1720, 160, 175, 24),
  ],
  switches: [
    {
      id: 'pA',
      x: 900,
      y: 440,
      width: 40,
      color: 'amber',
      label: 'Cup',
      wirePoints: [
        { x: 920, y: 460 },
        { x: 920, y: 520 },
        { x: 1700, y: 520 },
        { x: 1700, y: 200 },
        { x: 1760, y: 200 },
      ],
    },
    {
      id: 'pB',
      x: 1280,
      y: 240,
      width: 40,
      color: 'amber',
      label: 'Shelf',
      wirePoints: [
        { x: 1300, y: 240 },
        { x: 1300, y: 120 },
        { x: 1780, y: 120 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1780,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pA', 'pB'],
    requiresKey: false,
  },
  hints: [
    'Stand on the hinged stone and let it drop you into the cup.',
    'A body in the cup keeps the trapdoor from growing back: its head is the new stone.',
    'Every stone regrows 5 s after it falls. Wait for the ring, then go.',
  ],
};

/**
 * Launch ticks from the edge, a hop ahead of S1's regrow so the landing
 * comes just after it: behind echo 1 it regrows at 435, behind echo 2 at 770.
 */
const ECHO_2_LAUNCH = 407;
const RUNNER_LAUNCH = 745;

/** Quick low hops between the chasm stones. */
const HOP = 4;

/** The crossing every body makes: S1, S2, S3, then the trapdoor's spot. */
const CHASM: WaypointAction[] = [
  { kind: 'jumpTo', x: 492, holdJumpTicks: HOP },
  { kind: 'jumpTo', x: 632, holdJumpTicks: HOP },
  { kind: 'jumpTo', x: 772, holdJumpTicks: HOP },
  { kind: 'jumpTo', x: 914, holdJumpTicks: HOP },
];

/** From the head-stone over to S5 (a full hop: it's 120 px). */
const TO_S5: WaypointAction = { kind: 'jumpTo', x: 1072, holdJumpTicks: 12 };

/**
 * Echo 1 breaks S1–S4 at once; S4 drops it onto plate A. Echo 2 crosses as
 * the stones regrow behind echo 1 and climbs to plate B. You cross as they
 * regrow behind echo 2, then wait on the landing for C1 and C2.
 */
export const DAILY_003_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops through the trapdoor onto the cup: the new stone',
      actions: [
        { kind: 'runTo', x: 356 },
        ...CHASM,
        { kind: 'waitForCrumble', platformId: 'S4', phase: 'gone' },
        { kind: 'wait', ticks: 30 },
      ],
    },
    {
      roleLabel: 'Crosses on the regrown stones, holds the shelf plate',
      actions: [
        { kind: 'runTo', x: 356 },
        { kind: 'waitUntil', tick: ECHO_2_LAUNCH },
        ...CHASM,
        TO_S5,
        // A long hop onto the landing, then straight up onto C1.
        { kind: 'jumpTo', x: 1236 },
        { kind: 'jumpTo', x: 1384 },
        { kind: 'jumpTo', x: 1504 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 356 },
    { kind: 'waitUntil', tick: RUNNER_LAUNCH },
    ...CHASM,
    TO_S5,
    { kind: 'jumpTo', x: 1180, holdJumpTicks: HOP },
    { kind: 'runTo', x: 1330 },
    { kind: 'waitForCrumble', platformId: 'C1', phase: 'solid' },
    { kind: 'jumpTo', x: 1384 },
    { kind: 'waitForCrumble', platformId: 'C2', phase: 'solid' },
    { kind: 'jumpTo', x: 1504 },
    { kind: 'jumpTo', x: 1624 },
    { kind: 'jumpTo', x: 1740 },
    { kind: 'runTo', x: 1800 },
  ],
};
