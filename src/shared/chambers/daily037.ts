import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The shaft is four screens tall. */
const H = 2160;

/**
 * Daily 37 · Rising Sand (plans/daily/challenges/daily_037.md), Week 6
 * day 2. Spilled time-sand climbs the shaft from below (`WaterDef.rise` on
 * `lethal: 'timesand'`: it kills you and swallows echoes as it reaches
 * them). Your echoes build the ladder low down and the sand takes them;
 * every rung is timed for you, still on your way up.
 *
 * - The Lower Shaft (segment 1, sand from 3.5 s at 45 px/s): echo 1 drops
 *   off floor F0 into the sump (120 px down: no way back) and fires four 45°
 *   arrow steps over F0 into panel P1, the ladder up to L1; the sand
 *   swallows it at 4 s. Echo 2 climbs the ladder and stands on L2. You
 *   climb behind it, jump off its head to L3 (135 px), fire your own two
 *   steps into panel P2 on the west wall, and climb to the beacon.
 * - The Upper Shaft (segment 2, sand from 1 s at 75 px/s, 100 px under
 *   you): echo 1 runs onto spike patch A on L6 and turns to stone; echo 2
 *   climbs the statue to L7 and turns to stone on patch B. You climb both
 *   statues (L7 and L8 are 135 px up) and race the sand to the exit.
 *
 * Changes from the doc:
 * - Engine: time-sand rises (`water.ts` gives rising sand a surface;
 *   `simulation.ts` kills by it; `WaterRenderer` draws it gold with the
 *   rising-water wall scale). Still sand is unchanged.
 * - Engine: P1 is ironwood (`PanelDef.minFlight` 240): an arrow that has
 *   flown less than 240 px snaps on it. Without it anyone could build P1
 *   alone: from F0, or a rung, a 45° shot loosed mid-jump puts the next
 *   rung ~100 px up, so three arrows reached L1 (tested) and one echo
 *   built its own ladder, then stood on L2 for you. Every shot from F0 or
 *   a rung flies under 220 px; the sump's fly 256–595.
 * - P1 is fired from a sump below F0 that its archer can't climb out of
 *   (doc: from F0, the archer then free to climb). With a way back up, the
 *   sump archer climbed its own ladder and stood on L2: one echo.
 * - Segment 2's second job is a second statue (patch B on L7, the step to
 *   L8), not the doc's P3 archer: you could fire P3's steps yourself from
 *   L7, so segment 2 needed one echo.
 * - No chain rings (doc: four hauls). The climbs are ledges and steps, and
 *   the chain is left out of the kit.
 * - Each segment's sand is its own volume (`segment`), so the upper sand
 *   starts fresh at y 1200 rather than where the lower one stopped.
 * - Left out: statues crumbling in the sand, the per-ledge drowning marks
 *   on the gauge (the wall scale marks seconds), the Hourglass Grain reward.
 */
