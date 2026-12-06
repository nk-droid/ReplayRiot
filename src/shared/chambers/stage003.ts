import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 3 · Fetch (plans/campaign/stages/stage_003.md). The locked postern
 * is beside the spawn; the Chrono-Key lies at the bottom of a 130 px well
 * two screens east, too deep to climb out of. Any body that touches the key
 * collects it for everyone, so the echo hops the planter, jumps the dry
 * pond, dives for the key and stays down there while you walk out. Spent at
 * the well bottom it is also a step out (the doc's culvert detour).
 */
export const STAGE_003: LevelDef = {
  id: 'courtyard-fetch',
  dayLabel: 'Lv 3 • Moonlit Courtyard',
  title: 'Fetch',
  subtitle:
    'The key is down the well. Someone has to go, and it doesn’t have to be you.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1920,
  maxClones: 1,
  teaches: ['chrono-key'],
  parAttempts: 2,
  parTimeMs: 8000,
  parMoves: 4,
  echoVault: false,
  rewardSkinId: 'starfall-fox',
  spawn: spawnOn(160, 400),
  platforms: [
    block('fe-floor-w', 25, 400, 975),
    // The dry pond: a 160 px gap, 130 px deep (whoever drops in stays).
    block('fe-pond-bottom', 1000, 530, 160, 10),
    block('fe-floor-mid', 1160, 400, 240),
    block('fe-planter', 560, 320, 200, 80),
    // The well (x 1400–1480), 130 px deep, with the culvert off its bottom.
    block('fe-well-bottom', 1400, 530, 160, 10),
    block('fe-floor-e', 1480, 400, 415, 90),
    block('fe-culvert-back', 1560, 490, 335),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: { id: 'well-key', x: 1440, y: 506 },
  goldFragment: { x: 1530, y: 510 },
  exit: {
    x: 80,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'The key counts for everyone.',
    'Stuck? That run might be exactly the echo you need.',
    'Send your echo down the well for the key, and walk out the door yourself.',
  ],
};

export const STAGE_003_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Dives down the well for the key',
      actions: [
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 985 },
        { kind: 'jumpTo', x: 1190 },
        { kind: 'runTo', x: 1440 },
        { kind: 'wait', ticks: 20 },
      ],
    },
  ],
  // Wait at the postern: it opens the tick the echo touches the key.
  finalPlayer: [
    { kind: 'runTo', x: 100 },
    { kind: 'waitUntil', tick: 600 },
  ],
};
