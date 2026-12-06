import type { LevelDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The gallery's walking surface. */
const GALLERY = 258;
/** The underside of its slab (the trenches' ceiling). */
const SLAB_BOTTOM = 300;
/** The trench floors. */
const FLOOR = 440;
/**
 * The shelves: 90 px over the trench floors (a mite springs that high at
 * most) and 92 px under the gallery (one more than it can).
 */
const SHELF = 350;
const SHELF_W = 64;
const SHELF_A = 456;
const SHELF_B = 600;
/** The heavy plate on trench B's floor, and the hole over it. */
const HEAVY = 920;
const DOOR_X = 1180;

/** A plate wired along the trench floor and up into the door. */
const plate = (
  id: string,
  x: number,
  y: number,
  width: number,
  label: string,
  extra: Partial<SwitchDef> = {}
): SwitchDef => ({
  id,
  x,
  y,
  width,
  color: 'amber',
  label,
  wirePoints: [
    { x: x + width / 2, y },
    { x: x + width / 2, y: FLOOR + 24 },
    { x: DOOR_X, y: FLOOR + 24 },
    { x: DOOR_X, y: SLAB_BOTTOM },
  ],
  ...extra,
});

/**
 * Daily N15 · Hired Hands (Wind-Up Menagerie, expert). The door wants four
 * bodies: both shelf plates and two on the heavy plate. You have two echoes
 * and you must be at the door. The other two bodies are the tick mites in
 * the trenches: a mite springs onto a ledge up to 90 px above it where
 * someone stands, and a mite on a 64 px shelf turns at both edges and
 * never steps off its plate again.
 *
 * - You drop onto shelf A, wait for mite A to wind up under you, and jump
 *   back out through the hole before it lands: it paces shelf A for good.
 * - Echo 1 does the same at shelf B. Trench B is clear once mite B is up,
 *   so echo 1 walks on and drops through the last hole onto the heavy
 *   plate.
 * - Echo 2 drops onto the heavy plate after it.
 *
 * The shelves sit 92 px under the gallery, so no mite springs from a shelf
 * up onto the gallery, and the trenches are 182 px deep: whoever drops into
 * one stays there. The heavy plate feels no enemy, and a mite never reaches
 * it from below.
 */
export const DAILY_N15: LevelDef = {
  id: 'daily-n15-hired-hands',
  dayLabel: 'Daily 47 • Wind-Up Menagerie',
  title: 'Hired Hands',
  subtitle: 'Four bodies, three of you. The mites will work for a lift.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1280,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 12000,
  parMoves: 22,
  echoVault: false,
  spawn: spawnOn(50, GALLERY),
  platforms: [
    block('hh-wall-w', 0, 0, 20),
    block('hh-wall-e', 1260, 0, 20),
    block('hh-floor', 20, FLOOR, 1240),
    // The gallery slab, holed over shelf A, shelf B and the heavy plate.
    block('hh-gal-1', 20, GALLERY, SHELF_A - 20, SLAB_BOTTOM - GALLERY),
    block(
      'hh-gal-2',
      SHELF_A + SHELF_W,
      GALLERY,
      SHELF_B - SHELF_A - SHELF_W,
      SLAB_BOTTOM - GALLERY
    ),
    block(
      'hh-gal-3',
      SHELF_B + SHELF_W,
      GALLERY,
      HEAVY - SHELF_B - SHELF_W,
      SLAB_BOTTOM - GALLERY
    ),
    block(
      'hh-gal-4',
      HEAVY + 80,
      GALLERY,
      1260 - HEAVY - 80,
      SLAB_BOTTOM - GALLERY
    ),
    // Under the slab: stone, trench A (x 180–520), stone, trench B (600–1040).
    block('hh-fill-w', 20, SLAB_BOTTOM, 160, FLOOR - SLAB_BOTTOM),
    block(
      'hh-fill-mid',
      SHELF_A + SHELF_W,
      SLAB_BOTTOM,
      80,
      FLOOR - SLAB_BOTTOM
    ),
    block('hh-fill-e', 1040, SLAB_BOTTOM, 220, FLOOR - SLAB_BOTTOM),
    // The two shelves.
    block('hh-shelf-a', SHELF_A, SHELF, SHELF_W, FLOOR - SHELF),
    block('hh-shelf-b', SHELF_B, SHELF, SHELF_W, FLOOR - SHELF),
  ],
  switches: [
    plate('pa', SHELF_A + 12, SHELF, 40, 'A'),
    plate('pb', SHELF_B + 12, SHELF, 40, 'B'),
    plate('ph', HEAVY, FLOOR, 80, 'Heavy', {
      weight: 2,
      enemyWeight: 'none',
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  mites: [
    { id: 'mite-a', x: 300, y: FLOOR, dir: 1 },
    { id: 'mite-b', x: 820, y: FLOOR, dir: 1 },
  ],
  key: null,
  exit: {
    x: DOOR_X,
    y: GALLERY,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa', 'pb', 'ph'],
    requiresKey: false,
  },
  hints: [
    'Count the bodies the door wants. You are one, your echoes are two.',
    'A tick mite springs onto a ledge just above it when someone stands there.',
    'A mite on a short shelf turns at both edges and never leaves its plate.',
    'Get off the shelf before the mite lands, or it stings you.',
  ],
};

export const DAILY_N15_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Calls mite B up onto shelf B, then holds the heavy plate',
      actions: [
        { kind: 'runTo', x: 430 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'runTo', x: 580 },
        { kind: 'runTo', x: 632 },
        { kind: 'waitForMite', id: 'mite-b', x: 700, dir: -1, maxTicks: 900 },
        { kind: 'wait', ticks: 8 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 960 },
        { kind: 'wait', ticks: 60 },
      ],
    },
    {
      roleLabel: 'Holds the heavy plate',
      actions: [
        { kind: 'runTo', x: 430 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'runTo', x: 580 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 960 },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 488 },
    { kind: 'waitForMite', id: 'mite-a', x: 420, dir: 1, maxTicks: 900 },
    { kind: 'wait', ticks: 8 },
    { kind: 'jumpTo', x: 560 },
    { kind: 'jumpTo', x: 700 },
    { kind: 'runTo', x: 900 },
    { kind: 'jumpTo', x: 1030 },
    { kind: 'runTo', x: DOOR_X },
    { kind: 'wait', ticks: 300 },
  ],
};
