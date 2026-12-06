import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 64 · Ossuary Crossing (plans/campaign/stages/stage_064.md). Rift
 * motes drift the galleries and break an echo the instant they touch it;
 * an arrow scatters one for 4 s, and an arrow in a field's node crystal
 * puts the field out for 4 s (`motes.ts`). Two segments, beacon B1.
 *
 * - Segment 1: echo 1 taps FIRE at once (the arrow scatters M1 as it
 *   comes), walks the skull lane, stops at x 1040 and shoots node N2 (F2
 *   goes dark), crosses in the dark and stands on P2. G2 rises; you walk
 *   on to B1 (you're immune to both).
 * - Segment 2: echo 1 walks off the lip into M3 and stalls in mid-fall, a
 *   step level with the lip; its recording dies in the chasm (you're
 *   immune). Echo 2 crosses on its head, hops M5, shoots N4 at 45° and M4
 *   level from x 3000, walks the dark field to P4. G4 opens; you follow.
 *
 * Changes from the doc:
 * - The chasm is 310 px (doc 250; far floor from x 2390): a coyote running
 *   jump with the 60 px drop carries a right edge to x 2352, so 250 was a
 *   plain jump.
 * - M3 runs at y 470 (doc 440), so echo 1 stalls further out (left edge
 *   x 2136–2176) with its head at 420–480: the step's jump reaches the
 *   wider chasm's far side with room to spare.
 * - The vault ceiling is a solid arch, x 1900–2200, y 0–240 (doc: a 40 px
 *   slab x 1900–2080). You could vault onto the slab's top and run off it
 *   across the chasm, and a running vault launched from under its end
 *   still crossed. The arch reaches 120 px past the lip.
 * - N2 sits on a one-way stub (a ledge), not a stone block, so an echo
 *   walking to P2 isn't stopped by it.
 * - Left out: the secret ledge and its gold fragment, the murals, skull
 *   dressing and window silhouettes (not in the engine).
 */
export const STAGE_064: LevelDef = {
  id: 'ossuary-crossing',
  dayLabel: 'Lv 64 • Catacombs',
  title: 'Ossuary Crossing',
  subtitle: 'Scatter what drifts, silence what glows.',
  bgKey: 'bg-phantom-catacombs',
  bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 26000,
  parMoves: 40,
  // No paradox snags (`corruption` unset): the motes and stall fields are
  // the lesson, and no echo on the route drifts off its recording (the run
  // plays the same with snags on).
  echoVault: true,
  teaches: ['rift-mote', 'arrow-on-rift-node'],
  quiver: { stun: 4, resonance: 0 },
  chain: { tier: 1, ratchet: true },
  spawn: spawnOn(60, 420),
  segments: [
    {
      id: 'skull-lane',
      title: 'The Skull Lane',
      spawn: spawnOn(60, 420),
      maxClones: 2,
      beacon: { x: 1880, y: 420 },
    },
    {
      id: 'fallen-vault',
      title: 'The Fallen Vault',
      spawn: spawnOn(1866, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    block('oc-wall', 0, 0, 25),
    block('oc-floor-1', 25, 420, 2055),
    { id: 'oc-secret', x: 500, y: 180, width: 80, height: 20, style: 'stone' },
    {
      id: 'oc-vault-arch',
      x: 1900,
      y: 0,
      width: 300,
      height: 240,
      style: 'stone',
    },
    ledge('oc-n2-stub', 1600, 400, 20),
    {
      id: 'oc-lintel-2',
      x: 1800,
      y: 0,
      width: 40,
      height: 180,
      style: 'stone',
    },
    {
      id: 'gate-2',
      x: 1800,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p2',
      behavior: 'retract',
    },
    block('oc-floor-2', 2390, 480, 1450),
    {
      id: 'oc-stalactite',
      x: 3290,
      y: 0,
      width: 20,
      height: 150,
      style: 'stone',
    },
    {
      id: 'oc-lintel-4',
      x: 3700,
      y: 0,
      width: 40,
      height: 240,
      style: 'stone',
    },
    {
      id: 'gate-4',
      x: 3700,
      y: 240,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p4',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p2',
      x: 1700,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'P2',
      wirePoints: [
        { x: 1780, y: 420 },
        { x: 1780, y: 436 },
        { x: 1820, y: 436 },
        { x: 1820, y: 420 },
      ],
    },
    {
      id: 'p4',
      x: 3620,
      y: 480,
      width: 60,
      color: 'amber',
      label: 'P4',
      wirePoints: [
        { x: 3680, y: 480 },
        { x: 3680, y: 496 },
        { x: 3720, y: 496 },
        { x: 3720, y: 480 },
      ],
    },
  ],
  motes: [
    {
      id: 'm1',
      strain: 'stall',
      path: [
        { x: 300, y: 400 },
        { x: 660, y: 400 },
      ],
      speed: 60,
    },
    {
      id: 'm3',
      strain: 'stall',
      path: [
        { x: 2310, y: 470 },
        { x: 2100, y: 470 },
      ],
      speed: 60,
    },
    {
      id: 'm4',
      strain: 'stall',
      path: [
        { x: 3150, y: 460 },
        { x: 3550, y: 460 },
      ],
      speed: 60,
    },
    {
      id: 'm5',
      strain: 'stall',
      path: [
        { x: 2560, y: 460 },
        { x: 2800, y: 460 },
      ],
      speed: 60,
    },
  ],
  riftFields: [
    {
      id: 'f2',
      rect: { x: 1100, y: 200, w: 500, h: 220 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1610, y: 400 },
    },
    {
      id: 'f4',
      rect: { x: 3080, y: 260, w: 520, h: 220 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 3300, y: 160 },
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 540, y: 156 },
  exit: {
    x: 3760,
    y: 480,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Motes break an echo the instant they touch it. An arrow scatters one for four seconds.',
    'Shoot the crystal and its field goes dark.',
    'A mote can catch an echo wherever you want it caught.',
  ],
};

export const STAGE_064_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Scatters M1, darkens F2, holds P2',
          actions: [
            { kind: 'runTo', x: 100 },
            { kind: 'fire' },
            { kind: 'runTo', x: 1040, maxTicks: 400 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 30 },
            { kind: 'runTo', x: 1740, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1740, maxTicks: 400 },
        { kind: 'waitForSwitch', switchId: 'p2' },
        { kind: 'runTo', x: 1880, maxTicks: 200 },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Walks off the lip into M3: a step in mid-air',
          actions: [
            { kind: 'wait', ticks: 96 },
            { kind: 'runTo', x: 2300, maxTicks: 120 },
          ],
        },
        {
          roleLabel:
            'Crosses on echo 1, hops M5, darkens F4, scatters M4, holds P4',
          actions: [
            { kind: 'waitForClone', clone: 0, strain: 'stall' },
            { kind: 'runTo', x: 2066 },
            { kind: 'jumpTo', x: 2150 },
            { kind: 'runTo', x: 2170 },
            { kind: 'jumpTo', x: 2440 },
            { kind: 'runTo', x: 2560 },
            { kind: 'jumpTo', x: 2760 },
            { kind: 'runTo', x: 3000, maxTicks: 400 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 30 },
            { kind: 'fire' },
            { kind: 'runTo', x: 3650, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2066 },
        { kind: 'waitForClone', clone: 0, strain: 'stall' },
        { kind: 'jumpTo', x: 2150 },
        { kind: 'runTo', x: 2170 },
        { kind: 'jumpTo', x: 2440 },
        { kind: 'runTo', x: 3590, maxTicks: 600 },
        { kind: 'waitForSwitch', switchId: 'p4', maxTicks: 600 },
        { kind: 'runTo', x: 3794, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
