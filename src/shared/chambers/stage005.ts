import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 5 · Crate Expectations (plans/campaign/stages/stage_005.md). The
 * hedge tunnel is 60 px high: you fit, but not on a crate, and a crate left
 * on its plate corks it (push it on and it jams against the grille). So the
 * echo holds the plate, and you push the crate through the echo, out of the
 * open grille and across the garden to the terrace face, the step you need
 * up the 120 px terrace.
 */
export const STAGE_005: LevelDef = {
  id: 'courtyard-crate-expectations',
  dayLabel: 'Lv 5 • Moonlit Courtyard',
  title: 'Crate Expectations',
  subtitle: 'One crate, one echo, two needs. Choose who goes where.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1920,
  maxClones: 1,
  teaches: ['crate-push'],
  parAttempts: 3,
  parTimeMs: 9000,
  parMoves: 8,
  echoVault: false,
  spawn: spawnOn(300, 420),
  platforms: [
    block('ce-floor', 25, 420, 1175),
    // The clipped hedge; its underside is the tunnel ceiling (60 px up).
    block('ce-hedge', 520, 120, 240, 240),
    // The low grille sealing the tunnel's east mouth.
    {
      id: 'gate-hedge',
      x: 720,
      y: 360,
      width: 20,
      height: 60,
      style: 'bridge',
      controlledBySwitchId: 'p-hedge',
      behavior: 'retract',
    },
    block('ce-terrace', 1200, 300, 695),
    ledge('shed-sill', 140, 260, 80),
  ],
  switches: [
    {
      id: 'p-hedge',
      x: 560,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Hedge',
      wirePoints: [
        { x: 600, y: 420 },
        { x: 600, y: 360 },
        { x: 730, y: 360 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'cr-garden', x: 160, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1560,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Crates can be pushed and stood on, and they hold plates down.',
    'You can walk through your echo. You can’t walk through a crate.',
    'Leave your echo on the plate and push the crate past it to the terrace wall: your step up.',
  ],
};

export const STAGE_005_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Holds the hedge plate',
      actions: [{ kind: 'runTo', x: 600 }],
    },
  ],
  finalPlayer: [
    // Back off a step, hop west over the crate, then push it through the
    // tunnel (and the echo) to the terrace face.
    { kind: 'runTo', x: 236 },
    { kind: 'jumpTo', x: 120 },
    { kind: 'runTo', x: 1146, maxTicks: 400 },
    { kind: 'jumpTo', x: 1180 },
    { kind: 'jumpTo', x: 1240 },
    { kind: 'runTo', x: 1560, maxTicks: 200 },
  ],
};