export const DAILY_037: LevelDef = {
  id: 'daily-037-rising-sand',
  dayLabel: 'Daily 38 • Clockwork Gauntlet',
  title: 'Rising Sand',
  subtitle: 'Your echoes build the ladder from below. The sand takes it.',
  bgKey: 'bg-shattered-hourglass-vault',
  bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
  width: 960,
  height: H,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 26000,
  parMoves: 40,
  echoVault: false,
  corruption: true,
  quiver: { stun: 4, resonance: 0 },
  spawn: spawnOn(836, 2020),
  segments: [
    {
      id: 'lower-shaft',
      title: 'The Lower Shaft',
      spawn: spawnOn(836, 2020),
      maxClones: 2,
      beacon: { x: 330, y: 1100 },
    },
    {
      id: 'upper-shaft',
      title: 'The Upper Shaft',
      spawn: spawnOn(316, 1100),
      maxClones: 2,
    },
  ],
  platforms: [
    block('rs-wall-w', 0, 0, 60, H),
    block('rs-wall-e', 900, 0, 60, H),
    block('rs-cap', 60, 0, 840, 300),
    // Segment 1 · The Lower Shaft.
    block('rs-sump', 60, 2140, 840, 20),
    ledge('f0', 760, 2020, 140),
    ledge('l1', 780, 1620, 120),
    ledge('l2', 560, 1540, 160),
    ledge('l3', 60, 1405, 480),
    ledge('l4', 60, 1180, 140),
    ledge('bl', 200, 1100, 220),
    // Segment 2 · The Upper Shaft.
    ledge('l5', 460, 1020, 140),
    ledge('l6', 640, 940, 180),
    ledge('l7', 700, 805, 200),
    ledge('l8', 560, 670, 140),
    ledge('l9', 760, 590, 140),
    ledge('l10', 560, 510, 140),
    ledge('ex', 60, 430, 460),
  ],
  panels: [
    // Ironwood: only the sump's long shots (256 px and up) hold.
    { id: 'p1', x: 900, y: 1660, width: 20, height: 440, minFlight: 240 },
    { id: 'p2', x: 40, y: 1220, width: 20, height: 180 },
  ],
  spikes: [
    { id: 'sp-a', x: 780, y: 940, width: 40, orientation: 'up' },
    { id: 'sp-b', x: 700, y: 805, width: 40, orientation: 'up' },
  ],
  water: [
    {
      id: 's1',
      x: 60,
      y: 1000,
      width: 840,
      height: H - 1000,
      lethal: 'timesand',
      rise: { pxPerSec: 45, startTick: 210 },
      segment: 0,
    },
    {
      id: 's2',
      x: 60,
      y: 300,
      width: 840,
      height: 960,
      startY: 1200,
      lethal: 'timesand',
      rise: { pxPerSec: 75, startTick: 60 },
      segment: 1,
    },
  ],
  switches: [],
  lasers: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 130,
    y: 430,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'From the floor your arrows only reach the bottom of the panel. Drop an echo into the sump: its long shots build the whole ladder, then the sand takes it.',
    'The long west ledge is out of reach from the short one below it unless you jump off an echo standing there.',
    'Spikes turn an echo to stone, and a statue is a step. You’ll need two.',
  ],
};

const shoot = (x: number, dir: -1 | 1 = 1): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir },
  { kind: 'fire', up: true },
];

/** Climb the P1 ladder (steps at x 860–900) onto L1, each rung once it's in. */
const climbP1 = (): WaypointAction[] => [
  ...[1, 2, 3, 4].flatMap((count): WaypointAction[] => [
    { kind: 'waitForArrowSteps', panelId: 'p1', count, maxTicks: 300 },
    { kind: 'jumpTo', x: 880 },
  ]),
  { kind: 'jumpTo', x: 860 },
];

export const DAILY_037_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Sump archer: fires the P1 ladder, then drowns',
          actions: [
            { kind: 'runTo', x: 740 },
            ...shoot(719),
            ...shoot(639),
            ...shoot(559),
            ...shoot(479),
            { kind: 'wait', ticks: 60 },
          ],
        },
        {
          roleLabel: 'Climbs the ladder and stands on L2: your step to L3',
          actions: [
            ...climbP1(),
            { kind: 'jumpTo', x: 600 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: [
        // Echo 2 is up on L1 and every rung is in; the first lasts to 400.
        { kind: 'waitUntil', tick: 290 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'jumpTo', x: 880 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'jumpTo', x: 680 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'jumpTo', x: 500 },
        ...shoot(121, -1),
        ...shoot(186, -1),
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 130 },
        { kind: 'jumpTo', x: 330 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Turns to stone on spike patch A: your step to L7',
          actions: [
            { kind: 'jumpTo', x: 520 },
            { kind: 'jumpTo', x: 700 },
            { kind: 'runTo', x: 800 },
            { kind: 'wait', ticks: 20 },
          ],
        },
        {
          roleLabel: 'Climbs statue A, turns to stone on patch B',
          actions: [
            { kind: 'jumpTo', x: 520 },
            { kind: 'jumpTo', x: 700 },
            { kind: 'waitUntil', tick: 120 },
            { kind: 'jumpTo', x: 773 },
            { kind: 'jumpTo', x: 773 },
            { kind: 'runTo', x: 720 },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'jumpTo', x: 520 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'jumpTo', x: 773 },
        { kind: 'jumpTo', x: 790 },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'jumpTo', x: 749 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'jumpTo', x: 820 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 130 },
      ],
    },
  ],
};
