import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 47 · Cannonade (plans/campaign/stages/stage_047.md). The storm
 * cannons fire magenta bolts on old timers: lethal to you, but every bolt
 * that crosses a chain charges it for 2 s, and a socket on a charged chain
 * is powered. Jump C1's bolts down the lane. In the power hall C2 fires
 * high: tie S2 to R2 across its line and each bolt pulses storm door D2
 * open for 2 s; S3b to R3b feeds the exit door. In the low gun gallery
 * nobody can jump C3's bolts: two bodies push the iron crate up the lane
 * as a shield, then you hop it, tie S3a to R3a in C3's line and climb out
 * of it. D3 opens only while S3a and S3b are both powered: 1 s in every 3.
 *
 * Engine pieces: `cannons` (bolts kill you, shoot echoes, snap on stone and
 * crates, charge each chain they cross for 120 ticks), `sockets` with AND
 * `targets` (`d3-and`), the two-pusher rule and bolted crates
 * (`ironCrates.ts`), and the `waitForCannon` waypoint.
 *
 * Changes from the doc:
 * - One cover crate in the lane (doc: two). Bolts snap on the first crate
 *   they meet, so the doc's second cover (x 600) would shelter the whole
 *   lane behind it and cover-1 would never see a bolt. With cover-1 alone
 *   the lane past it is 480 px of open floor: you jump one bolt on the way.
 * - Cannon timing: bolts fly 480 px/s, so a line charges when the bolt
 *   reaches it, not when it's fired. C2 fires at 0 mod 180 (it crosses the
 *   S2 line ≈ 27 ticks later and the S3b line ≈ 52 later); C3 at 111 mod
 *   180 (its line is 9 px from the mouth). D3's overlap is ticks 112–172
 *   of each cycle: 1 s, as the doc wants.
 * - C3's line is y 392 (doc: 408). Bolts are lines; under the 60 px
 *   gallery ceiling a hop lifts your feet 22 px, which clears y 408 but
 *   not y 392. R3a is at y 388 so a level throw from S3a bites it.
 * - The gallery ceiling runs up to the roof (y 40–360, doc: 300–360): on
 *   the doc's slab you could stand on an echo, jump onto its top and walk
 *   over the gallery without pushing.
 * - A lintel over D3 (y 40–200): an echo standing by the door is otherwise
 *   a step over it.
 * - C2 hangs from a short pillar (art only; it ends above the step).
 * - No secret lift, socket S-h, ring R-h, loft or gold fragment (fragments
 *   aren't built, and with the doc's cover-2 no bolt reached R-h's line).
 */
export const STAGE_047: LevelDef = {
  id: 'cannonade',
  dayLabel: 'Lv 47 • Belfry',
  title: 'Cannonade',
  subtitle:
    'The storm cannons are lethal to you, and a power station for your chain.',
  bgKey: 'bg-storm-engine-belfry',
  bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 21000,
  parMoves: 30,
  echoVault: false,
  teaches: ['brass-cannon'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  platforms: [
    block('ceiling', 25, 0, 2830, 40),
    // Screen 1: the cannon lane and the step beside C1.
    block('lane', 25, 420, 795),
    block('loft', 560, 300, 100, 20),
    // The loft's back wall: without it a jump west off step-1 lands on the
    // loft, and the secret lift is never needed for the fragment.
    block('loft-wall', 660, 40, 20, 260),
    block('step-1', 820, 340, 180),
    block('c2-pillar', 966, 40, 24, 246),
    // Screen 2: the power hall, storm door D2 and the pillar past it.
    block('hall', 1000, 420, 1520),
    {
      id: 'd2',
      x: 1500,
      y: 40,
      width: 20,
      height: 380,
      style: 'bridge',
      controlledBySwitchId: 'd2',
      behavior: 'retract',
    },
    block('pillar', 1600, 40, 20, 280),
    // Screen 3: the low gun gallery, the open stretch, the exit room.
    block('gallery-ceiling', 2000, 40, 360, 320),
    block('exit-room', 2520, 340, 360),
    block('d3-lintel', 2700, 40, 20, 160),
    {
      id: 'd3',
      x: 2700,
      y: 200,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'd3-and',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [
    {
      id: 'cover-1',
      x: 300,
      y: 380,
      size: 40,
      material: 'iron',
      fixed: true,
    },
    { id: 'ic', x: 2040, y: 380, size: 40, material: 'iron' },
  ],
  sentinels: [],
  key: null,
  cannons: [
    {
      id: 'c1',
      x: 820,
      y: 396,
      dir: -1,
      periodTicks: 120,
      offsetTicks: 0,
      boltSpeed: 480,
    },
    {
      id: 'c2',
      x: 1000,
      y: 300,
      dir: 1,
      periodTicks: 180,
      offsetTicks: 0,
      boltSpeed: 480,
    },
    {
      id: 'c3',
      x: 2520,
      y: 392,
      dir: -1,
      periodTicks: 180,
      offsetTicks: 111,
      boltSpeed: 480,
    },
  ],
  sockets: [
    { id: 's-h', x: 450, y: 416, targets: ['g-h'] },
    { id: 's2', x: 1100, y: 416, targets: ['d2'] },
    { id: 's3b', x: 1300, y: 416, targets: ['d3-and'] },
    { id: 's3a', x: 2460, y: 416, targets: ['d3-and'] },
  ],
  rings: [
    { id: 'r-h', x: 578, y: 298, mount: 'ceiling' },
    { id: 'r2', x: 1250, y: 262, mount: 'ceiling' },
    { id: 'r3b', x: 1450, y: 262, mount: 'ceiling' },
    { id: 'r3a', x: 2520, y: 388, mount: 'wall' },
  ],
  movers: [
    {
      id: 'g-h',
      width: 60,
      height: 20,
      mode: 'pingpong',
      switchId: 's-h',
      path: [
        { x: 500, y: 430 },
        { x: 500, y: 310 },
      ],
      speed: 100,
      pauseTicks: 60,
    },
  ],
  goldFragment: { x: 610, y: 276 },
  exit: {
    x: 2780,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Bolts kill you but snap on stone and crates. Jump them in the lane; in the hall, stay on your feet.',
    'Tie a socket to a ring across a cannon’s line: each bolt that crosses the chain powers it for 2 s.',
    'The gallery crate needs two pushers, and it stops the bolts while you push.',
    'The exit door opens only while both its sockets glow at once.',
  ],
};

export const STAGE_047_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Ties S2 to R2 across C2’s line: D2 pulses open',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitForCannon', id: 'c1', until: 'clear' },
        { kind: 'jumpTo', x: 440 },
        { kind: 'waitForCannon', id: 'c1' },
        { kind: 'wait', ticks: 4 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 780 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'runTo', x: 1114 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'Ties S3b to R3b, then pushes the gallery crate',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitForCannon', id: 'c1', until: 'clear' },
        { kind: 'jumpTo', x: 440 },
        { kind: 'waitForCannon', id: 'c1' },
        { kind: 'wait', ticks: 4 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 780 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'runTo', x: 1314 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1480 },
        { kind: 'waitForSwitch', switchId: 'd2', maxTicks: 200 },
        { kind: 'runTo', x: 2440, maxTicks: 350 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 240 },
    { kind: 'waitForCannon', id: 'c1', until: 'clear' },
    { kind: 'jumpTo', x: 440 },
    { kind: 'waitForCannon', id: 'c1' },
    { kind: 'wait', ticks: 4 },
    { kind: 'jumpTo', x: 640 },
    { kind: 'runTo', x: 780 },
    { kind: 'jumpTo', x: 860 },
    { kind: 'runTo', x: 1480 },
    { kind: 'waitForSwitch', switchId: 'd2', maxTicks: 200 },
    { kind: 'runTo', x: 2386, maxTicks: 700 },
    { kind: 'waitForCannon', id: 'c3', until: 'clear' },
    { kind: 'jumpTo', x: 2462 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'jumpTo', x: 2560 },
    { kind: 'runTo', x: 2680 },
    { kind: 'waitForSwitch', switchId: 'd3-and', maxTicks: 200 },
    { kind: 'runTo', x: 2814, maxTicks: 200 },
    { kind: 'wait', ticks: 20 },
  ],
};
