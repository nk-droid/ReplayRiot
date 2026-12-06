import type { BatDef, LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A swooping chime bat (`BatDef.swoop`): it dives at anyone in the air below. */
const swooper = (
  id: string,
  minX: number,
  maxX: number,
  y: number,
  startX: number,
  dir: 1 | -1,
  phaseDeg: number
): BatDef => ({ id, minX, maxX, y, startX, dir, phaseDeg, swoop: true });

/**
 * Stage 26 · Bat Roofs (plans/campaign/stages/stage_026.md). Four fog
 * alleys between the roofs, each with a chime bat in the jump arc (alley C
 * has two). Every bat but b1 swoops: it flares and dives at anyone in the
 * air below it, so no jump gets past an awake one. Your echoes are
 * gunners: from the chimney tops, level shots drop the alley bats into the
 * fog for 4 s just before you jump. Echo 1 takes bA, bB and bC1; echo 2
 * crosses on its stuns and takes bC2 and bD (one arrow spare). You stun b1
 * by the high roof's wall and climb it (each body refills at the rack),
 * then from R5 stun bS by the belfry wall and bG over the belfry roof,
 * climb bS's back and walk to the exit (one arrow spare). Seven stuns after
 * the rack: you and one echo carry six.
 *
 * Changes to the doc:
 * - The alley bats fly 40 px higher (centre line y 180, doc 220), in the
 *   jump arc. A level shot from a chimney top (y 201) still crosses it.
 * - Bat phases (startX / dir / phaseDeg) are tuned so each gunner's bat is
 *   in its line as it arrives (doc: every bat starts at its minX heading
 *   east). b1 keeps the doc's phase.
 * - The bats swoop (an engine addition). Without it the engine's bats
 *   couldn't block a jump: every alley had safe takeoffs and a lone runner
 *   escaped with two arrows to spare.
 * - You stun bG from R5 at x 2440: a shot from x 2460 or farther east
 *   clips the belfry roof's corner.
 * Not built: the gold fragment on the gutter (the gutter ledge is in, and a
 *   bat stunned over it lands there as a step).
 */
export const STAGE_026: LevelDef = {
  id: 'bat-roofs',
  dayLabel: 'Lv 26 • Chimneys',
  title: 'Bat Roofs',
  subtitle: 'Anti-air on a timetable.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 18000,
  parMoves: 30,
  echoVault: false,
  teaches: ['chime-bat'],
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(60, 420),
  platforms: [
    block('lantern', 25, 420, 655),
    // The high roof: 120 px over the lantern roof (a bat's back makes it 100).
    block('r1', 680, 300, 440),
    block('c1', 1040, 220, 80, 80),
    block('r2', 1280, 300, 160),
    block('c2', 1360, 220, 80, 80),
    ledge('gutter', 1480, 420, 80),
    block('r3', 1600, 300, 160),
    block('c3', 1680, 220, 80, 80),
    block('r4', 1920, 300, 160),
    block('c4', 2000, 220, 80, 80),
    block('r5', 2240, 300, 320),
    // The belfry roof: 120 px over R5.
    block('r6', 2560, 180, 320),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  bats: [
    { id: 'b1', minX: 440, maxX: 680, y: 340, startX: 440, dir: 1 },
    swooper('bA', 1120, 1280, 180, 1192, -1, 210),
    swooper('bB', 1440, 1600, 180, 1472, 1, 180),
    swooper('bC1', 1760, 1920, 180, 1912, 1, 120),
    swooper('bC2', 1760, 1920, 180, 1824, 1, 90),
    swooper('bD', 2080, 2240, 180, 2208, -1, 30),
    swooper('bS', 2400, 2550, 220, 2448, -1, 90),
    swooper('bG', 2580, 2740, 100, 2660, 1, 180),
  ],
  racks: [{ id: 'rack-1', x: 760, y: 260 }],
  exit: {
    x: 2790,
    y: 180,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A bat that flares its wings dives at anyone in the air below it. Stun it first.',
    'Echoes are your gunners. From a chimney top a level shot crosses the bats’ path.',
    'Into the fog a stunned bat is gone for 4 s. The third alley has two: both must be down.',
    'From the roof’s middle, drop the last bat by the belfry wall and the guard above it, then climb.',
  ],
};

/** Screen 1: up the high roof on b1 (stunned by echo 1) and past the rack. */
const highRoof: WaypointAction[] = [
  { kind: 'runTo', x: 575 },
  { kind: 'jumpTo', x: 625 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'runTo', x: 1000 },
];

export const STAGE_026_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Stuns b1, then gunner for alleys A and B and the first C bat',
      actions: [
        { kind: 'runTo', x: 575 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 16 },
        { kind: 'jumpTo', x: 625 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'runTo', x: 1005 },
        { kind: 'jumpTo', x: 1070 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'jumpTo', x: 1390 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 1620 },
        { kind: 'jumpTo', x: 1695 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 20 },
      ],
    },
    {
      roleLabel: 'Crosses on echo 1’s stuns, gunner for the second C bat and D',
      actions: [
        { kind: 'wait', ticks: 24 },
        ...highRoof,
        { kind: 'waitUntil', tick: 362 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'jumpTo', x: 1380 },
        { kind: 'waitUntil', tick: 463 },
        { kind: 'jumpTo', x: 1620 },
        { kind: 'jumpTo', x: 1712 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 565 },
        { kind: 'jumpTo', x: 1940 },
        { kind: 'jumpTo', x: 2015 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 50 },
    ...highRoof,
    // Each alley as soon as its gunners have dropped its bats.
    { kind: 'waitUntil', tick: 362 },
    { kind: 'jumpTo', x: 1075 },
    { kind: 'jumpTo', x: 1300 },
    { kind: 'waitUntil', tick: 463 },
    { kind: 'jumpTo', x: 1395 },
    { kind: 'jumpTo', x: 1620 },
    { kind: 'waitUntil', tick: 604 },
    { kind: 'jumpTo', x: 1730 },
    { kind: 'jumpTo', x: 1940 },
    { kind: 'waitUntil', tick: 706 },
    { kind: 'jumpTo', x: 2045 },
    { kind: 'jumpTo', x: 2270 },
    // bS by the belfry wall, then bG over the belfry roof, then climb.
    { kind: 'runTo', x: 2440 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'wait', ticks: 14 },
    { kind: 'face', dir: 1 },
    { kind: 'fire', up: true },
    { kind: 'wait', ticks: 4 },
    { kind: 'jumpTo', x: 2508 },
    { kind: 'jumpTo', x: 2590 },
    { kind: 'runTo', x: 2815, maxTicks: 200 },
  ],
};
