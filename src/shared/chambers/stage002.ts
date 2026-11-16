import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 2 · One Echo, Two Jobs (plans/campaign/stages/stage_002.md). Two
 * gates in a row: Gate 1 is wired to plate A ahead of you, Gate 2 to plate
 * B behind the spawn. One echo works both shifts: it holds A until you are
 * through Gate 1, then walks back to B so Gate 2 is up when you get there.
 * Plate C extends a step to the loft (the doc's optional three-job route).
 * Gate 2 is 60 px taller than the doc's so the loft can't vault it.
 */
export const STAGE_002: LevelDef = {
  id: 'courtyard-two-jobs',
  dayLabel: 'Lv 2 • Moonlit Courtyard',
  title: 'One Echo, Two Jobs',
  subtitle: 'Your echo keeps its schedule. Give it two shifts.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1920,
  maxClones: 1,
  teaches: ['echo-scheduling'],
  parAttempts: 3,
  parTimeMs: 10000,
  parMoves: 8,
  echoVault: false,
  spawn: spawnOn(240, 420),
  platforms: [
    block('tj-floor', 25, 420, 1870),
    {
      id: 'gate-1',
      x: 840,
      y: 180,
      width: 40,
      height: 240,
      style: 'bridge',
      controlledBySwitchId: 'p-gate',
      behavior: 'retract',
    },
    // The loft: a step that's there only while C is held, then the ledge.
    {
      id: 'loft-step',
      x: 1240,
      y: 340,
      width: 80,
      height: 20,
      style: 'bridge',
      controlledBySwitchId: 'p-loft',
      behavior: 'extend',
    },
    ledge('loft', 1320, 260, 120),
    // 300 px tall (the doc's 240 let a runner hop from the loft onto its top).
    {
      id: 'gate-2',
      x: 1600,
      y: 120,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'p-arch',
      behavior: 'retract',
    },
  ],
  switches: [
    {
      id: 'p-arch',
      x: 80,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'Arch',
      wirePoints: [
        { x: 120, y: 420 },
        { x: 120, y: 100 },
        { x: 1620, y: 100 },
        { x: 1620, y: 120 },
      ],
    },
    {
      id: 'p-loft',
      x: 360,
      y: 420,
      width: 40,
      color: 'magenta',
      label: 'Loft',
      wirePoints: [
        { x: 380, y: 420 },
        { x: 380, y: 150 },
        { x: 1280, y: 150 },
        { x: 1280, y: 340 },
      ],
    },
    {
      id: 'p-gate',
      x: 600,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 640, y: 420 },
        { x: 640, y: 160 },
        { x: 860, y: 160 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Watch where each wire goes.',
    'An echo can stop, wait, and walk on. Its schedule is yours to write.',
    'The gate you reach first gets the first job.',
  ],
};

export const STAGE_002_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds Gate 1, then walks back to hold Gate 2',
      actions: [
        { kind: 'runTo', x: 612 },
        { kind: 'wait', ticks: 120 },
        { kind: 'runTo', x: 110 },
      ],
    },
  ],
  finalPlayer: [{ kind: 'runTo', x: 1790, maxTicks: 600 }],
};
