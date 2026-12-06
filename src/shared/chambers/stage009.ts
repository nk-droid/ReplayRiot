import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 9 · Two to Tip the Scale (Clockmaker's Workshop). The scale pan is a
 * weight-2 plate holding the gallery door; the gallery is 120 px above the
 * workbench, so it needs an echo as a step. Three bodies, three places: the
 * crate can't climb, so it belongs in the pan with one echo, and the other
 * echo is the step. The door stands on the gallery's lip, so all three
 * are needed at the same moment.
 */
export const STAGE_009: LevelDef = {
  id: 'workshop-tip-the-scale',
  dayLabel: 'Lv 9 • Clockmaker’s Workshop',
  title: 'Two to Tip the Scale',
  subtitle:
    'The pan wants two. The gallery wants a step. You have three bodies.',
  bgKey: 'bg-clockmakers-workshop',
  bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 7000,
  parMoves: 7,
  echoVault: false,
  teaches: ['heavy-plate'],
  spawn: spawnOn(60, 420),
  platforms: [
    block('ts-floor-w', 25, 420, 335),
    // The scale pan: 40 px deep, so a crate or an echo in it is flush with
    // the floor and you walk across them.
    block('ts-pan', 360, 460, 120),
    block('ts-floor-e', 480, 420, 80),
    block('ts-bench', 560, 340, 200),
    block('ts-gallery', 760, 220, 176),
    ledge('tool-shelf', 40, 260, 120),
    // The door stands on the gallery's lip, so you can only climb in while
    // the pan is held: the step and both pan bodies are needed at once.
    {
      id: 'gate-gallery',
      x: 760,
      y: 100,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'p-scale',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-scale',
      x: 360,
      y: 460,
      width: 120,
      color: 'amber',
      label: 'Scale',
      weight: 2,
      wirePoints: [
        { x: 420, y: 460 },
        { x: 420, y: 60 },
        { x: 770, y: 60 },
        { x: 770, y: 100 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'cr-scale', x: 240, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 880,
    y: 220,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The pan needs two at once, and you can’t be one of them.',
    'Crates can’t climb. Echoes can.',
    'The crate and one echo go in the pan. The other echo is your step up to the gallery.',
  ],
};

export const STAGE_009_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Pan weight',
      actions: [{ kind: 'runTo', x: 440 }],
    },
    {
      roleLabel: 'Workbench step',
      actions: [
        { kind: 'runTo', x: 330 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'jumpTo', x: 580 },
        { kind: 'runTo', x: 730 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 30 },
    { kind: 'runTo', x: 520 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 690 },
    { kind: 'jumpTo', x: 730 },
    { kind: 'jumpTo', x: 790, holdJumpTicks: 22 },
    { kind: 'runTo', x: 880 },
  ],
};
