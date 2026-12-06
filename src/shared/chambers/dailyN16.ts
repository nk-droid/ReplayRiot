import type { LevelDef } from '../levels';
import type { CrusherDef } from '../machines';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The upper floor you start on (and the boarding perch). */
const UPPER = 160;
/** The spike road's surface. */
const ROAD = 300;
/** The mite's trench under the alcove: 90 px below the road. */
const TRENCH = 390;
/** The alcove's low roof (44 px of headroom: nobody jumps the mite there). */
const ALCOVE_ROOF = 256;
/** The anvil in the press's column, high over the road. */
const ANVIL = 210;
const ANVIL_X = 920;
const LANDING = 250;
const DOOR_X = 1500;

/**
 * The hammer: a 120 px press over the road, down (lethal) 80 of every 140
 * ticks after a 30-tick glow. A rider on the ferry needs ~95 ticks to pass
 * under it; it is up for 60.
 */
const hammer: CrusherDef = {
  id: 'hammer',
  x: 900,
  width: 120,
  topY: 150,
  bottomY: ROAD,
  periodTicks: 140,
  firstSlamTick: 100,
  slamTicks: 80,
  telegraphTicks: 30,
};

/**
 * Daily N16 · Ferryman’s Toll (Wind-Up Menagerie, master). A road of
 * spikes runs the length of the hall under a hammer, and nothing walks it
 * but a tick mite. A walking mite treads spikes unharmed, and whoever lands
 * on its back rides it 2 px above the points. The only mite is shut in a
 * trench under the alcove, 90 px below the road.
 *
 * - Echo 1 drops through the slot into the alcove. The mite springs up to
 *   it and stings it (the roof is too low to hop onto its back, the slot
 *   too high to climb out), and now the mite walks the road.
 * - Echo 2 drops off the perch onto the mite as it passes, rides it toward
 *   the hammer and jumps onto the spiked anvil in the hammer's column while
 *   it is up: a statue there jams every slam. (A statue on the road jams
 *   it too, but the mite turns at statues and the ferry never gets by.)
 * - You board from the perch just ahead of echo 2, ride under the jammed
 *   hammer to the end of the road and hop up to the door.
 */
export const DAILY_N16: LevelDef = {
  id: 'daily-n16-ferrymans-toll',
  dayLabel: 'Daily 69 • Wind-Up Menagerie',
  title: 'Ferryman’s Toll',
  subtitle: 'One echo calls the ferry. One pays the hammer.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 1600,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 20000,
  parMoves: 24,
  echoVault: false,
  spawn: spawnOn(60, UPPER),
  platforms: [
    block('ft-wall-w', 0, 0, 20),
    block('ft-wall-e', 1580, 0, 20),
    // The upper floor: thick over the alcove (its low roof), with the slot
    // into it, then thin over the perch where the ferry is boarded.
    block('ft-upper-1', 20, UPPER, 200, ALCOVE_ROOF - UPPER),
    block('ft-upper-2', 268, UPPER, 152, ALCOVE_ROOF - UPPER),
    block('ft-perch', 420, UPPER, 100, 40),
    // Stone west of the alcove, the slab over the trench, the trench floor.
    block('ft-stone-w', 20, ALCOVE_ROOF, 180),
    block('ft-slab', 200, ROAD, 220, 20),
    block('ft-trench', 200, TRENCH, 220),
    // The road, the anvil in the hammer's column, the landing.
    block('ft-road', 420, ROAD, 980),
    block('ft-anvil', ANVIL_X, ANVIL, 80, 16),
    block('ft-landing', 1400, LANDING, 180),
  ],
  switches: [],
  lasers: [],
  spikes: [
    { id: 'ft-road-spikes', x: 300, y: ROAD, width: 1100, orientation: 'up' },
    {
      id: 'ft-anvil-spikes',
      x: ANVIL_X,
      y: ANVIL,
      width: 80,
      orientation: 'up',
    },
  ],
  crushers: [hammer],
  crates: [],
  sentinels: [],
  mites: [{ id: 'ferry', x: 300, y: TRENCH, dir: 1 }],
  key: null,
  exit: {
    x: DOOR_X,
    y: LANDING,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A walking mite treads spikes unharmed, and you can ride on its back.',
    'A mite springs up onto a ledge just above it when someone stands there.',
    'The hammer is too quick for the ferry. Stone in its column jams it.',
    'Don’t leave the stone on the road: the mite turns back at a statue.',
  ],
};

export const DAILY_N16_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops into the alcove and calls the mite up onto the road',
      actions: [{ kind: 'runTo', x: 244 }],
    },
    {
      roleLabel: 'Rides the ferry and turns to stone on the hammer’s anvil',
      actions: [
        { kind: 'runTo', x: 196 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 512 },
        { kind: 'waitForMite', id: 'ferry', x: 488, dir: 1, maxTicks: 900 },
        { kind: 'walk', dir: 1, ticks: 6 },
        { kind: 'waitForMite', id: 'ferry', x: 790, dir: 1, maxTicks: 900 },
        { kind: 'jumpTo', x: 960 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 196 },
    { kind: 'jumpTo', x: 300 },
    { kind: 'runTo', x: 512 },
    { kind: 'waitForMite', id: 'ferry', x: 482, dir: 1, maxTicks: 900 },
    { kind: 'walk', dir: 1, ticks: 6 },
    { kind: 'waitForMite', id: 'ferry', x: 1386, maxTicks: 900 },
    { kind: 'jumpTo', x: 1440 },
    { kind: 'runTo', x: DOOR_X },
  ],
};
