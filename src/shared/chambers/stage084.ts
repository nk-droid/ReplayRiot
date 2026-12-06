import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 84 · Barnacle Bay (plans/campaign/stages/stage_084.md). Electrified
 * water (`electricWater.ts`): a pool is live while its arc node is, and a
 * node is cut while a plate wired to it is held (`belfry.ts`).
 *
 * - Echo 1 shoots bat-a into live pool A (it fizzes), pushes crate K1 onto
 *   plate A (pool A goes dark), swims under the reef, hooks M2 and M3 from
 *   the hole edges and reels each over its hole into the always-live
 *   lagoon, then holds plate C from 13.3 s and walks off at 20.5 s.
 * - You follow the cleared route, hop over echo 1 on plate C and dive into
 *   dark pool C, hook node C level from its bed, wait for M4 to head for
 *   the gate, climb out, tie at socket S, and hop onto M4's back as it
 *   comes back. When echo 1 steps off, node C relights pool C and your
 *   line: S powers, gate G opens, and you run out ahead of M4.
 * - Secret: from a second echo's head at the far rock's west edge you jump
 *   onto the pipe roof's east end for the gold, then come back down.
 *
 * Changes from the doc:
 * - The pipe roof starts at x 1100 (doc 1060) and the lintel spans x
 *   640–1100 (doc 760–1060). From the far shelf a full jump into the pipe
 *   hit the roof's face and dropped you into the live lagoon (only a 1–3
 *   tick tap got in). And the doc's lintel left open sky over pool A's east
 *   end (x 640–760): an echo jumping west off the far shelf there was a
 *   launch pad onto the lintel and roof, skipping the mites (1,745 vaults
 *   found by brute force). The ceiling now runs unbroken from the overhang
 *   to the pipe's end.
 * - Socket S sits on a 14 px stub (y 366): you can tie standing on the
 *   breakwater or riding M4. M4 comes back within the doc's 2.5 s wait for
 *   power, so the wait is spent on its back. A live line only stuns a mite
 *   (`belfry.ts`), so M4 is stunned on the line, not destroyed.
 * - Echo 1 holds plate C for 7.3 s, not 8 s, so the run is at par (21 s);
 *   you are tied 1.5 s before it steps off.
 * - Exit at x 2780 (its centre). bat-a starts at x 410 heading east.
 */
export const STAGE_084: LevelDef = {
  id: 'barnacle-bay',
  dayLabel: 'Lv 84 • Harbor',
  title: 'Barnacle Bay',
  subtitle: 'The water is live. So is your chain.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 2880,
  // The second slot is for the secret: echo 2 is the step to the pipe roof.
  maxClones: 2,
  parAttempts: 2,
  parTimeMs: 21000,
  parMoves: 30,
  echoVault: true,
  corruption: true,
  teaches: ['electrified-water'],
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 300),
  platforms: [
    // Screen 1: the start shelf under the barnacle overhang, pool A's bed
    // and the reef rock with its underwater arch, the far shelf.
    block('ba-shelf', 25, 300, 375),
    block('ba-overhang', 25, 110, 495, 20),
    block('ba-bedA', 400, 520, 360),
    block('ba-reef', 520, 140, 120, 300),
    block('ba-far', 760, 360, 280),
    block('ba-lintel', 640, 180, 460, 20),
    // Screen 2: the barnacle pipe over the live lagoon.
    block('ba-bedB', 1040, 520, 800),
    block('ba-walk1', 1080, 340, 260, 40),
    block('ba-walk2', 1380, 340, 180, 40),
    block('ba-walk3', 1600, 340, 200, 40),
    block('ba-roof', 1100, 200, 660, 90),
    // Screen 3: the shore with plate C, pool C, the breakwater and gate G.
    block('ba-shore', 1840, 320, 400),
    block('ba-bedC', 2240, 520, 320),
    block('ba-break', 2560, 380, 295),
    {
      id: 'ba-gate',
      x: 2700,
      y: 120,
      width: 40,
      height: 260,
      style: 'bridge',
      controlledBySwitchId: 'ba-socket',
      behavior: 'retract',
    },
  ],
  water: [
    {
      id: 'w-a',
      x: 400,
      y: 380,
      width: 360,
      height: 140,
      lethal: 'electric',
      chargedBy: 'node-a',
    },
    {
      id: 'w-b',
      x: 1040,
      y: 440,
      width: 800,
      height: 80,
      lethal: 'electric',
      chargedBy: 'node-b',
    },
    {
      id: 'w-c',
      x: 2240,
      y: 400,
      width: 320,
      height: 120,
      lethal: 'electric',
      chargedBy: 'node-c',
    },
  ],
  arcNodes: [
    { id: 'node-a', x: 410, y: 470, cutBySwitchIds: ['ba-pa'] },
    { id: 'node-b', x: 1440, y: 500 },
    { id: 'node-c', x: 2500, y: 500, cutBySwitchIds: ['ba-pc'] },
  ],
  sockets: [{ id: 'ba-socket', x: 2600, y: 366 }],
  switches: [
    {
      id: 'ba-pa',
      x: 320,
      y: 300,
      width: 80,
      color: 'amber',
      label: 'Node A',
      // Down the shelf wall to node A, bolted to the pool's wall.
      wirePoints: [
        { x: 360, y: 300 },
        { x: 360, y: 312 },
        { x: 392, y: 312 },
        { x: 392, y: 470 },
        { x: 398, y: 470 },
      ],
    },
    {
      id: 'ba-pc',
      x: 2120,
      y: 320,
      width: 80,
      color: 'amber',
      label: 'Node C',
      // Through the shore and along pool C's bed to node C.
      wirePoints: [
        { x: 2160, y: 320 },
        { x: 2160, y: 332 },
        { x: 2228, y: 332 },
        { x: 2228, y: 530 },
        { x: 2500, y: 530 },
        { x: 2500, y: 516 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'ba-k1', x: 240, y: 260, size: 40 }],
  sentinels: [],
  mites: [
    { id: 'M2', x: 1470, y: 340, dir: 1 },
    { id: 'M3', x: 1700, y: 340, dir: -1 },
    { id: 'M4', x: 2630, y: 380, dir: 1 },
  ],
  bats: [{ id: 'bat-a', minX: 410, maxX: 510, y: 260, startX: 410 }],
  key: null,
  goldFragment: { x: 1440, y: 178 },
  exit: {
    x: 2780,
    y: 380,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Cyan water is live. Push the crate onto the plate by the first pool and it goes dark: swim under the reef.',
    'Hook a mite from a hole’s edge and reel: it drops into the live lagoon.',
    'The last plate cuts the far pool’s node while someone stands on it. Dive, hook the node, tie at the socket, and be out before they step off.',
  ],
};

/** The start shelf to the far shelf: over K1, under the reef, out. */
const SWIM_A: WaypointAction[] = [
  { kind: 'jumpTo', x: 600, maxTicks: 200 },
  { kind: 'runTo', x: 620, maxTicks: 300 },
  { kind: 'swimTo', x: 790 },
  { kind: 'runTo', x: 1020 },
  { kind: 'jumpTo', x: 1110 },
];

/** Hook the mite beyond a hole, reel it over the hole and let it drop. */
const pull = (x: number, mite: string): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 30 },
  { kind: 'chain', action: 'release' },
  // It fizzes in the lagoon (the wait ends once it's gone).
  { kind: 'waitForMite', id: mite, x: 9999 },
];

