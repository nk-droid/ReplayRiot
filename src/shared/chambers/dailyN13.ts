import type { LevelDef } from '../levels';
import type { CrusherDef } from '../machines';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

const FLOOR = 440;
/** Each press hangs over its own 240 px bed of spikes. */
const BED = 240;
const BED_1 = 200;
const BED_2 = 540;

/**
 * A press as wide as the spike bed under it: down (lethal) 45 of every 150
 * ticks after a 30-tick glow, up the other 105.
 */
const press = (id: string, x: number, firstSlamTick: number): CrusherDef => ({
  id,
  x,
  width: BED,
  topY: 150,
  bottomY: FLOOR,
  periodTicks: 150,
  firstSlamTick,
  slamTicks: 45,
  telegraphTicks: 30,
});

/**
 * Daily N13 · Stone Under the Hammer (Wind-Up Menagerie, novice). Two
 * presses hammer two spike beds that are too wide to jump. An echo that
 * dies on the spikes turns to stone, and a statue in a press's column jams
 * every slam that starts on it: one body is both the bridge and the brake.
 *
 * - Echo 1 waits at bed 1 for P1 to lift and jumps in: its statue stands
 *   near the far side of the bed and P1 never falls again.
 * - Echo 2 hops across on echo 1's statue, waits at bed 2 for P2 to lift
 *   and jumps in the same way.
 * - You hop both statues to the door; neither press can fall on stone.
 *
 * The beds are 240 px: a running jump covers ~200 and a jump off a
 * standing echo's head falls ~20 px short, so a statue is the only way
 * over. (Two stacked echoes leaning out over bed 1 do clear it, but that
 * spends both echoes and leaves bed 2 bare.) An echo that is in a column
 * when its press slams is shattered and leaves nothing behind.
 */
export const DAILY_N13: LevelDef = {
  id: 'daily-n13-stone-under-the-hammer',
  dayLabel: 'Daily 0 • Wind-Up Menagerie',
  title: 'Stone Under the Hammer',
  subtitle: 'A hammer can’t fall on stone.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 5,
  parTimeMs: 9500,
  parMoves: 12,
  echoVault: false,
  spawn: spawnOn(60, FLOOR),
  platforms: [
    block('sh-wall-w', 0, 0, 20),
    block('sh-floor', 20, FLOOR, 920),
    block('sh-wall-e', 940, 0, 20),
    // The press frame's beam (the heads hang under it).
    block('sh-beam', 180, 0, 620, 40),
  ],
  switches: [],
  lasers: [],
  spikes: [
    { id: 'sh-bed-1', x: BED_1, y: FLOOR, width: BED, orientation: 'up' },
    { id: 'sh-bed-2', x: BED_2, y: FLOOR, width: BED, orientation: 'up' },
  ],
  crushers: [press('P1', BED_1, 60), press('P2', BED_2, 135)],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 870,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The spike beds are too wide to jump. An echo that dies on spikes becomes a stone step.',
    'A press can’t slam down on a statue in its column. One stone jams it for good.',
    'Jump in just after a press lifts. An echo caught in a slam leaves nothing behind.',
  ],
};

export const DAILY_N13_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Turns to stone in bed 1 as P1 lifts',
      actions: [
        { kind: 'runTo', x: 182 },
        { kind: 'waitForCrusher', id: 'P1', phase: 'slam' },
        { kind: 'waitForCrusher', id: 'P1', phase: 'up' },
        { kind: 'jumpTo', x: 430 },
      ],
    },
    {
      roleLabel: 'Crosses on echo 1, turns to stone in bed 2 as P2 lifts',
      actions: [
        { kind: 'runTo', x: 182 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'jumpTo', x: 400 },
        { kind: 'jumpTo', x: 480 },
        { kind: 'runTo', x: 520 },
        { kind: 'waitForCrusher', id: 'P2', phase: 'slam' },
        { kind: 'waitForCrusher', id: 'P2', phase: 'up' },
        { kind: 'jumpTo', x: 770 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 182 },
    { kind: 'waitUntil', tick: 300 },
    { kind: 'jumpTo', x: 400 },
    { kind: 'jumpTo', x: 480 },
    { kind: 'runTo', x: 520 },
    { kind: 'jumpTo', x: 740 },
    { kind: 'jumpTo', x: 850 },
    { kind: 'runTo', x: 870 },
  ],
};
