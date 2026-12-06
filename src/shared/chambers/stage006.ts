import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 6 · Tower of Two (Moonlit Courtyard). The gatehouse walk is 160 px
 * up: one echo leaves you 16 px short, and with the grounded-mount rule a
 * jumping echo can't vault you there either. Two echoes stack into a tower,
 * the newer one on top of the older one.
 */
export const STAGE_006: LevelDef = {
  id: 'courtyard-tower-of-two',
  dayLabel: 'Lv 6 • Moonlit Courtyard',
  title: 'Tower of Two',
  subtitle:
    'The hourglass turns again. Now stack yourself, oldest at the bottom.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.jpg',
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 6000,
  parMoves: 7,
  echoVault: false,
  teaches: ['clone-stack'],
  spawn: spawnOn(400, 420),
  platforms: [
    block('tt-yard', 25, 420, 695),
    // The plinth under the gatehouse hourglass: 120 px, one echo's step.
    block('tt-plinth', 120, 300, 120, 120),
    // The gatehouse walk: 160 px, two echoes' height.
    block('tt-gatehouse', 720, 260, 216),
    // The high road: alcove and roof beam, off an echo standing on the plinth.
    ledge('alcove', 120, 170, 80),
    block('tt-beam', 200, 170, 340, 20),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  slotShrine: {
    id: 'gatehouse-hourglass',
    x: 190,
    y: 210,
    width: 40,
    height: 90,
    grantsSlots: 2,
    label: 'Gatehouse Hourglass',
  },
  goldFragment: { x: 160, y: 146 },
  exit: {
    x: 860,
    y: 260,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One echo leaves you just short. Stack two at the gatehouse wall.',
    'The newer echo must stand on top of the older one.',
    'A new recording replaces your oldest echo.',
  ],
};

export const STAGE_006_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Tower base',
      actions: [{ kind: 'runTo', x: 690 }],
    },
    {
      roleLabel: 'Tower top',
      actions: [
        { kind: 'runTo', x: 610 },
        { kind: 'jumpTo', x: 690 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 630 },
    { kind: 'waitUntil', tick: 96 },
    { kind: 'jumpTo', x: 690 },
    { kind: 'jumpTo', x: 750, holdJumpTicks: 22 },
    { kind: 'runTo', x: 860 },
  ],
};
