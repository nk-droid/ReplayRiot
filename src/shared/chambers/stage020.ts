import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 20 · Stone Garden (plans/campaign/stages/stage_020.md). An echo
 * that touches the crystal turns to stone. Echo 1 leaps into the middle of
 * the 280 px spike bed: its statue is the step across, and it takes the
 * arrow g1 fires at your back when you land in W1. Echo 2 crosses on it and
 * jumps into the spike pit onto the gate plate: its statue holds the
 * portcullis open for good and is your step across the pit.
 */
export const STAGE_020: LevelDef = {
  id: 'stone-garden',
  dayLabel: 'Lv 20 • Star Garden',
  title: 'Stone Garden',
  subtitle: 'Where your echo turns to stone decides what it can do.',
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 11000,
  parMoves: 12,
  echoVault: false,
  teaches: ['statue'],
  spawn: spawnOn(60, 420),
  platforms: [
    // The constellation bed: crystal on stone between the two banks.
    block('sg-near', 25, 420, 415),
    block('sg-bed', 440, 420, 280),
    block('sg-far', 720, 420, 460),
    ledge('sg-gold-ledge', 620, 260, 80),
    // The pit gate: an 80 px pit lined with crystal, the plate under it
    // (260 px wide: a coyote jump over the doc's 240 px just made it).
    block('sg-pit-floor', 1180, 500, 260),
    block('sg-rim', 1440, 420, 480),
    {
      id: 'gate-garden',
      x: 1560,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-gate',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-gate',
      x: 1280,
      y: 500,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 1320, y: 500 },
        { x: 1440, y: 500 },
        { x: 1440, y: 170 },
        { x: 1580, y: 170 },
      ],
    },
  ],
  lasers: [],
  spikes: [
    { id: 'sp-bed', x: 440, y: 420, width: 280, orientation: 'up' },
    { id: 'sp-pit', x: 1180, y: 500, width: 260, orientation: 'up' },
  ],
  crates: [],
  sentinels: [],
  key: null,
  tripwires: [{ id: 'w1', x1: 720, x2: 880, y: 410, trapIds: ['g1'] }],
  arrowTraps: [{ id: 'g1', x: 445, y: 395, dir: 1 }],
  exit: {
    x: 1780,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An echo that touches the crystal turns to stone, and stone is solid.',
    'Landing past the bed trips a wire behind you. Let the statue take the arrow.',
    'The plate is under the crystal: only a statue can hold it. Then use its head to cross.',
  ],
};

export const STAGE_020_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // Leaps into the middle of the bed: a step, and a shield for g1.
      roleLabel: 'Turns to stone in the bed',
      actions: [
        { kind: 'runTo', x: 410 },
        { kind: 'jumpTo', x: 570 },
      ],
    },
    {
      // Crosses on echo 1's statue and turns to stone on the pit plate.
      roleLabel: 'Turns to stone on the plate',
      actions: [
        { kind: 'wait', ticks: 30 },
        { kind: 'runTo', x: 410 },
        { kind: 'jumpTo', x: 572 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1160 },
        { kind: 'jumpTo', x: 1318 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 70 },
    { kind: 'runTo', x: 410 },
    { kind: 'jumpTo', x: 572 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 1170 },
    { kind: 'jumpTo', x: 1320 },
    { kind: 'jumpTo', x: 1470 },
    { kind: 'runTo', x: 1790 },
  ],
};
