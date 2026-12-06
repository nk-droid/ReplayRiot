import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 32 · Gear Rides (plans/campaign/stages/stage_032.md). The gallery's
 * machine floor: gear slabs on brass tracks over bottomless drops. m1, m4
 * shuttle on their own; mT, m3, m5 are switch-driven (`onSwitch`): out while
 * their bullseye or plate is held, home the moment it lets go.
 *
 * - Everyone rides m1 over pit 1. Echo 2 shoots the timer bullseye tT from
 *   F2: mT slides out of F2's face, and echo 2 (and you, beside it) cross
 *   gap T on it and board the lift m3.
 * - Echo 1 waits on F2 and steps onto pA once m3 is loaded: the lift
 *   carries you and echo 2 to the upper gallery and stays up.
 * - Echo 2 stuns the chime bat over G2, drops to HL, rides m4 out and
 *   jumps up onto L-C to hold pC. You step off HL onto m5's deck below;
 *   m5 carries you under the cellar pier to the far bank.
 *
 * Changes from the doc:
 * - Gap T (200 px) is a plain running jump with coyote time (the engine's
 *   reach on the flat is 244 px). A stone arch over it (underside y 340)
 *   stops every jump, so you have to ride mT; the doc's gap and 40 px
 *   steps stay (a 40 px step is a small hop in the engine, not a walk).
 * - mT rests 4 px below F2's top and rises flush as it clears F2's face.
 *   Flush under F2 it would pick up whoever stands there (echo 1 on pA)
 *   and drag them along when it slides home.
 * - From L-C a running jump reaches the far bank (260 px with a 200 px
 *   drop; the reach is ~318), so one echo would do. A stone pier hangs
 *   from the ceiling beside L-C down to y 370: m5's riders pass under it
 *   (heads at y 382), and nobody can jump past it.
 * - Echo 1 waits on F2 from ~4 s and steps onto pA at 9 s, once you and
 *   echo 2 are on the lift (the doc: on F2 by ~4 s, plate at 10 s).
 * - The secret: a level shot from m5 at bullseye tG slides slab mG out of
 *   the pier for 4 s; jump off m5 under it for the gold fragment hanging
 *   from its west end. It rests inside the pier, out of reach of every
 *   jump, and well under L-C (an echo on pC would pick it up there). The
 *   statue prop on m1 is left out.
 */
export const STAGE_032: LevelDef = {
  id: 'gear-rides',
  dayLabel: 'Lv 32 • Machine Floor',
  title: 'Gear Rides',
  subtitle: 'Every platform obeys a switch. Every switch needs a body.',
  bgKey: 'bg-pendulum-gallery',
  bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 28000,
  parMoves: 20,
  echoVault: false,
  teaches: ['gear-platform'],
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(46, 420),
  platforms: [
    // Screen 1: the exhibit track.
    block('gr-f1', 25, 420, 255),
    block('gr-f2', 760, 420, 100),
    block('gr-arch', 860, 300, 200, 40),
    block('gr-f2b', 1060, 420, 40),
    // Screen 2: the upper gallery, the high ledge and the cellar wall's foot.
    block('gr-g2', 1240, 140, 460, 40),
    ledge('gr-hl', 1700, 300, 310),
    block('gr-f3', 1700, 420, 310),
    // Screen 3: the plate ledge, the cellar pier and the far bank.
    block('gr-lc', 2300, 220, 80, 20),
    block('gr-pier', 2380, 0, 120, 370),
    block('gr-fb', 2640, 420, 240),
  ],
  switches: [
    {
      id: 'pA',
      x: 780,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Lift',
      wirePoints: [
        { x: 800, y: 420 },
        { x: 800, y: 270 },
        { x: 1114, y: 270 },
      ],
    },
    {
      id: 'pC',
      x: 2320,
      y: 220,
      width: 40,
      color: 'magenta',
      label: 'Cart',
      wirePoints: [
        { x: 2340, y: 220 },
        { x: 2340, y: 250 },
        { x: 2380, y: 250 },
        { x: 2380, y: 450 },
        { x: 2130, y: 450 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 2402, y: 286, moverId: 'mG' },
  targets: [
    { id: 'tT', x: 1060, y: 401, ticks: 240 },
    { id: 'tG', x: 2860, y: 401, ticks: 240 },
  ],
  bats: [{ id: 'bG2', minX: 1280, maxX: 1640, y: 100, startX: 1280, dir: 1 }],
  // Path points are deck centres (decks 120 × 20).
  movers: [
    {
      id: 'm1',
      width: 120,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 360, y: 430 },
        { x: 680, y: 430 },
      ],
      speed: 80,
    },
    {
      id: 'mT',
      width: 120,
      height: 20,
      mode: 'onSwitch',
      switchId: 'tT',
      // Tucked 4 px below F2's top while under it (a flush deck would pick
      // up whoever stands on F2 and drag them out); flush once clear.
      path: [
        { x: 800, y: 434 },
        { x: 920, y: 434 },
        { x: 924, y: 430 },
        { x: 960, y: 430 },
      ],
      speed: 80,
    },
    {
      id: 'm3',
      width: 120,
      height: 20,
      mode: 'onSwitch',
      switchId: 'pA',
      path: [
        { x: 1180, y: 430 },
        { x: 1180, y: 150 },
      ],
      speed: 70,
    },
    {
      id: 'm4',
      width: 120,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 2070, y: 310 },
        { x: 2240, y: 310 },
      ],
      speed: 60,
    },
    {
      id: 'm5',
      width: 120,
      height: 20,
      mode: 'onSwitch',
      switchId: 'pC',
      path: [
        { x: 2070, y: 430 },
        { x: 2570, y: 430 },
      ],
      speed: 100,
    },
    {
      id: 'mG',
      width: 60,
      height: 20,
      mode: 'onSwitch',
      switchId: 'tG',
      path: [
        { x: 2426, y: 310 },
        { x: 2346, y: 310 },
      ],
      speed: 60,
    },
  ],
  exit: {
    x: 2780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Gear slabs carry whoever stands on them. Some run on their own; others move only while their switch is held.',
    'Shoot the hourglass bullseye from the ledge past the first pit: the slab slides out for as long as it stays lit.',
    'The lift leaves when its plate is pressed. Be on it first, with the echo that will hold the far plate.',
    'Wait on the low slab under the high ledge; an echo on the magenta plate sends it across.',
  ],
};