const HOLD_UNTIL = 1220;

export const STAGE_084_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Fizzes the bat, cuts pool A, pulls both mites, holds plate C',
      actions: [
        { kind: 'runTo', x: 150 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 28 },
        { kind: 'runTo', x: 286 },
        ...SWIM_A,
        ...pull(1324, 'M2'),
        { kind: 'jumpTo', x: 1400, holdJumpTicks: 2 },
        ...pull(1544, 'M3'),
        { kind: 'jumpTo', x: 1620, holdJumpTicks: 2 },
        { kind: 'runTo', x: 1780 },
        { kind: 'jumpTo', x: 1880 },
        { kind: 'runTo', x: 2160 },
        { kind: 'waitUntil', tick: HOLD_UNTIL },
        { kind: 'walk', dir: -1, ticks: 30 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitForSwitch', switchId: 'ba-pa' },
    { kind: 'runTo', x: 280 },
    ...SWIM_A,
    { kind: 'runTo', x: 1290 },
    { kind: 'waitForMite', id: 'M2', x: 9999 },
    { kind: 'runTo', x: 1324 },
    { kind: 'jumpTo', x: 1400, holdJumpTicks: 2 },
    { kind: 'runTo', x: 1510 },
    { kind: 'waitForMite', id: 'M3', x: 9999 },
    { kind: 'runTo', x: 1544 },
    { kind: 'jumpTo', x: 1620, holdJumpTicks: 2 },
    { kind: 'runTo', x: 1780 },
    { kind: 'jumpTo', x: 1880 },
    { kind: 'runTo', x: 2080 },
    { kind: 'waitForSwitch', switchId: 'ba-pc' },
    { kind: 'jumpTo', x: 2250 },
    { kind: 'runTo', x: 2300, maxTicks: 200 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    // Climb out behind M4 as it heads for the gate.
    { kind: 'waitForMite', id: 'M4', x: 2600, dir: -1 },
    { kind: 'waitForMite', id: 'M4', x: 2580, dir: 1 },
    { kind: 'swimTo', x: 2590 },
    { kind: 'runTo', x: 2600 },
    { kind: 'chain', action: 'tie' },
    { kind: 'waitForMite', id: 'M4', x: 2674, dir: -1 },
    { kind: 'jump' },
    { kind: 'waitForSwitch', switchId: 'ba-socket', maxTicks: 400 },
    { kind: 'runTo', x: 2780 },
    { kind: 'wait', ticks: 20 },
  ],
};
