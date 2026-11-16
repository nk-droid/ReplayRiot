import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 4 · Echo Step (plans/campaign/stages/stage_004.md). A 120 px garden
 * wall, out of reach from the floor. The gate plate sits in a 40 px dip at
 * the wall's foot, so an echo on it is too low to be a step (its head is
 * 2 px under the yard floor). The echo stands at the step spot until you've
 * jumped off its head onto the wall, then drops into the dip and holds the
 * plate so the garden gate is up when you get there.
 */
export const STAGE_004: LevelDef = {
  id: 'courtyard-echo-step',
  dayLabel: 'Lv 4 • Moonlit Courtyard',
  title: 'Echo Step',
  subtitle: 'Stand on your own shoulders, then send yourself to work.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 6000,
  parMoves: 6,
  echoVault: false,
  teaches: ['echo-step'],
  spawn: spawnOn(60, 420),
  platforms: [
    block('es-yard', 25, 420, 335),
    block('es-dip', 360, 460, 80),
    block('es-wall', 440, 300, 80),
    block('es-garden', 520, 420, 415),
    // The trellis balcony: only reachable up-left off an echo at the step.
    ledge('trellis', 120, 290, 100),
    {
      id: 'gate-garden',
      x: 760,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-garden',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-garden',
      x: 360,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Garden',
      wirePoints: [
        { x: 400, y: 460 },
        { x: 440, y: 300 },
        { x: 780, y: 300 },
        { x: 780, y: 180 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 870,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Your echo is solid. Stand on its head.',
    'Where your echo stands decides how high it lifts you.',
    'Step first, plate second.',
  ],
};

export const STAGE_004_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'A step up the wall, then holds the garden plate',
      actions: [
        { kind: 'runTo', x: 340 },
        { kind: 'wait', ticks: 90 },
        { kind: 'runTo', x: 390 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 300 },
    { kind: 'jumpTo', x: 340 },
    { kind: 'jumpTo', x: 480, holdJumpTicks: 20 },
    { kind: 'runTo', x: 870 },
  ],
};
