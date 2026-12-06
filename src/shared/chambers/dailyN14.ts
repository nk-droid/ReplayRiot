import type { LevelDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The gallery's walking surface. */
const GALLERY = 240;
/** Its slab is the cages' ceiling. */
const SLAB = 40;
/** The cage floors and the drop-shaft floors. */
const FLOOR = 440;
/** Where the wires and the gargoyles' arrows run (shin height). */
const SHIN = FLOOR - 10;

/** A cage plate: only a stunned mite weighs it (bodies can't get in). */
const cagePlate = (id: string, x: number, label: string): SwitchDef => ({
  id,
  x,
  y: FLOOR,
  width: 40,
  color: 'amber',
  label,
  enemyWeight: 'restrained',
  wirePoints: [
    { x: x + 20, y: FLOOR },
    { x: x + 20, y: FLOOR + 20 },
    { x: 1180, y: FLOOR + 20 },
    { x: 1180, y: GALLERY + SLAB },
  ],
});

/**
 * Daily N14 · Mousetrap (Wind-Up Menagerie, adept). Two tick mites patrol
 * sealed cages under the gallery. Each cage plate feels only a stunned
 * mite, and the door wants both plates at once. The only stuns in the room
 * are two gargoyles in the cages' west walls, and each one's wire lies at
 * the bottom of a drop shaft nobody climbs out of: one echo, one shot.
 *
 * - The gargoyle's arrow stops at the first thing it meets, so it must
 *   find the mite at the west end of its cage, on the plate (a ~75-tick
 *   window each lap).
 * - The mites run half a lap apart, so the two 3 s stuns only just meet:
 *   echo 1 fires cage A's trap as late in its window as it can, echo 2
 *   fires cage B's as early as it can, and you walk into the door in the
 *   second they share.
 *
 * You can't trip a wire and still reach the door (the shafts are dead
 * ends), and one echo can only ever fall down one shaft.
 */
export const DAILY_N14: LevelDef = {
  id: 'daily-n14-mousetrap',
  dayLabel: 'Daily 26 • Wind-Up Menagerie',
  title: 'Mousetrap',
  subtitle: 'Only a sleeping mite holds a cage plate.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  width: 1280,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 8000,
  parMoves: 14,
  echoVault: false,
  spawn: spawnOn(50, GALLERY),
  platforms: [
    block('mt-wall-w', 0, 0, 20),
    block('mt-wall-e', 1260, 0, 20),
    block('mt-floor', 20, FLOOR, 1240),
    // The gallery, broken by the two drop shafts (x 140–200 and 560–620).
    block('mt-gal-w', 20, GALLERY, 120, SLAB),
    block('mt-gal-mid', 200, GALLERY, 360, SLAB),
    block('mt-gal-e', 620, GALLERY, 640, SLAB),
    // Under the gallery: solid stone, the shaft walls and the two cages.
    block('mt-fill-w', 20, GALLERY + SLAB, 120, FLOOR - GALLERY - SLAB),
    block('mt-wall-a', 200, GALLERY + SLAB, 20, FLOOR - GALLERY - SLAB),
    block('mt-wall-ab', 540, GALLERY + SLAB, 20, FLOOR - GALLERY - SLAB),
    block('mt-wall-b', 620, GALLERY + SLAB, 20, FLOOR - GALLERY - SLAB),
    block('mt-fill-e', 960, GALLERY + SLAB, 300, FLOOR - GALLERY - SLAB),
  ],
  switches: [cagePlate('pa', 240, 'A'), cagePlate('pb', 660, 'B')],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  mites: [
    { id: 'mite-a', x: 300, y: FLOOR, dir: -1 },
    { id: 'mite-b', x: 878, y: FLOOR, dir: 1 },
  ],
  tripwires: [
    { id: 'wa', x1: 144, x2: 196, y: SHIN, trapIds: ['ga'] },
    { id: 'wb', x1: 564, x2: 616, y: SHIN, trapIds: ['gb'] },
  ],
  arrowTraps: [
    { id: 'ga', x: 224, y: SHIN, dir: 1 },
    { id: 'gb', x: 644, y: SHIN, dir: 1 },
  ],
  key: null,
  exit: {
    x: 1180,
    y: GALLERY,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa', 'pb'],
    requiresKey: false,
  },
  hints: [
    'A cage plate feels only a stunned mite. Walking mites don’t count.',
    'The wire at the bottom of a shaft fires the gargoyle in the cage beside it. Its arrow stuns the first thing it meets.',
    'A stun lasts 3 s. Catch the first mite late on its plate and the second one early.',
  ],
};

export const DAILY_N14_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Drops down shaft B: mite B stunned late on its plate',
      actions: [
        { kind: 'runTo', x: 124 },
        { kind: 'jumpTo', x: 230 },
        { kind: 'runTo', x: 546 },
        { kind: 'waitUntil', tick: 230 },
        { kind: 'runTo', x: 590 },
      ],
    },
    {
      roleLabel: 'Drops down shaft A: mite A stunned early on its plate',
      actions: [
        { kind: 'runTo', x: 124 },
        { kind: 'waitUntil', tick: 360 },
        { kind: 'runTo', x: 170 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 124 },
    { kind: 'jumpTo', x: 230 },
    { kind: 'runTo', x: 546 },
    { kind: 'jumpTo', x: 650 },
    { kind: 'runTo', x: 1180 },
    { kind: 'wait', ticks: 300 },
  ],
};
