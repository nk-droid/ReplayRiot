import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 1 · First Echo (plans/campaign/stages/stage_001.md). The guided
 * tutorial (`tutorial.ts` keys off this id): stand on the amber plate, press
 * R, and the echo walks back to the plate and holds the portcullis up while
 * you walk out. The portal is also wired to the plate, so the tutorial's
 * "watch your clone" step lasts until the echo is on it. A one-way ledge
 * over the plate is reachable only off the echo's head (the doc's secret).
 */
export const STAGE_001: LevelDef = {
  id: 'clocktower-tutorial',
  dayLabel: 'Lv 1 • Moonlit Courtyard',
  title: 'First Echo',
  subtitle: 'Stand on the plate, record, and let your past self hold the gate.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  maxClones: 1,
  parAttempts: 2,
  parTimeMs: 10000,
  parMoves: 8,
  rewardRelicId: 'echo-hourglass',
  goldFragment: { x: 420, y: 264 },
  echoVault: false,
  spawn: spawnOn(80, 420),
  platforms: [
    block('fc-floor', 25, 420, 910),
    // The portcullis: up while the plate is held.
    {
      id: 'gate-1',
      x: 600,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-gate',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // 120 px up: out of reach from the floor, in reach off an echo's head.
    ledge('secret-ledge', 360, 300, 120),
  ],
  switches: [
    {
      id: 'p-gate',
      x: 360,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 400, y: 420 },
        { x: 400, y: 150 },
        { x: 620, y: 150 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 840,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-gate'],
    requiresKey: false,
  },
  hints: [
    'Stand on the plate and the gate rises.',
    'Press {record} on the plate. Your echo will hold it for you.',
    'Then walk through while your echo stands on the plate.',
  ],
};

export const STAGE_001_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds the gate plate',
      actions: [{ kind: 'runTo', x: 400 }],
    },
  ],
  finalPlayer: [{ kind: 'runTo', x: 840 }],
};