/** Everyone boards m1 from F1's edge and rides it over pit 1. */
const RIDE_M1: WaypointAction[] = [
  { kind: 'runTo', x: 262 },
  { kind: 'jumpTo', x: 430 },
  { kind: 'waitForMover', moverId: 'm1', at: 'end' },
];

/** Hop onto mT once it's out, hop onto F2b, board the lift. */
const CROSS_GAP_T: WaypointAction[] = [
  { kind: 'waitForMover', moverId: 'mT', at: 'end' },
  { kind: 'jumpTo', x: 940 },
  { kind: 'jumpTo', x: 1080 },
  { kind: 'runTo', x: 1180 },
];

export const STAGE_032_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Rides m1, then holds the lift plate',
      actions: [
        ...RIDE_M1,
        // Waits on F2's west edge, clear of the plate, while the lift loads.
        { kind: 'runTo', x: 754 },
        { kind: 'waitUntil', tick: 540 },
        { kind: 'runTo', x: 800 },
      ],
    },
    {
      roleLabel: 'Lights the bullseye, stuns the bat, holds the cart plate',
      actions: [
        ...RIDE_M1,
        { kind: 'runTo', x: 845 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        ...CROSS_GAP_T,
        // 45° from the rising lift: the bat drops onto G2.
        { kind: 'waitUntil', tick: 704 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForMover', moverId: 'm3', at: 'end' },
        { kind: 'runTo', x: 1720, maxTicks: 400 },
        { kind: 'runTo', x: 1995 },
        { kind: 'waitForMover', moverId: 'm4', at: 'start' },
        { kind: 'runTo', x: 2060 },
        { kind: 'waitForMover', moverId: 'm4', at: 'end' },
        { kind: 'jumpTo', x: 2340 },
      ],
    },
  ],
  finalPlayer: [
    ...RIDE_M1,
    { kind: 'runTo', x: 845 },
    ...CROSS_GAP_T,
    { kind: 'waitForMover', moverId: 'm3', at: 'end' },
    { kind: 'runTo', x: 1720, maxTicks: 400 },
    { kind: 'runTo', x: 1995 },
    // Once m4 has pulled away from HL's end, step off onto m5 below.
    { kind: 'waitUntil', tick: 1060 },
    { kind: 'runTo', x: 2060 },
    { kind: 'waitForMover', moverId: 'm5', at: 'end', maxTicks: 900 },
    { kind: 'runTo', x: 2780, maxTicks: 200 },
  ],
};
