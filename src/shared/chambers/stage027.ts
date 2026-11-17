import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 27 · Tick-Mite Alley (plans/campaign/stages/stage_027.md).
 *
 * Screen 1, the Gutter Walk: metronome mite m1 patrols the trench under the
 * grate and trips W1 every 4.6 s; gargoyle g1 then fires along the walkway
 * (the parapet shields the street). Plate mite m2 walks the roof U1 over both
 * plates. Echo 1 shoots it on the amber plate (door D1 stays open while it
 * lies dazed), waits, shoots it again on the magenta plate as it comes back
 * and stands on the plate with it (the drain plate is heavy), so portcullis
 * D2 opens for the drain mite.
 * Screen 2, the Drain Channel: echo 2 and you drop from the left bank onto
 * m-ride's back (echo 2 on its front half, you on its back half) and ride it
 * through D2 over the spiked channel. Echo 2 steps off into wire W3 and turns
 * to stone there: the statue holds the wire, takes g3's arrow and turns the
 * mite. You hop onto the statue's head and up onto the right bank.
 *
 * Changes for the engine (it has no mite "band": a mite springs at anyone up
 * to 90 px above it within 60 px across, and a walking mite weighs a plate):
 * - The left bank is 100 px above the channel (doc: 40), out of m-ride's
 *   spring; the right bank tops at y 330 (doc: 420), 114 px over m-ride's
 *   back (out of a jump, so you can't hop from the mite straight onto it) and
 *   92 px over the statue's head. At 420 a rider jumped to the bank from the
 *   mite and echo 2 wasn't needed (and m-ride sprang onto it after you).
 * - The drain plate P2 is a heavy plate (2 bodies): the dazed mite plus echo 1.
 *   A walking mite weighs a plate here, so a light P2 blinked D2 open every
 *   time m2 walked across it, and m-ride could get through on a blink with
 *   nobody on the roof.
 * Left out (no engine support): the gold fragment in the trench (its secret
 * route, riding m1 over the spike strip, still works).
 */
export const STAGE_027: LevelDef = {
  id: 'tick-mite-alley',
  dayLabel: 'Lv 27 • Gutters',
  title: 'Tick-Mite Alley',
  subtitle: 'One mite is a clock, one is a key, one is a boat.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 14000,
  parMoves: 24,
  echoVault: false,
  teaches: [],
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(46, 420),
  platforms: [
    block('s0', 25, 420, 175),
    block('parapet', 160, 380, 40, 40),
    ledge('grate', 240, 420, 400),
    block('trench', 200, 520, 440, 20),
    block('u1', 640, 340, 440),
    {
      id: 'd1',
      x: 960,
      y: 140,
      width: 40,
      height: 200,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p1',
    },
    block('lb', 1080, 360, 160),
    block('channel', 1240, 460, 480),
    {
      id: 'd2',
      x: 1480,
      y: 300,
      width: 20,
      height: 160,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p2',
    },
    block('rb', 1720, 330, 160),
    block('end', 1880, 0, 40),
  ],
  switches: [
    {
      id: 'p1',
      x: 860,
      y: 340,
      width: 40,
      color: 'amber',
      label: 'Door',
      wirePoints: [
        { x: 880, y: 340 },
        { x: 880, y: 120 },
        { x: 980, y: 120 },
        { x: 980, y: 140 },
      ],
    },
    {
      id: 'p2',
      x: 720,
      y: 340,
      width: 40,
      color: 'magenta',
      label: 'Drain',
      weight: 2,
      wirePoints: [
        { x: 740, y: 340 },
        { x: 740, y: 100 },
        { x: 1490, y: 100 },
        { x: 1490, y: 300 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'sp-trench', x: 560, y: 520, width: 40, orientation: 'up' },
    { id: 'sp-channel', x: 1240, y: 460, width: 480, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  tripwires: [
    { id: 'w1', x1: 400, x2: 440, y: 510, trapIds: ['g1'] },
    { id: 'w3', x1: 1600, x2: 1640, y: 450, trapIds: ['g3'] },
  ],
  arrowTraps: [
    { id: 'g1', x: 635, y: 395, dir: -1 },
    { id: 'g3', x: 1715, y: 425, dir: -1 },
  ],
  mites: [
    { id: 'm1', x: 358, y: 520, dir: 1 },
    { id: 'm2', x: 827, y: 340, dir: -1 },
    { id: 'm-ride', x: 1366, y: 460, dir: 1 },
  ],
  // Three pegs on the left bank, one per body.
  racks: [{ id: 'rack-1', x: 1120, y: 320 }],
  exit: {
    x: 1810,
    y: 330,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Touch a mite from the side and it stings. Its back is safe.',
    'Shoot the plate mite while it stands on a plate: it lies there, dazed, and holds it.',
    'The drain mite turns at the portcullis. Someone has to hold the magenta plate for it.',
    'Something has to be in the last wire before you ride into it.',
  ],
};

/** Behind the parapet until the first volley snaps on it, across the grate, up onto U1. */
const TO_U1: WaypointAction[] = [
  { kind: 'runTo', x: 140 },
  { kind: 'waitUntil', tick: 62 },
  { kind: 'jumpTo', x: 270 },
  { kind: 'runTo', x: 610 },
  { kind: 'jumpTo', x: 690 },
];

export const STAGE_027_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Stuns the plate mite on the door plate, then on the drain plate',
      actions: [
        ...TO_U1,
        // m2 crosses the amber plate (D1 open 3 s for everyone).
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 248 },
        { kind: 'fire' },
        // It wakes, turns at D1 and walks back onto the magenta plate.
        { kind: 'waitUntil', tick: 608 },
        { kind: 'fire' },
        // Second body on the heavy plate until m-ride is through D2, then
        // up onto m2's back before it wakes.
        { kind: 'runTo', x: 752 },
        { kind: 'waitUntil', tick: 700 },
        { kind: 'jump', holdJumpTicks: 4 },
        { kind: 'wait', ticks: 200 },
      ],
    },
    {
      roleLabel: 'Rides the drain mite and turns to stone in the last wire',
      actions: [
        ...TO_U1,
        { kind: 'waitForSwitch', switchId: 'p1' },
        { kind: 'runTo', x: 1200, maxTicks: 400 },
        // Off the bank onto m-ride as it turns at the channel's left wall,
        // then forward onto its front half.
        { kind: 'waitUntil', tick: 462 },
        { kind: 'runTo', x: 1256 },
        { kind: 'wait', ticks: 12 },
        { kind: 'face', dir: 1 },
        { kind: 'face', dir: 1 },
        { kind: 'face', dir: 1 },
        { kind: 'face', dir: 1 },
        // Through D2, then off the front into W3 ahead of the mite.
        { kind: 'waitUntil', tick: 712 },
        { kind: 'runTo', x: 1640 },
      ],
    },
  ],
  finalPlayer: [
    ...TO_U1,
    { kind: 'waitForSwitch', switchId: 'p1' },
    { kind: 'runTo', x: 1200, maxTicks: 400 },
    // Onto m-ride's back half, beside echo 2.
    { kind: 'waitUntil', tick: 485 },
    { kind: 'runTo', x: 1256 },
    // It turns at the statue: hop onto its head, then up onto the bank.
    { kind: 'waitUntil', tick: 724 },
    { kind: 'jumpTo', x: 1604, holdJumpTicks: 6 },
    { kind: 'jumpTo', x: 1760 },
    { kind: 'runTo', x: 1810 },
  ],
};
